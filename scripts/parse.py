"""متن عربی را از چاپ صبحی صالح برمی‌دارد و به خطبه، نامه و حکمت و هر کدام را به «فراز» تقسیم می‌کند.

اجرا: python -I scripts/parse.py   (از پوشهٔ Nahj-Yusr)
خروجی: scripts/book.json (متن) و کتب/برگه‌ها/<id>.txt (مواد کار نویسنده: متن، ترجمه‌ها، شرح)

- متن: صبحی صالح (15737). نشانه‌گذاری جمله‌ها از چاپ 11070 و مرز بخش‌ها از «پیام امام» (15267) گرفته می‌شود.
- شناسه: k خطبه، n نامه، h حکمت؛ مثل k27، n53، h1.
"""
import difflib
import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
APP = Path(__file__).resolve().parent.parent
BOOKS = APP.parent / 'کتب'
COUNT = {'k': 241, 'n': 79, 'h': 480}
MARKS = '\u064b-\u0652\u0670\u0653-\u0655'


def load(book):
    lines = []
    for raw in open(BOOKS / 'متن' / f'{book}.txt', encoding='utf-8'):
        tag, text = raw.rstrip('\n').split('\t', 1)
        text = re.sub(r'⟦\w+⟧', '', text).strip()
        if tag == '@file' or not text:
            continue
        lines.append((tag[:2], text))
    return lines


PAGE = re.compile(r'^ص\s*:\s*(\d+)$')


def arabic(text):
    """حروف فارسیِ فایل به حروف عربی برمی‌گردد: «ی» آخر کلمه بعد از فتحه «ى» است، وگرنه «ي»."""
    text = text.replace('ک', 'ك').replace('ی ُ', 'یُ').replace('ی ْ', 'یْ').replace('\u200c', '').replace('\u200f', '')
    text = re.sub(r'ی\s+ء', 'یْء', text)

    def ya(m):
        before, after = m.group(1), m.group(2)
        if after:
            return before + 'ي' + after
        return before + ('ى' if re.search('[\u064e\u064b\u0670]$', before) else 'ي')

    # در میان کلمه یا با حرکت: ي
    text = re.sub(rf'ی(?=[{MARKS}]*[\u0621-\u064a\u06cc\u0643])', 'ي', text)
    text = re.sub(rf'([^\s]?)ی([{MARKS}]?)', ya, text)
    return text


def skeleton(word):
    word = re.sub(f'[{MARKS}ـ]', '', word)
    word = re.sub('[أإآٱا]', '', word).replace('ى', 'ي').replace('ی', 'ي').replace('ک', 'ك').replace('ة', 'ه')
    word = word.replace('ؤ', 'و').replace('ئ', 'ي').replace('ء', '')
    return re.sub(r'[^\u0621-\u064a]', '', word)


def voweled(word):
    return bool(re.search(f'[{MARKS}]', word))


def loose(pattern):
    """همان الگو، با هر اعرابی که روی حرف‌ها باشد"""
    return re.sub(r'\[[^\]]*\]|[\u0621-\u064a]', lambda m: f'{m[0]}[{MARKS}]*', pattern)


HONOR = [
    # نشانهٔ کوچک روی کلمهٔ قبل می‌نشیند: ؐ و ؑ
    (re.compile(r'[\s-]*' + loose('صل[یىي] +[اٱ]لله *(?:ا)?عليه(?: +و *[آا]له)?(?: +و *سلم)?') + r'(?![ \w]*?عليهم)'), '\u0610'),
    (re.compile(r'[\s-]*' + loose('عليه(ما|م)? *[اٱ]لسلام') + r'(?!\w)'), '\u0611'),
]

# جاهایی که خود این فایل غلط دارد؛ با چاپ‌های دیگر سنجیده شده است.
FIXES = {
    'h17': [(r'صَل\S+\s+صَلَو\S+\s+ال\S+\s+عَل\S+\s+(?=عَل)', 'صَلَّى اللَّهُ ')],
    'n31': [(r'\(37069', '')],
    # واژه‌نامهٔ خود صبحی صالح «الإنظار» دارد.
    'h464': [(r'الإظهار', 'الإنظار')],
    'h480': [(r'(من|لاقتناص|و?\s*استلحاق|بعد|خاتم|عليه)[،.] ', r'\1 '), (r'عليه توكلنا', 'عليه توكلنا'), ('إلا: باللّه', 'إلا باللّه')],
    'h6': [('الْمَسْأَلَةُ خِبَاءُ', 'الْمُسَالَمَةُ خِبَاءُ')],
}


def items_15737():
    lines = load('15737')
    found, cur, heading = {}, None, None
    kinds = {'الخطبه': 'k', 'الرساله': 'n', 'الحکمه': 'h'}
    for tag, text in lines:
        if tag == 'h2' and cur and not text.startswith(('باب', 'خطب', 'رسائل')):
            cur = None
        if tag[0] == 'h':
            m = re.match(r'^(الخطبه|الرساله|الحکمه)\s*(\d+)$', text)
            if m:
                cur = {'id': kinds[m[1]] + m[2], 'about': '', 'blocks': [], 'feet': []}
                heading = None
                if cur['id'] in found:
                    print('تکراری', cur['id'])
                found[cur['id']] = cur
            elif tag == 'h3' or text.startswith('فصل نذکر'):
                cur = None
            elif text.startswith('موضوع'):
                heading = 'about'
            elif text.startswith('متن'):
                heading = None
            elif cur:
                cur['blocks'].append(('h', text))
            continue
        if not cur or PAGE.match(text):
            continue
        if tag == 'di':
            m = re.match(r'^\d+-\s*\d+\s*\.\s*(.+)', text)
            if m:
                cur['feet'].append(m[1])
            continue
        if heading == 'about':
            cur['about'] = (cur['about'] + ' ' + text).strip()
        else:
            cur['blocks'].append(('p', text))
    return found


def tokens_of(item):
    """کلمه‌های متن؛ هر کدام [متن، نوع] که نوعش m (سخن امام)، r (روایت یا توضیح سید رضی) است و None شروع عنوان تازه."""
    out = []
    for kind, text in item['blocks']:
        if kind == 'h':
            out.append(None)
            continue
        text = re.sub(r'\(\s*\d+\s*\)', ' ', text)
        text = re.sub(rf'\s+([{MARKS}]+)(?=\s|$)', r'\1', text)
        text = re.sub(r'\*+|(?<=\s)-+(?=[\s:.،])|\s-(?=\s|$)', ' ', text)
        text = arabic(text)
        for wrong, right in FIXES.get(item['id'], []):
            text, hit = re.subn(wrong, right, text)
            if hit:
                used.add((item['id'], wrong))
        for pattern, short in HONOR:
            text = pattern.sub(short + ' ', text)
        text = re.sub(r'\s+ع(?=[\s:.،])', '\u0611', text)
        text = re.sub(r'\s+ص(?=[\s:.،])', '\u0610', text)
        text = re.sub(r'\[\s*\d+\s*\]', ' ', text)
        text = re.sub(r'[\[\]]', '', text).replace('..', '.').replace('!.', '!').replace(':.', '.')
        words = [w for w in re.split(r'\s+', text) if w]
        # نشانه‌های تنها به کلمهٔ قبل می‌چسبند؛ «و» و همزهٔ پرسشِ جدا به کلمهٔ بعد.
        glued, hold = [], ''
        while words and re.fullmatch(r'[:.،؛]+', words[0]):
            words.pop(0)
        for w in words:
            if not re.search(r'[\u0621-\u064a]', w) and glued and w not in ('«', '(', '{', '['):
                glued[-1] += w if w[0] in '.،؛:!؟»)' else ' ' + w
            elif w in ('«', '(', '{', '['):
                hold += w
            elif re.fullmatch(rf'[وأ][{MARKS}]*', w):
                hold += w + (' ' if skeleton(w) == 'و' else '')
            else:
                glued.append(hold.replace('وَ ', 'وَ').replace('و ', 'و') + w)
                hold = ''
        full = [voweled(w) or bool(re.fullmatch(r'\W*', w)) for w in glued]
        n = len(glued)
        for i, w in enumerate(glued):
            near = full[max(0, i - 2): i + 3]
            share = sum(near) / len(near)
            out.append([w, 'm' if share > 0.5 or (full[i] and share > 0.35) else 'r'])
        if n:
            out.append('¶')
    # «وقال عليه السلام:» اول همهٔ حکمت‌ها تکرار می‌شود.
    if item['id'][0] == 'h' and out and out[0] and skeleton(out[0][0]) in ('وقل', 'قل') and re.search('(\u0611:|:\u0611)$', out[0][0]):
        out = out[1:]
    return out


LETTER = '\u0621-\u064a'
STOP = 'ءأؤإئبةتثجحخدذرزسشصضطظعغفقكلمنه'
ARTICLE = re.compile(rf'^((?:[وفبكل][{MARKS}]*)*)(ال)(?=.)')
GOD = re.compile(rf'(ا?لل[{MARKS}]*ه)')


def bare(word):
    """جای حرف‌هایی که باید حرکت یا سکون داشته باشند و ندارند"""
    skip = set()
    if m := ARTICLE.match(word):
        skip |= set(range(m.start(2), m.end(2)))
    for m in GOD.finditer(word):
        skip |= set(range(m.start(), m.end()))
    spots = []
    for m in re.finditer(rf'[{STOP}](?=[{LETTER}])', word):
        # «ناً»: تنوین روی الف نوشته شده است.
        if m.start() not in skip and not re.match(r'ا[\u064b]', word[m.end():]):
            spots.append(m.end())
    for m in re.finditer(rf'(?<=\u064e)[وي](?=[{LETTER}])', word):
        if m.start() not in skip:
            spots.append(m.end())
    return spots


def repair(word, other):
    """در چند صفحهٔ این فایل سکون‌ها افتاده یا حرکت‌ها جابه‌جا شده‌اند. اگر چاپ دوم همان کلمه را سالم دارد از آن، وگرنه سکون اضافه می‌شود."""
    word = re.sub(r'لا([\u064e\u064b])', r'ل\1ا', word).replace('\u0651\u0651', '\u0651')
    if not voweled(word) or not bare(word):
        return word, False
    if other:
        core = re.sub(r'[^\u0621-\u0652\u0670\u0671]', '', re.sub(r'لا([\u064e\u064b])', r'ل\1ا', other))
        mine = re.sub(r'[^\u0621-\u0652\u0670\u0671]', '', word)
        if skeleton(core) == skeleton(mine) and not bare(core) and voweled(core):
            return word.replace(mine, core), True
    # «ريِ» -> «رِي»
    word = re.sub(rf'([{STOP}])ي\u0650', '\\1\u0650ي', word)
    word = re.sub(rf'([{STOP}])و\u064f(?=$|[{STOP}])', '\\1\u064fو', word)
    for spot in sorted(bare(word), reverse=True):
        word = word[:spot] + '\u0652' + word[spot:]
    return word, True


def strip_honor(words):
    return [w for w in words if skeleton(w)]


fixed = 0
used = set()
WHOLE = {skeleton(w) for w in ('فقدتموني', 'وجرعوهم', 'ومماخضة')}
# دو کلمه‌ای که در فایل به هم چسبیده‌اند
GLUED = {skeleton(a + b): skeleton(a) for a, b in (
    ('سبحانه', 'اسجدوا'), ('فقال', 'فإنك'), ('يقول', 'تلك'), ('للمتقين', 'بلى'), ('المؤمنين', 'صف'), ('الهدى', 'أثره'), ('يقولون', 'تالله'),
    ('العالمين', 'كذب'), ('بدئت', 'من'), ('فبايعت', 'له'), ('أجمعين', 'قذفا'), ('محمد', 'إنك'), ('النبي', 'الأمي'), ('السلام', 'أشبه'), ('المؤمنين', 'فقال'), ('الأستار', 'بدئتمن'))}


def unglue(words, kinds, other):
    """«سُبْحَانَهُاسْجُدُوا» -> دو کلمه؛ فقط اگر چاپ دوم همین دو را پشت سر هم دارد."""
    bones = [skeleton(w) for w in other]
    pairs, known = set(zip(bones, bones[1:])), set(bones)
    w2, k2, moved, hold = [], [], [], ''
    for w, k in zip(words, kinds):
        moved.append(len(w2))
        w, hold = hold + w, ''
        cutting = None
        if skeleton(w) not in known and skeleton(w) not in WHOLE:
            for i in range(2, len(w) - 1):
                if len(skeleton(w[i:])) > 2 and len(skeleton(w[:i])) > 2 and not w.startswith('فَقَدْ') and re.match(f'[{LETTER}\u0671]', w[i]) and (skeleton(w[:i]), skeleton(w[i:])) in pairs:
                    cutting = i
                    # الف اول کلمهٔ دوم در اسکلت نیست؛ مال کلمهٔ دوم است مگر کلمهٔ اول «وا» باشد.
                    break
        if not cutting and (m := re.search(rf'(?<=[\u064b-\u064d])(?=[{LETTER}])|(?<=ة)[{MARKS}]*(?=[{LETTER}])', w)) and not re.match('[اى]', w[m.end():]):
            cutting = m.end()
        if not cutting and skeleton(w) in GLUED:
            want = GLUED[skeleton(w)]
            cutting = next(i for i in range(2, len(w)) if skeleton(w[:i]) == want and re.match(f'[{LETTER}]', w[i]))
        if cutting:
            print('جدا شد', w[:cutting], '|', w[cutting:])
            w2.append(w[:cutting])
            k2.append(k)
            if skeleton(w[cutting:]) == 'و':
                hold = w[cutting:]
            else:
                w2.append(w[cutting:])
                k2.append(k)
        else:
            w2.append(w)
            k2.append(k)
    return w2, k2, moved + [len(w2)]


def match(a, b):
    """نگاشت شمارهٔ کلمه‌های b به a از روی حروف اصلی"""
    sm = difflib.SequenceMatcher(None, a, b, autojunk=False)
    return {j + k: i + k for i, j, size in sm.get_matching_blocks() for k in range(size)}, sm.ratio()


def split_numbered(lines, pattern, kinds_order=None):
    """متن زیر هر سرعنوان شماره‌دار؛ خروجی {شماره: [(tag, text)]}"""
    found, cur = {}, None
    for tag, text in lines:
        if tag[0] == 'h':
            m = re.search(pattern, text)
            if m:
                cur = int(m[1])
                found.setdefault(cur, []).append((tag, text))
                continue
        if cur is not None:
            found[cur].append((tag, text))
    return found


def between(lines, start, end=None):
    s = next(i for i, l in enumerate(lines) if l[0][0] == 'h' and re.search(start, l[1]))
    e = len(lines)
    if end:
        e = next((i for i, l in enumerate(lines) if i > s and l[0][0] == 'h' and re.search(end, l[1])), e)
    return lines[s:e]


def persian(text):
    return text.replace('ي', 'ی').replace('ك', 'ک').replace('\u200f', '')


def refs_11070():
    """نشانه‌گذاری عربی و ترجمهٔ زیر نظر مکارم"""
    lines = load('11070')
    ar = {'k': {}, 'n': {}, 'h': {}}
    fa = {'k': {}, 'n': {}, 'h': {}}
    cur, hikam, last = None, None, 0
    for tag, text in lines:
        if tag[0] == 'h':
            t = persian(text)
            m = re.search(r'\((\d+)\)\s*$', text)
            if m and re.search(r'^و?\s*من (خطب|كلام|کلام)', text):
                cur = ar['k'].setdefault(int(m[1]), [])
            elif m and re.search(r'^و?\s*من (كتاب|کتاب|وصية|عهد|حلف)', text):
                cur = ar['n'].setdefault(int(m[1]), [])
            elif m and re.search(r'قال|حكم|حدیث', text):
                cur = ar['h'].setdefault(int(m[1]), [])
            elif (m := re.match(r'^(خطبه|نامه|حکمت|کلمه|سخن)\s*(\d+)', t)):
                cur = fa[{'خطبه': 'k', 'نامه': 'n'}.get(m[1], 'h')].setdefault(int(m[2]), [])
            elif tag in ('h2', 'h3') or 'گزيده اى از سخنان دشوار' in text or 'من غريب كلامه' in text:
                cur = None
                # حکمت‌ها سرعنوان ندارند؛ شماره اول بند است.
                hikam = None
                if 'حكمت هاى اميرمؤمنان' in text:
                    hikam = fa['h']
                elif tag == 'h3':
                    hikam = ar['h']
                last = 0
            elif hikam is None and ('انقضى هذا' in text or last == 260):
                hikam = ar['h'] if 'انقضى' in text else fa['h']
            continue
        m = re.match(r'^(\d+)\s*[-–]\s*/?\s*(.*)', text)
        if hikam is not None and m and last < int(m[1]) <= last + 3:
            last = int(m[1])
            cur = hikam[last] = []
            text = m[2]
        elif hikam is None and m and int(m[1]) == 261:
            hikam, last = (ar['h'] if len(re.findall(f'[{MARKS}]', text)) > 12 else fa['h']), 261
            cur = hikam[261] = []
            text = m[2]
        if cur is not None and not PAGE.match(text):
            cur.append(text)
    return ar, fa


def align(entries, base, count):
    """شماره‌گذاری چاپ انصاریان با صبحی صالح یکی نیست؛ هر ترجمه به متنی می‌رسد که ترجمهٔ مکارمش به آن شبیه‌تر است، با حفظ ترتیب."""
    bag = lambda ls: set(re.findall(r'[\u0621-\u06cc]{3,}', persian(' '.join(ls)).replace('ى', 'ی')))
    left = [bag(e) for e in entries]
    right = [bag(base.get(n, [])) for n in range(1, count + 1)]
    seen = Counter(w for b in left + right for w in b)
    weight = {w: math.log(len(left + right) / c) for w, c in seen.items()}
    size = lambda b: sum(weight[w] for w in b)
    sl, sr = [size(b) for b in left], [size(b) for b in right]
    best = [[0.0] * (count + 1) for _ in range(len(left) + 1)]
    sim = [[0.0] * count for _ in left]
    for i, a in enumerate(left):
        for j, b in enumerate(right):
            sim[i][j] = size(a & b) / math.sqrt(sl[i] * sr[j]) if abs(i - j) < 40 and a and b else 0.0
            best[i + 1][j + 1] = max(best[i][j + 1], best[i + 1][j], best[i][j] + sim[i][j] - 0.05)
    out, i, j = {}, len(left), count
    while i and j:
        if best[i][j] == best[i - 1][j]:
            i -= 1
        elif best[i][j] == best[i][j - 1]:
            j -= 1
        else:
            i, j = i - 1, j - 1
            out[j + 1] = entries[i]
    return out


def refs_12818(base):
    lines = load('12818')
    out, kind, last = {'k': [], 'n': [], 'h': []}, None, 0
    order = iter('knh')
    cur = None
    for tag, text in lines:
        if tag == 'h2' and re.match(r'باب', text):
            kind, last, cur = next(order, None), 0, None
            continue
        if kind and tag == 'h3' and (m := re.match(r'^(\d+)', text)):
            cur = [persian(text)]
            out[kind].append(cur)
            continue
        if cur is not None and not PAGE.match(text):
            cur.append(persian(text))
    return {k: align(out[k], base[k], COUNT[k]) for k in out}


def refs_payam():
    """بخش‌ها و شرح «پیام امام»، با شمارهٔ جلد و صفحه"""
    out = {'k': {}, 'n': {}, 'h': {}}
    cur, vol, gharib, letters, sermon = None, 0, False, False, 0
    for tag, text in load('15267'):
        t = persian(text).replace('ۀ', 'ه').replace('هٔ', 'ه')
        if tag == 'h2' and (m := re.match(r'جلد\s*(\d+)', t)):
            vol, cur = int(m[1]), None
            continue
        if tag in ('h3', 'h4') and not t.startswith('بخش'):
            if tag == 'h3' and t.startswith('نامه های امام'):
                letters = True
            m = re.match(r'^(خطبه|نامه|گفتار حکیمانه|حکمت)\s*(\d+)', t)
            if not m and tag == 'h3' and letters:
                m = re.match(r'^(ادامه نامه|)\s*(\d+)', t)
            if not m and tag == 'h3' and re.match(r'^خطبه \S', t) and ':' in t:
                # خطبه‌های جلدهای اول با عدد ترتیبی نوشته شده‌اند و پشت سر هم‌اند.
                sermon += 1
                m = re.match(r'^(خطبه)( )', t)
            if 'غَریبِ' in text or 'غریب' in t and 'فصل' in t or t.startswith('فَصْلٌ'):
                gharib = True
                cur = None
            if m:
                num = int(m[2]) if m[2].strip() else sermon
                if gharib and num < 200:
                    cur = None
                    continue
                gharib = False if num > 200 else gharib
                kind = {'خطبه': 'k', 'نامه': 'n', '': 'n', 'ادامه نامه': 'n'}.get(m[1], 'h')
                cur = out[kind].setdefault(num, [])
                cur.append((tag, text))
                cur.append(('vol', str(vol)))
                continue
            if tag == 'h3':
                cur = None
                continue
        if cur is not None:
            m = PAGE.match(text)
            cur.append(('pg', m[1]) if m else (tag, text))
    return out


# غلط‌های چاپی که در سنجش با دو چاپ دیگر (compare.py) پیدا شد؛ روی متن هر فراز.
MISPRINTS = {
    'k40': [('أَنَّلَهُ', 'أَنَّهُ')],
    'k16': [('افْتَرْي', 'افْتَرَى')],
    'k114': [('شَيْ بِشَرّ', 'شَيْءٌ بِشَرّ'), ('شَيٌ بِخَيْرٍ', 'شَيْءٌ بِخَيْرٍ'), ('شَيْ مِنَ', 'شَيْءٍ مِنَ')],
    'k112': [('أَمْ الرُّوحُ', 'أَمِ الرُّوحُ')],
    'k156': [('اللَّهِمَا هَذِهِ', 'اللَّهِ مَا هَذِهِ')],
    'k176': [('تَعَالَيْإِنّ', 'تَعَالَى إِنّ')],
    'k186': [('كُلّ شَيْ مِنْهَا', 'كُلّ شَيْءٍ مِنْهَا'), ('يُعْجِزُهُ شَيْ مِنْهَا', 'يُعْجِزُهُ شَيْءٌ مِنْهَا'), ('لِثِقَلِ شَيْ مِنْهَا', 'لِثِقَلِ شَيْءٍ مِنْهَا')],
    'k192': [('فَقَالَرَبّ', 'فَقَالَ رَبّ'), ('وَاحْقَادِ', 'وَأَحْقَادِ')],
    # دو جمله که در فایل افتاده و در دو چاپ دیگر هست (missing: سنجش کل کتاب با چاپ دوم، مورد دیگری نداشت)
    'k230': [('فِيهَا كَمَنْ لَيْسَ مِنْهَا عَمِلُوا', 'مِنْهَا فِي صِفَةِ الزُّهَّادِ: كَانُوا قَوْماً مِنْ أَهْلِ الدُّنْيَا وَلَيْسُوا مِنْ أَهْلِهَا فَكَانُوا فِيهَا كَمَنْ لَيْسَ مِنْهَا عَمِلُوا')],
    'k234': [('دِحْيَةَ قَالَ:', 'دِحْيَةَ قَالَ: كُنَّا عِنْدَ أَمِيرِ الْمُؤْمِنِينَؑ وَقَدْ ذُكِرَ عِنْدَهُ اخْتِلَافُ النَّاسِ فَقَالَ:')],
    'k236': [('كنت أعطي خبره', 'كنت أُعطَى خبره')],
    'k54': [('الْعِقَابِوَ مَوْتَاتُ', 'الْعِقَابِ وَمَوْتَاتُ')],
    'k80': [('إِمْرَأَتَيْنِ', 'امْرَأَتَيْنِ')],
    'k91': [('شَيْ قَبْلَهُ', 'شَيْءٌ قَبْلَهُ'), ('شَيْ بَعْدَهُ', 'شَيْءٌ بَعْدَهُ'), ('بِهِبَل', 'بِهِ بَلِ'), ('مُحَمّدٍؐ وسْلّم', 'مُحَمّدٍؐ'), ('وَعَوْمِ نَبَاتِ', 'وَعَوْمِ بَنَاتِ')],
    'k149': [('هُدُوِّي وَخُفُوتُ وَسُكُونُ', 'هُدُوِّي وَخُفُوتُ إِطْرَاقِي وَسُكُونُ')],
    'k163': [('بُدِئْتَمِن', 'بُدِئْتَ مِن'), ('وَوُضِعْتَفِي', 'وَوُضِعْتَ فِي')],
    'k170': [('فَبَايَعْتُ لَهُؑ', 'فَبَايَعْتُهُؑ')],
    'k181': [('مِنْلَهُ', 'مِنْهُ')],
    'k185': [('الرَّضِيُّ صلى', 'الرَّضِيُّؐ')],
    'k186': [('فَلَمْ يَهِنْ وَلَا ضَعُفَ', 'فَلَمْ يَهِنْ مَا بَنَاهُ وَلَا ضَعُفَ')],
    'k190': [('رَسُولِهِوَ أَهْلِ', 'رَسُولِهِ وَأَهْلِ')],
    'k216': [('فَقَالَ ع', 'فَقَالَؑ')],
    'k218': [('بَيْتِ الْمُسْلِمِينَ', 'بَيْتِ مَالِ الْمُسْلِمِينَ')],
    'k223': [('وَيَتَغَمَّدُكَ', 'وَيَتَغَمَّدُكَ بِفَضْلِهِ')],
    'n27': [('النَّبِيِّوَ عَدُوِّ', 'النَّبِيِّ وَعَدُوِّ')],
    'n28': [('لِمَنْ أَيَّدَهُ', 'بِمَنْ أَيَّدَهُ'), ('أَرَدْتُإِلّا', 'أَرَدْتُ إِلّا')],
    'n31': [('وَوَجَدْتُكَ عَضِي', 'وَوَجَدْتُكَ بَعْضِي'), ('وَادِعاً وَاعْلَم', 'وَاعْلَم'), ('التَّصَبُرُ فِي', 'التَّصَبُّرُ فِي'), ('تَعَدّي الحَقّ', 'تَعَدَّى الحَقَّ'), ('أَى بُنَيَّ', 'أَيْ بُنَيَّ')],
    'n42': [('الشَّامِوَ أَحْبَبْتُ', 'الشَّامِ وَأَحْبَبْتُ')],
    'n53': [('شَي خَفَّفْتَ', 'شَيْءٌ خَفَّفْتَ'), ('اللَّهِؐ الطَّيِّبِينَ', 'اللَّهِ صَلَّى اللَّهُ عَلَيْهِ وَآلِهِ الطَّيِّبِينَ')],
    'n61': [('قِرْقِيسِيَا مَسَالِحَكَ', 'قِرْقِيسِيَا وَتَعْطِيلَكَ مَسَالِحَكَ')],
    'h455': [('إمرأ', 'امرأ')],
    'h276': [('رِثَاءِ', 'رِئَاءِ')],
    'h302': [('إِلَى الدُّعَاءِ', 'إِلَى الدُّعَاءِ مِنَ الْمُعَافَى')],
}


# اعراب کلمه‌هایی که در فایل یک حرف جابه‌جا شده و در چاپ دوم هم با همین حرف‌ها نیست
VOWELS = {skeleton(w): w for w in ('تَكُونِي', 'مُتَبَتِّلِي', 'بَنِي', 'تَلْتَقِي', 'مَسَاوِئِ', 'كُفْءَ', 'تَنْجَلِي', 'مَبَادِئُ', 'دَاعِيَ', 'تَوْفِيقِي',
                                     'أَلْجَأْتُمُونِي', 'نَفْسِي', 'لِيَكُنْ', 'ذَلِكَ', 'يَجْتَرِئُ', 'وَرُوِيَ', 'الضَّبَائِيُّ', 'لَمَّا', 'الَّتِي', 'يَكْتَفِي', 'تَبْتَغِي')}
ODD = re.compile(rf'^[\u0621-\u064a]\u0652|^[{MARKS}]|اَ(?!ل)|[\u064e\u064f\u0650\u0652]{{2}}|\u064eي\u0650$')
odd, turned = [], []


def vowels(text, other):
    """اعراب ناممکن را درست می‌کند؛ حرف‌ها عوض نمی‌شوند."""
    out = text.split(' ')
    for i, w in enumerate(out):
        m = re.match(rf'([\u0621-\u064a\u0671{MARKS}]+)(.*)$', w)
        if not m:
            continue
        core = m[1]
        core = re.sub(r'لِلْ(?=[تثدذرزسشصضطظلن][\u064b-\u0652]*\u0651)', 'لِل', core)
        core = re.sub(r'((?:ا|ل\u0650)\u064e?ل)\u0652ا(?=[\u0621-\u064a]\u0652)', '\\1\u0650ا', core)
        core = re.sub(r'^([وف]\u064e)?ل\u0652اِ', lambda k: (k[1] or '') + 'لِا', core)
        core = re.sub(r'ل\u0652ا\u064e?\u0651\u064e?', 'لَّا', core)
        if not core.endswith('وْا'):
            core = core.replace('\u0652ا', '\u064eا')
        core = re.sub(r'اَل\u0652(?=[تثدذرزسشصضطظلن]\u0651)', 'اَل', core)
        if ODD.search(core) and not re.match('بْن', core):
            new = VOWELS.get(skeleton(core)) or other.get(skeleton(core))
            if new and not ODD.search(new):
                core = new
            else:
                odd.append((core, skeleton(core)))
        # «أَنّي» به جای «أَنّى»: چاپ دوم الف کوتاه دارد و پیش از ی کسره نیست.
        if core.endswith('ي') and other.get(skeleton(core), '').endswith('ى') and re.search('[\u064e\u0651]ي$', core):
            turned.append(core)
            core = core[:-1] + 'ى'
        out[i] = core + m[2]
    return ' '.join(out)


def polish(piece, text, other={}):
    text = final_ya(text)
    for wrong, right in MISPRINTS.get(piece, []):
        # ترتیب تشدید و حرکت در فایل یکدست نیست.
        text, hit = re.subn(re.sub(rf'[{MARKS}]+', lambda m: f'[{MARKS}]{{{len(m[0])}}}', wrong), right, text)
        if hit:
            used.add((piece, wrong))
    # «شي ء»، «امر ئ» و «فـ لكل» که در فایل از هم جدا افتاده‌اند
    text = re.sub(rf' ([{MARKS}]*[ءئ][{MARKS}]*)(?= |$)', r'\1', text)
    text = text.replace('عَلَا مَ ', 'عَلَامَ ')
    text = re.sub(rf'(^| )([فلبك][{MARKS}]) (?=[{LETTER}ٱ])', r'\1\2', text)
    return vowels(text, other)


# در متن بی‌اعراب، الف کوتاه آخر این کلمه‌ها «ي» چاپ شده است.
ALIF = set(('إلي حتي مضي فمضي المعني ومعني معني بمعني ويروي يروي تعالي أخري الأخري إحدي وصلي صلي يقوي أرخي الأدني وجري وكفي لكفي ومتي '
            'استوي يسمي أري أعلي وعلي رمي الدجي الوثقي مجري بالشوري بالقربي يري عسي الهدي').split())


def final_ya(text):
    text = text.replace('فَلَا شَي أ', 'فَلَا شَيْءَ أ').replace('شَي مِنَ', 'شَيْءٍ مِنَ').replace('شَي خَفَّفْتَ', 'شَيْءٌ خَفَّفْتَ').replace('الْهُدَي ', 'الْهُدَى ').replace('فِي كَلَامٍ: لَهُ', 'فِي كَلَامٍ لَهُ')
    out = text.split(' ')
    for i, w in enumerate(out):
        m = re.match(rf'([\u0621-\u064a{MARKS}]+)(.*)$', w)
        if not m or not m[1].endswith('ي'):
            continue
        bare = skeleton(m[1])
        after = skeleton(out[i + 1]) if i + 1 < len(out) else ''
        if (m[1] in ALIF and not (bare == 'أولي')) or (bare == 'علي' and m[1] == 'علي' and after != 'عليه') or bare == 'حتي':
            out[i] = m[1][:-1] + 'ى' + m[2]
    return ' '.join(out)


def punctuation(words):
    """قدرت مکث بعد از هر کلمه: ۳ نقطه، ۲ نقطه‌ویرگول، ۱ ویرگول"""
    power = []
    for w in words:
        tail = re.sub(rf'^.*[\u0621-\u064a{MARKS}]', '', w)
        power.append(3 if re.search(r'[.!؟?]', tail) else 2 if re.search(r'[؛;:]', tail) else 1 if re.search(r'[،,]', tail) else 0)
    return power


def split_long(words, strength, limit):
    """فرازی بلند را در قوی‌ترین مکثِ نزدیک وسط می‌شکند."""
    if len(words) <= limit:
        return [words]
    best, at = None, None
    for i in range(3, len(words) - 3):
        s = strength[words[i - 1]]
        if not s:
            continue
        score = s * 10 - abs(i - len(words) / 2) / len(words) * 25
        if best is None or score > best:
            best, at = score, i
    if at is None:
        return [words]
    return split_long(words[:at], strength, limit) + split_long(words[at:], strength, limit)


def cut(tokens, ar_lines, parts):
    """[(شمارهٔ کلمه‌ها، نوع)] فرازها و مرز بخش‌ها"""
    words, kinds, breaks = [], [], set()
    for t in tokens:
        if t is None:
            breaks.add(len(words))
        elif t == '¶':
            continue
        else:
            if kinds and kinds[-1] != t[1]:
                breaks.add(len(words))
            words.append(t[0])
            kinds.append(t[1])
    joined = []
    if ar_lines:
        other = [w for w in ' '.join(ar_lines).split() if skeleton(w)]
        # در این چاپ «و» جدا نوشته شده است.
        hold = ''
        for w in other:
            if skeleton(w) == 'و':
                hold = 'وَ'
            else:
                joined.append(hold + w)
                hold = ''
    words, kinds, moved = unglue(words, kinds, joined)
    breaks = {moved[b] for b in breaks}
    bones = [skeleton(w) for w in words]
    strength = punctuation(words)
    ratio, other_of = 0, {}
    if ar_lines:
        link, ratio = match(bones, [skeleton(w) for w in joined])
        other_of = {i: joined[j] for j, i in link.items()}
        for j, p in enumerate(punctuation(joined)):
            if j in link:
                strength[link[j]] = max(strength[link[j]], p)
    global fixed
    for i, w in enumerate(words):
        if kinds[i] == 'm':
            words[i], did = repair(w, arabic(other_of[i]) if i in other_of else None)
            fixed += did
    starts = []
    for part in parts:
        bone = [skeleton(w) for w in part if skeleton(w)]
        link, _ = match(bones, bone)
        early = [link[j] - j for j in range(min(8, len(bone))) if j in link]
        if early:
            at = max(0, sorted(early)[len(early) // 2])
            starts.append(at)
        else:
            starts.append(None)
    # شروع بخش روی نزدیک‌ترین شروع جمله می‌نشیند؛ دو چاپ گاهی یکی دو کلمه فرق دارند.
    opens = {0} | breaks | {i + 1 for i, p in enumerate(strength) if p >= 1}
    starts = [None if s is None else min(opens, key=lambda o: (abs(o - s), o)) if min(abs(o - s) for o in opens) <= 6 else s for s in starts]
    for s in starts:
        if s:
            breaks.add(s)
    breaks |= {0, len(words)}
    edges = sorted(breaks)
    faraz = []
    for a, b in zip(edges, edges[1:]):
        if a == b:
            continue
        kind = kinds[a]
        if kind == 'r':
            faraz.append((list(range(a, b)), 'r'))
            continue
        sentence, group = [], []
        for i in range(a, b):
            sentence.append(i)
            if strength[i] >= 2 or i == b - 1:
                if group and len(group) + len(sentence) > 22:
                    faraz.append((group, 'm'))
                    group = []
                group = group + sentence
                sentence = []
                if len(group) >= 12 and strength[i] == 3:
                    faraz.append((group, 'm'))
                    group = []
        if group:
            if len(group) < 4 and faraz and faraz[-1][1] == 'm' and faraz[-1][0][-1] >= a:
                faraz[-1] = (faraz[-1][0] + group, 'm')
            else:
                faraz.append((group, 'm'))
    done = []
    for group, kind in faraz:
        done += [(g, kind) for g in (split_long(group, strength, 34) if kind == 'm' else [group])]
    return words, done, starts, ratio


def main():
    found = items_15737()
    ar, makarem = refs_11070()
    ansari = refs_12818(makarem)
    payam = refs_payam()
    sheets = BOOKS / 'برگه‌ها'
    sheets.mkdir(exist_ok=True)
    book, report, low = [], [], []
    for kind, count in COUNT.items():
        miss = [n for n in range(1, count + 1) if f'{kind}{n}' not in found]
        report.append(f'{kind}: متن نیست {miss}')
        for name, ref in (('نشانه', ar), ('مکارم', makarem), ('انصاریان', ansari), ('پیام', payam)):
            lost = [n for n in range(1, count + 1) if not ref[kind].get(n)]
            report.append(f'  {name}: {len(lost)} نیست {lost[:30]}')
        for n in range(1, count + 1):
            item = found.get(f'{kind}{n}')
            if not item:
                continue
            tokens = tokens_of(item)
            notes = payam[kind].get(n, [])
            parts, grab = [], False
            for tag, text in notes:
                if tag in ('h4', 'h5') and persian(text).startswith('بخش'):
                    parts.append([])
                    grab = True
                elif tag[0] == 'h' and not text.startswith(('اشار', 'اشارة')):
                    grab = False
                elif grab and tag == 'p.':
                    parts[-1] += text.split()
            words, faraz, starts, ratio = cut(tokens, ar[kind].get(n), parts)
            if ratio < 0.75:
                low.append(f'{kind}{n}:{ratio:.2f}')
            firsts = [g[0] for g, _ in faraz]
            part_at = []
            for s in starts:
                part_at.append(None if s is None else min(range(len(firsts)), key=lambda i: abs(firsts[i] - s)) + 1)
            voiced = {skeleton(arabic(w)): re.sub(rf'[^\u0621-\u064a\u0671{MARKS}]', '', arabic(w)) for w in ' '.join(ar[kind].get(n, [])).split()}
            entry = {
                'id': item['id'],
                'about': arabic(item['about']),
                'faraz': [{'ar': polish(item['id'], re.sub(r'\.\.+|(?<=[!؟])\.|[()]', lambda m: '.' if m[0][0] == '.' and len(m[0]) > 1 else '', ' '.join(words[i] for i in g)).replace('!!', '!'), voiced), **({'k': 'r'} if t == 'r' else {})} for g, t in faraz],
                'parts': part_at,
            }
            # عنوان یا جملهٔ تکراری که میان متن مانده، و جملهٔ آیه که دو تکه شده است
            rows = entry['faraz']
            if item['id'] == 'n53':
                i = next(i for i, f in enumerate(rows) if f.get('k') and f['ar'].startswith('لا تَفْعَلُونَ'))
                rows[i - 1]['ar'] += ' ' + rows[i]['ar']
                del rows[i]
            drop = {'n79': 'حكم امير', 'k185': 'الله عليه وآله', 'k192': 'صلوات الله عليه', 'n31': 'واعْلَمْ يَا بْنُيَّ'}.get(item['id'])
            if drop:
                keep = [f for f in rows if not f['ar'].startswith(drop)]
                assert len(keep) == len(rows) - 1, item['id']
                entry['faraz'] = keep
            book.append(entry)
            out = [f"# {item['id']}", '', '## عنوان عربی', entry['about'], '', '## متن عربی، فراز به فراز (r یعنی روایت یا توضیح سید رضی)']
            out += [f"{i + 1}{' r' if f.get('k') else ''}\t{f['ar']}" for i, f in enumerate(entry['faraz'])]
            out += ['', f"## بخش‌های پیام امام از فراز: {part_at}", '', '## لغت‌های صبحی صالح'] + [arabic(f) for f in item['feet']]
            out += ['', '## ترجمهٔ زیر نظر مکارم'] + [persian(x) for x in makarem[kind].get(n, [])]
            out += ['', '## ترجمهٔ انصاریان'] + ansari[kind].get(n, [])
            (sheets / f"{item['id']}.txt").write_text('\n'.join(out), encoding='utf-8')
            vol, lines = '?', []
            for tag, text in notes:
                if tag == 'vol':
                    vol = text
                    lines.append(f'[جلد {vol}]')
                elif tag == 'pg':
                    lines.append(f'[پایان ص {vol}/{text}]')
                else:
                    lines.append(('\n## ' if tag[0] == 'h' else '') + persian(text))
            (sheets / f"{item['id']}-شرح.txt").write_text('\n'.join(lines), encoding='utf-8')
    (APP / 'scripts' / 'book.json').write_text(
        '[\n' + ',\n'.join(json.dumps(b, ensure_ascii=False) for b in book) + '\n]\n', encoding='utf-8')
    print('\n'.join(report))
    print('شباهت کم با چاپ دوم:', len(low), low[:40])
    print('اعراب تعمیرشده:', fixed)
    print('ی به الف کوتاه:', len(turned), ' '.join(turned))
    print('اعراب ناممکن مانده:', len(odd), ' '.join(w for w, _ in odd))
    print('اصلاح بی‌اثر:', [(i, a) for i, l in [*FIXES.items(), *MISPRINTS.items()] for a, _ in l if (i, a) not in used])
    for kind in 'knh':
        mine = [b for b in book if b['id'][0] == kind]
        fs = [f for b in mine for f in b['faraz']]
        ws = [len(f['ar'].split()) for f in fs if not f.get('k')]
        print(kind, 'متن', len(mine), 'فراز', len(fs), 'کلمه', sum(ws), 'بلندترین', max(ws), 'میانگین', round(sum(ws) / len(ws), 1))


main()
