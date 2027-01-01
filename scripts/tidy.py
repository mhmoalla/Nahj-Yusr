"""رسم‌الخط نوشته‌ها را یکدست می‌کند و خط‌های به‌هم‌چسبیده را گزارش می‌دهد: python -I scripts/tidy.py [--write]"""
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
SAME = {'آن‌چه': 'آنچه', 'اینکه': 'این‌که', 'آنکه': 'آن‌که', 'اینجا': 'این‌جا', 'آنجا': 'آن‌جا', 'آنها': 'آن‌ها', 'اینها': 'این‌ها', 'هیچ کس': 'هیچ‌کس'}
EDGE = r'(?![\u0621-\u06cc\u200c])'
total = 0
for path in sorted((Path(__file__).resolve().parent.parent / 'content').glob('*.txt')):
    old = path.read_text(encoding='utf-8')
    out = []
    for n, line in enumerate(old.split('\n'), 1):
        line = line.rstrip()
        # «آنها» در عبارت عربی نیست؛ ولی احتیاطاً سمت عربی «>» دست نمی‌خورد.
        cells = re.split(r'(=| / )', line) if line.startswith('>') else [line]
        for i, cell in enumerate(cells):
            if line.startswith('>') and (i == 0 or cells[i - 1] != '='):
                continue
            for a, b in SAME.items():
                cells[i] = cell = re.sub(rf'(?<![\u0621-\u06cc\u200c]){a}(ست|یی|ی)?{EDGE}', lambda m: b + ('' if not m[1] else m[1]), cell)
        line = ''.join(cells)
        if line.startswith('~ ') and line.count('|') >= 2:
            word, root, rest = line.split('|', 2)
            line = '|'.join([word, root.replace('ی', 'ي').replace('ک', 'ك'), rest])
        if re.search(r'.[~*?!>] \S+ \|', line[1:]) or re.search(r'\S ?== ', line[2:]):
            print('چسبیده', path.stem, n, line[:160])
        out.append(line)
    new = '\n'.join(out)
    if new != old:
        total += sum(a != b for a, b in zip(old.split('\n'), out))
        if '--write' in sys.argv:
            path.write_text(new, encoding='utf-8', newline='\n')
print('خط عوض‌شده:', total)
