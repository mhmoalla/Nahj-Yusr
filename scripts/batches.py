"""کل کتاب را به دسته‌های حدود ۱۳۰۰ کلمه‌ای تقسیم می‌کند و مواد کار هر دسته را در یک پرونده می‌گذارد.

اجرا: python -I scripts/batches.py
خروجی: scripts/batches.json و کتب/دسته‌ها/<نام دسته>.txt
متنی که از یک دسته بزرگ‌تر است چند تکه می‌شود: n53.1، n53.2 …؛ هر تکه پروندهٔ content خودش را دارد.
"""
import json
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
APP = Path(__file__).resolve().parent.parent
SHEETS = APP.parent / 'کتب' / 'برگه‌ها'
OUT = APP.parent / 'کتب' / 'دسته‌ها'
SIZE = 1300

book = json.load(open(APP / 'scripts' / 'book.json', encoding='utf-8'))
size = lambda fs: sum(len(f['ar'].split()) for f in fs)


def condensed(sharh, budget):
    """فقط توضیح جمله‌ها و لغت‌ها؛ «نکته‌ها»، حدیث‌های مشابه و نشانی کتاب‌ها کنار می‌رود."""
    keep, on, page = [], False, None
    pending = []
    for line in sharh.split('\n'):
        line = line.strip()
        if not line:
            continue
        if line.startswith('## '):
            on = not re.match(r'## (اشار|ترجمه|بخش|نکته|\d)', line)
            part = re.match(r'## بخش', line)
            if part or on:
                keep.append(['h', line[3:]])
            continue
        if m := re.match(r'\[پایان ص (.+)\]', line):
            for p in pending:
                p[2] = m[1]
            pending, page = [], m[1]
            continue
        if line.startswith('['):
            continue
        foot = re.match(r'^\d+-\s*\d*\)?\s*\.?\s*(.*)', line)
        if foot:
            text = foot[1]
            if 'ریشه' in text or 'جمع' in text and '«' in text or 'به معن' in text:
                # پانویس‌ها بعد از پایان همان صفحه می‌آیند.
                keep.append(['f', text[:170], page])
            continue
        if not on or len(line) < 40 or re.match(r'^(در حدیث|در روایت|در قرآن|در کتاب|قرآن مجید|مرحوم|ابن ابی)', line):
            continue
        item = ['p', line, None]
        keep.append(item)
        pending.append(item)
    for clip in (420, 320, 240, 180, 130):
        out, last = [], None
        for item in keep:
            if item[0] == 'h':
                out.append('# ' + item[1][:90])
                continue
            text = item[1] if len(item[1]) <= clip else item[1][:clip].rsplit(' ', 1)[0] + ' …'
            tag = f'[{item[2]}] ' if item[2] and item[2] != last else ''
            last = item[2] or last
            out.append(tag + ('لغت: ' if item[0] == 'f' else '') + text)
        text = '\n'.join(out)
        if len(text) <= budget:
            break
    return text[:int(budget * 1.5)]


def sheet(piece, a, b, name):
    """a و b شمارهٔ فراز برگه؛ اگر کل متن نباشد، ترجمه و شرح هم به همان نسبت با کمی هم‌پوشانی می‌آید."""
    text = (SHEETS / f"{piece['id']}.txt").read_text(encoding='utf-8')
    sharh = (SHEETS / f"{piece['id']}-شرح.txt").read_text(encoding='utf-8')
    total = size(piece['faraz'])
    before, upto = size(piece['faraz'][:a - 1]), size(piece['faraz'][:b])
    whole = a == 1 and b == len(piece['faraz'])

    def part(t, pad=0.06):
        if whole:
            return t
        lo, hi = max(0, before / total - pad), min(1, upto / total + pad)
        return t[int(len(t) * lo):int(len(t) * hi)]

    section = lambda head: (text.split('## ' + head)[1].split('\n## ')[0] if '## ' + head in text else '').split('\n', 1)[-1].strip()
    lines = [f'════ {name}', f"عنوان: {piece['about']}", '-- متن']
    lines += [f"{i}{' r' if f.get('k') else ''}\t{f['ar']}" for i, f in enumerate(piece['faraz'], 1) if a <= i <= b]
    if p := [x for x in piece['parts'] if x and a <= x <= b]:
        lines.append(f'(بخش‌های پیام امام تقریباً از فراز {p})')
    lines += ['-- لغت (صبحی صالح)', part(section('لغت‌های')), '-- ترجمهٔ ۱', part(section('ترجمهٔ زیر نظر'))]
    lines += ['-- ترجمهٔ ۲', part(section('ترجمهٔ انصاریان'))]
    words = upto - before
    short = condensed(sharh, 500 + 20 * total if name[0] == 'h' else 900 + 15 * total)
    lines += ['-- شرح فشردهٔ پیام امام', part(short, 0.04)]
    return '\n'.join(x for x in lines if x), words


def main():
    OUT.mkdir(exist_ok=True)
    jobs = []
    for piece in book:
        n = size(piece['faraz'])
        if n <= SIZE * 1.25:
            jobs.append((piece, 1, len(piece['faraz']), piece['id']))
            continue
        want = n / round(n / SIZE)
        start, got, k = 1, 0, 1
        for i, f in enumerate(piece['faraz'], 1):
            got += len(f['ar'].split())
            if i == len(piece['faraz']) or got >= want - 8:
                jobs.append((piece, start, i, f"{piece['id']}.{k}"))
                start, got, k = i + 1, 0, k + 1
    batches, cur, got = [], [], 0
    for job in jobs:
        words = size(job[0]['faraz'][job[1] - 1:job[2]])
        if cur and (got + words > SIZE * (1.3 if job[3][0] == 'h' else 1.2) or cur[0][3][0] != job[3][0]):
            batches.append(cur)
            cur, got = [], 0
        cur.append(job)
        got += words
    batches.append(cur)
    index, ranges, chars = [], {}, 0
    for n, batch in enumerate(batches, 1):
        name = f"{batch[0][3][0]}{n:02}"
        texts = [sheet(*job) for job in batch]
        body = '\n\n'.join(t for t, _ in texts)
        chars += len(body)
        (OUT / f'{name}.txt').write_text(body, encoding='utf-8')
        index.append({'batch': name, 'ids': [j[3] for j in batch], 'words': sum(w for _, w in texts), 'chars': len(body)})
        for piece, a, b, part in batch:
            if '.' in part:
                ranges[part] = [a, b]
    (APP / 'scripts' / 'batches.json').write_text(json.dumps({'batches': index, 'ranges': ranges}, ensure_ascii=False, indent=1), encoding='utf-8')
    print(len(index), 'دسته،', chars, 'نویسه')
    for b in index:
        print(b['batch'], b['words'], b['chars'], b['ids'][0], '…', b['ids'][-1], len(b['ids']))


main()
