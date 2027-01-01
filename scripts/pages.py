"""شمارهٔ صفحهٔ نکته‌های لغوی «~» را با پانویس‌های پیام امام می‌سنجد و اگر یکی جابه‌جا باشد درست می‌کند.

در شرح‌ها پانویس‌های هر صفحه بعد از «[پایان ص N]» آمده و مال همان N است.
اجرا: python -I scripts/pages.py [--write] k1 k2 …   (بی‌نام: همهٔ content)
"""
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
APP = Path(__file__).resolve().parent.parent
SHEETS = APP.parent / 'کتب' / 'برگه‌ها'
FA = str.maketrans('۰۱۲۳۴۵۶۷۸۹', '0123456789')
TO_FA = str.maketrans('0123456789', '۰۱۲۳۴۵۶۷۸۹')


def bare(text):
    text = re.sub(r'[\u064b-\u0652\u0670\u0640]', '', text)
    return re.sub('[أإآٱ]', 'ا', text).replace('ى', 'ي').replace('ی', 'ي').replace('ک', 'ك').replace('ة', 'ه')


def stem(word):
    word = bare(word)
    return re.sub(r'(ا|ه|ها|هم|كم|ك|نا)$', '', re.sub(r'^[وف]?(ال|[بلك]ال|لل|[بلك])?(?=...)', '', word))


args = sys.argv[1:]
write = '--write' in args
names = [a for a in args if a[0] != '-'] or [p.stem for p in (APP / 'content').glob('*.txt')]
fixed = same = lost = 0
for name in names:
    sharh = (SHEETS / f"{name.split('.')[0]}-شرح.txt").read_text(encoding='utf-8')
    foot, page, wait = {}, None, ''
    body = {}
    for line in sharh.split('\n'):
        if m := re.match(r'\[پایان ص (\d+)/(\d+)\]', line.strip()):
            page = (int(m[1]), int(m[2]))
            body[page], wait = wait, ''
        elif page and re.match(r'^\d+-\s*\d*\)?', line.strip()):
            foot[page] = foot.get(page, '') + ' ' + bare(line)
        else:
            wait += ' ' + bare(line)
    path = APP / 'content' / f'{name}.txt'
    out = []
    for line in path.read_text(encoding='utf-8').split('\n'):
        m = re.match(r'^(~ ([^|]+)\|([^|]+)\|.*پیام امام )([۰-۹]+)/([۰-۹]+)\s*$', line)
        if m:
            v, p = int(m[4].translate(FA)), int(m[5].translate(FA))
            root = bare(m[3].strip())
            keys = [k for k in {root, *map(stem, m[2].split())} if len(k) > 2]
            hit = lambda q: any(f'«{k}»' in foot.get((v, q), '').replace(' ', '') if k == root else k in foot.get((v, q), '') for k in keys)
            inside = lambda q: any(k in body.get((v, q), '') for k in map(stem, m[2].split()) if len(k) > 2)
            if hit(p):
                same += 1
            elif near := [q for q in (p - 1, p + 1) if hit(q)]:
                fixed += 1
                line = f'{m[1]}{m[4]}/{str(near[0]).translate(TO_FA)}'
            elif len(far := [q for w, q in foot if w == v and hit(q)]) == 1:
                fixed += 1
                print(name, line, '←', far[0]) if '--show' in sys.argv else None
                line = f'{m[1]}{m[4]}/{str(far[0]).translate(TO_FA)}'
            elif inside(p):
                same += 1
            elif near := [q for q in (p - 1, p + 1) if inside(q)]:
                fixed += 1
                line = f'{m[1]}{m[4]}/{str(near[0]).translate(TO_FA)}'
            else:
                lost += 1
                print(name, line, far) if '--show' in sys.argv else None
        out.append(line)
    if write:
        path.write_text('\n'.join(out), encoding='utf-8', newline='\n')
print('درست', same, 'یکی جابه‌جا', fixed, 'پیدا نشد', lost)
