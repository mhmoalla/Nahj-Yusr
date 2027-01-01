/**
 * برای نوشتن نمودارها: فرازها را از روی معنی روان یا متن عربی (بی‌اعراب) پیدا می‌کند.
 *   node scripts/find.mjs "تقوا|پرهیزگار"            نشانی، متن عربی و معنی هر فراز
 *   node scripts/find.mjs --count "تقوا|پرهیزگار"    فقط تعداد در هر متن
 *   node scripts/find.mjs --read k193 [1 20]          همهٔ فرازهای یک متن، با عبارت‌های توضیح‌دار در [ ]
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
} else {
  const count = flag === '--count'
  const want = new RegExp(count ? args[0] : flag)
  for (const [code, title] of list) {
    const hits = pieceData(code).f.map((f, i) => [f, i + 1]).filter(([f]) => want.test(f.m ?? '') || want.test(bare(f.w.map((w) => w[0]).join(' '))))
    if (count) hits.length && console.log(`${code} ${title}: ${hits.length}`)
    else for (const [f, n] of hits) show(code, f, n)
  }
}
