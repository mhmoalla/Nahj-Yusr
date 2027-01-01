"""متن هر epub را به یک فایل متنی ساده تبدیل می‌کند: هر بلوک یک خط، با نام برچسبش.

اجرا: python -I epub_to_text.py <book.epub> <out.txt>
خط‌ها به شکل «برچسب<TAB>متن» هستند؛ «@file» شروع هر فایل داخلی است.
"""
import html
import posixpath
import re
import sys
import zipfile
from html.parser import HTMLParser
from urllib.parse import unquote

BLOCK = {'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'tr', 'td', 'br', 'blockquote', 'body'}


class Text(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out, self.buf, self.tag, self.skip = [], [], 'p', 0

    def flush(self):
        text = re.sub(r'\s+', ' ', ''.join(self.buf)).strip()
        if text:
            self.out.append((self.tag, text))
        self.buf = []

    def handle_starttag(self, tag, attrs):
        if tag in ('style', 'script', 'head'):
            self.skip += 1
        if tag in BLOCK:
            self.flush()
            if tag != 'br':
                cls = dict(attrs).get('class')
                self.tag = tag + ('.' + cls if cls else '')
        elif tag == 'span':
            cls = dict(attrs).get('class')
            if cls:
                self.buf.append('⟦' + cls + '⟧')
        elif tag == 'sup':
            self.buf.append('⟦sup⟧')

    def handle_endtag(self, tag):
        if tag in ('style', 'script', 'head'):
            self.skip = max(0, self.skip - 1)
        if tag in BLOCK:
            self.flush()
            self.tag = 'p'

    def handle_data(self, data):
        if not self.skip:
            self.buf.append(data)


def main(src, dst):
    with zipfile.ZipFile(src) as z:
        box = z.read('META-INF/container.xml').decode('utf-8', 'replace')
        opf = re.search(r'full-path="([^"]+)"', box).group(1)
        text = z.read(opf).decode('utf-8', 'replace')
        base = posixpath.dirname(opf)
        items = {}
        for tag in re.findall(r'<item\b[^>]*>', text):
            a = dict(re.findall(r'([\w:-]+)="([^"]*)"', tag))
            items[a.get('id')] = html.unescape(a.get('href', ''))
        names = set(z.namelist())
        n = 0
        with open(dst, 'w', encoding='utf-8', newline='\n') as f:
            for ref in re.findall(r'<itemref\b[^>]*idref="([^"]+)"', text):
                name = posixpath.normpath(posixpath.join(base, unquote(items.get(ref, ''))))
                if name not in names:
                    continue
                p = Text()
                p.feed(z.read(name).decode('utf-8', 'replace'))
                p.flush()
                f.write('@file\t' + name + '\n')
                for tag, line in p.out:
                    f.write(tag + '\t' + line + '\n')
                n += 1
        print(dst, 'files', n)


main(sys.argv[1], sys.argv[2])
