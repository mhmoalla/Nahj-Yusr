"""تکه‌های نوشته‌شدهٔ یک متن بلند (content/n53.1.txt، n53.2.txt، …) را در یک پرونده یکی می‌کند: python -I scripts/join.py n53"""
import re
import sys
from pathlib import Path

content = Path(__file__).resolve().parent.parent / 'content'
for name in sys.argv[1:]:
    parts = sorted(content.glob(f'{name}.*.txt'), key=lambda p: int(p.stem.split('.')[1]))
    assert len(parts) > 1, name
    body, questions = [], []
    for i, part in enumerate(parts):
        for line in part.read_text(encoding='utf-8').strip().splitlines():
            if i and line.startswith('# '):
                continue
            (questions if line.startswith('? ') else body).append(line)
    body[0] = f'# {name}'
    (content / f'{name}.txt').write_text('\n'.join(body + questions) + '\n', encoding='utf-8')
    for part in parts:
        part.unlink()
