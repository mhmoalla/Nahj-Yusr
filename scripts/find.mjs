/**
 * برای نوشتن نمودارها: فرازها را از روی معنی روان یا متن عربی (بی‌اعراب) پیدا می‌کند.
 *   node scripts/find.mjs "تقوا|پرهیزگار"            نشانی، متن عربی و معنی هر فراز
 *   node scripts/find.mjs --count "تقوا|پرهیزگار"    فقط تعداد در هر متن
 *   node scripts/find.mjs --read k193 [1 20]          همهٔ فرازهای یک متن، با عبارت‌های توضیح‌دار در [ ]
 *   node scripts/find.mjs --page k193/10 "منطقهم الصواب" [--text]
 *                                                    صفحهٔ شرح این عبارت برای src؛ با --text متن همان صفحه
 */
import { readFileSync } from 'node:fs'
import { pieceData } from './charts.mjs'

const list = JSON.parse(readFileSync(new URL('../src/data/pieces.json', import.meta.url), 'utf8'))
const bare = (s) => s.replace(/[\u064B-\u065F\u0670]/g, '')
const show = (code, f, n) => {
  const ar = f.w.map((w, i) => {
    const note = f.n?.find(([a, b]) => i >= a && i <= b)
    return (note?.[0] === i ? '[' : '') + bare(w[0]) + (note?.[1] === i ? ']' : '')
  })
  console.log(`${code}/${n}${f.r ? ' (راوی)' : ''} ${ar.join(' ')}\n    ${f.m ?? ''}`)
}

const [flag, ...args] = process.argv.slice(2)
if (flag === '--read') {
  const [code, from = 1, to = 1e9] = args
  const p = pieceData(code)
  console.log(list.find((x) => x[0] === code)?.[1] ?? '', p.a?.topic ?? '')
  p.f.forEach((f, i) => {
    const part = p.a?.parts?.find((x) => x[0] === i + 1)
    if (i + 1 < from || i + 1 > to) return
    if (part) console.log(`== ${part[2]}`)
    show(code, f, i + 1)
  })
} else if (flag === '--page') {
  const bones = (s) => bare(s).replace(/ـ/g, '').replace(/[یى]/g, 'ي').replace(/ک/g, 'ك').replace(/[أإآٱ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ة/g, 'ه').replace(/[^\u0621-\u064A]|ء/g, '')
  const [place, ar] = args
  const text = readFileSync(new URL(`../../کتب/برگه‌ها/${place.split('/')[0]}-شرح.txt`, import.meta.url), 'utf8')
  const pages = []
  let last = 0
  for (const m of text.matchAll(/\[پایان ص (\d+)\/(\d+)\]/g)) {
    // شرح حکمت‌ها در کتاب دو بار هست؛ همهٔ برنامه به چاپ ۱۵جلدی نشانی می‌دهد.
    if (Number(m[1]) <= 15) pages.push([`${m[1]}/${m[2]}`, text.slice(last, m.index).replace(/\n## [^\n]*/g, ' ')])
    last = m.index + m[0].length
  }
  const fa = (s) => s.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])
  const hits = pages.filter(([, t], i) => bones(t).includes(bones(ar)) || (pages[i + 1] && bones(t + pages[i + 1][1]).includes(bones(ar)) && !bones(pages[i + 1][1]).includes(bones(ar))))
  console.log(hits.length ? hits.map(([p]) => `پیام امام ${fa(p)}`).join(' | ') : `در شرح پیدا نشد؛ صفحه‌های این متن: ${fa(pages[0]?.[0] ?? '-')} تا ${fa(pages.at(-1)?.[0] ?? '-')}`)
  // آخرین جا معمولاً شرح عبارت است؛ جاهای قبلی متن و ترجمه‌اند.
  for (const [p, t] of args.includes('--text') ? hits.slice(-1) : []) console.log(`--- ${p}\n${t.trim()}`)
} else {
  const count = flag === '--count'
  const want = new RegExp(count ? args[0] : flag)
  for (const [code, title] of list) {
    const hits = pieceData(code).f.map((f, i) => [f, i + 1]).filter(([f]) => want.test(f.m ?? '') || want.test(bare(f.w.map((w) => w[0]).join(' '))))
    if (count) hits.length && console.log(`${code} ${title}: ${hits.length}`)
    else for (const [f, n] of hits) show(code, f, n)
  }
}
