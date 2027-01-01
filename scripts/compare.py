"""متن عربی را با دو چاپ دیگر می‌سنجد و جاهایی را که هر دو برخلاف متن ما هستند فهرست می‌کند؛ چیزی عوض نمی‌کند.

python -I scripts/compare.py  ← بیرون از این اسکریپت، اصلاح‌ها در FIXES پروندهٔ parse.py می‌آید.
"""
import difflib
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.stdout.reconfigure(encoding='utf-8')
source = (HERE / 'parse.py').read_text(encoding='utf-8')
assert source.rstrip().endswith('\nmain()')
space = {'__file__': str(HERE / 'parse.py'), '__name__': 'parse'}
exec(compile(source.rstrip()[:-len('main()')], 'parse.py', 'exec'), space)
skeleton, arabic = space['skeleton'], space['arabic']


def key(w):
    """بی‌اعراب و بی‌تفاوت‌های املایی"""
    w = re.sub('[أإآٱ]', 'ا', skeleton(arabic(w)))
    return re.sub('[ىئ]', 'ي', w).replace('ؤ', 'و').replace('ة', 'ه').replace('ء', '').replace('ا', '')


HONOR = re.compile('صلي?لله?عليه(و?عليله|و?له)?(وسلم)?|صلوت?لله?عليه|عليه?م?لسلم')


def key_of(words):
    return HONOR.sub('', ''.join(map(key, words)))


book = json.loads((HERE / 'book.json').read_text(encoding='utf-8'))
ar, _ = space['refs_11070']()
payam = space['refs_payam']()
found = 0
for piece in book:
    kind, n = piece['id'][0], int(piece['id'][1:])
    words = [w for f in piece['faraz'] if not f.get('k') for w in f['ar'].split()]
    other = [w for w in ' '.join(ar[kind].get(n, [])).split() if skeleton(arabic(w))]
    third = key_of(w for tag, text in payam[kind].get(n, []) if tag not in ('vol', 'pg') for w in text.split())
    if not words or not other or not third:
        continue
    # «و» در آن چاپ جداست؛ پس رشتهٔ حرف‌ها سنجیده می‌شود، نه کلمه‌ها.
    a, b = [key(w) for w in words], [key(w) for w in other]
    joined, where = '', []
    for i, w in enumerate(a):
        joined += w
        where += [i] * len(w)
    theirs, back = '', []
    for i, w in enumerate(b):
        theirs += w
        back += [i] * len(w)
    for m in reversed(list(HONOR.finditer(theirs))):
        theirs = theirs[:m.start()] + theirs[m.end():]
        del back[m.start():m.end()]
    last = -1
    for op, i1, i2, j1, j2 in difflib.SequenceMatcher(None, joined, theirs, autojunk=False).get_opcodes():
        if op == 'equal' or i1 < 6 or i2 > len(joined) - 3:
            continue
        mine, alt = joined[i1 - 6:i2 + 6], theirs[max(0, j1 - 6):j2 + 6]
        if mine in third or alt not in third or where[i1 - 1] == last:
            continue
        last = where[min(i2, len(where) - 1)]
        found += 1
        ours = words[max(0, where[i1 - 1] - 2):where[min(i2, len(where) - 1)] + 3]
        show = other[max(0, back[j1 - 1] - 2):back[min(j2, len(back) - 1)] + 3]
        print(f"{piece['id']}\t{' '.join(ours)}\t←\t{' '.join(show)}")
print(found)

known = {key(w) for lines in [x for t in ar.values() for x in t.values()] for w in ' '.join(lines).split()}
known |= {'و' + w for w in known} | {'ف' + w for w in known} | {'ول' + w for w in known}
print('--- چسبیده یا ناشناخته')
for piece in book:
    for f in piece['faraz']:
        for w in f['ar'].split():
            k = key(w)
            if k and k not in known:
                cuts = [f'{k[:i]}|{k[i:]}' for i in range(2, len(k) - 1) if k[:i] in known and k[i:] in known]
                if cuts and len(skeleton(w)) > 5:
                    print(piece['id'], w, *cuts[:2])
