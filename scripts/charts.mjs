/**
 * charts/*.json (نمودارهای موضوعی) را می‌سنجد و برای برنامه آماده می‌کند؛ بعد از build.mjs اجرا می‌شود.
 *   node scripts/charts.mjs                 همه
 *   node scripts/charts.mjs --check taqwa   فقط سنجیدن یک یا چند نمودار
 *
 * همهٔ نمودارها یک ساختار دارند: موضوع، چند بخش (branches) و در هر بخش چند فراز (items).
 * name برچسب یک‌خطی فراز است و do، اگر باشد، کاری که در آن موقعیت می‌شود: «خشم: خویشتن‌داری».
 * فراز با متن عربی عبارت (ar) به کلمه‌ها وصل است و text تکه‌ای از معنی روان همان فراز است.
 * اگر عبارتی پیدا نشود، text عین معنی نباشد یا با توضیحی نصفه روی هم بیفتد، چیزی ساخته نمی‌شود.
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { skeleton } from './skeleton.mjs'

const at = (path) => new URL(`../${path}`, import.meta.url)
const json = (path) => JSON.parse(readFileSync(at(path), 'utf8'))
const MAX_TITLE = 24
const MAX_ITEMS = 7
const MAX_NAME = 20 // با do روی هم؛ برچسب باید یک خط بماند
const MAX_TEXT = 140 // دو سه خط در گوشی
const MAX_CHARTS = 2 // زیر توضیح یک عبارت؛ بیشتر از این دکمه‌ها جا نمی‌شوند
const SOURCE = /^(پیام امام|ابن‌میثم) [۰-۹]+\/[۰-۹]+(–[۰-۹]+)?$/

const packs = new Map()
const pack = (path) => {
  if (!packs.has(path)) packs.set(path, existsSync(at(path)) ? json(path) : undefined)
  return packs.get(path)
}
export const pieceData = (code) =>
  code[0] === 'h' ? pack(`src/data/h-${Math.floor((Number(code.slice(1)) - 1) / 40)}.json`)?.[code] : pack(`src/data/${code}.json`)

/** متن ← [فراز، از کلمهٔ، تا کلمهٔ، شناسهٔ نمودار، نام نمودار، شمارهٔ بخش، برچسب] */
const marks = {}
const problems = []

function itemOf({ at: place, ar, name, do: action, text, src }, chart, path) {
  const bad = (what) => void problems.push(`${chart.title}، ${place} «${ar}»: ${what}`)
  const [code, number] = String(place).split('/')
  const n = Number(number)
  const faraz = /^[knh]\d+$/.test(code) && pieceData(code)?.f[n - 1]
  if (!faraz) return bad('نشانی نیست')
  if (!faraz.m || faraz.r) return bad('سخن راوی است یا معنی روان ندارد')
  const words = faraz.w
  const plain = words.map((w) => skeleton(w[0]))
  const want = String(ar).split(/\s+/).map(skeleton).filter(Boolean)
  const found = plain.flatMap((_, i) => (want.length && want.every((w, k) => plain[i + k] === w) ? [i] : []))
  if (found.length !== 1) return bad(found.length ? 'در فراز چند بار آمده؛ عبارت را بلندتر کن' : 'در فراز پیدا نشد')
  // کلمه‌های یک ترکیب با هم جابه‌جا می‌شوند، پس نصف نمی‌شوند.
  let from = found[0]
  let to = from + want.length - 1
  while (words[from][2]) from--
  while (words[to + 1]?.[2]) to++

  const meaning = faraz.m
  const start = meaning.indexOf(text)
  if (!text || start < 0) return bad(`text عین معنی فراز نیست؛ معنی: ${meaning}`)
  const label = [name, action].filter(Boolean).join(': ')
  if (!name || label.length > MAX_NAME) bad(`برچسب «${label}» خالی یا بلند است (${label.length} از ${MAX_NAME})`)
  if (/[يك!]/.test(label)) bad('«ي»، «ك» یا «!» در برچسب')
  if (text.length > MAX_TEXT) bad(`text ${text.length} نویسه است، حداکثر ${MAX_TEXT}`)
  if (!SOURCE.test(src ?? '')) bad(`منبع «${src}» به شکل «پیام امام ۲/۱۲۵» نیست`)
  // یک عبارت یک نقطه‌چین و یک کشیدن دارد؛ توضیح و نمودارش باید روی همان کلمه‌ها باشند.
  for (const [f, t] of faraz.n ?? [])
    if (f <= to && from <= t && (f !== from || t !== to))
      bad(`با توضیح «${words.slice(f, t + 1).map((w) => w[0]).join(' ')}» نصفه روی هم افتاده؛ یا عین همان عبارت یا عبارتی جدا از آن`)
  const list = (marks[code] ??= [])
  let same = 0
  for (const [fn, f, t, id] of list) {
    if (fn !== n || f > to || from > t) continue
    if (f !== from || t !== to) bad(`با عبارتی از نمودار «${id}» نصفه روی هم افتاده`)
    else if (id === chart.id) bad('در همین نمودار دو بار آمده')
    else same++
  }
  if (same >= MAX_CHARTS) bad(`در بیش از ${MAX_CHARTS} نمودار آمده؛ عبارت دیگری از فراز را بردار`)
  list.push([n, from, to, chart.id, chart.title, path, label])
  // پرانتزی که وسطش بریده شده در نمودار بی‌معنی است.
  const shown = text.replace(/ \([^)]*$/, '').replace(/[،؛:]$/, '')
  const done = /[.؟»]$/.test(shown) || start + text.length === meaning.length
  const quotes = shown.split('«').length - shown.split('»').length
  if (quotes < 0) bad('گیومه نصفه است')
  const end = (done ? '' : '…') + '»'.repeat(Math.max(quotes, 0))
  return [code, n, from, shown + end, name, ...(action ? [action] : [])]
}

function chartOf(chart) {
  if (!/^[a-z]+$/.test(chart.id)) problems.push(`${chart.title}: شناسه باید حروف کوچک لاتین باشد`)
  if (!(chart.branches?.length >= 3 && chart.branches.length <= 6)) problems.push(`${chart.title}: باید ۳ تا ۶ بخش داشته باشد`)
  return {
    title: chart.title,
    branches: (chart.branches ?? []).map(({ title, items }, i) => {
      if (!title || title.length > MAX_TITLE) problems.push(`${chart.title}: عنوان «${title}» خالی یا بلند است`)
      // بیشتر از این، نقشه در گوشی کوتاه جا نمی‌شود.
      if (!items?.length || items.length > MAX_ITEMS) problems.push(`${chart.title} › ${title}: باید ۱ تا ${MAX_ITEMS} فراز داشته باشد`)
      return { title, items: (items ?? []).map((a) => itemOf(a, chart, String(i))) }
    }),
  }
}

if (process.argv[1]?.endsWith('charts.mjs')) {
  const [flag, ...only] = process.argv.slice(2)
  /** به همین ترتیب در فهرست نمودارها می‌آیند؛ نمودار تازه را این‌جا هم بنویس. */
  const order = json('charts/order.json')
  const files = readdirSync(at('charts')).filter((f) => f.endsWith('.json') && f !== 'order.json').map((f) => f.slice(0, -5))
  const ids = flag === '--check' ? only : order
  if (flag !== '--check') for (const f of files) if (!order.includes(f)) problems.push(`${f}: در charts/order.json نیست`)
  const out = ids.map((id) => {
    const chart = json(`charts/${id}.json`)
    if (chart.id !== id) problems.push(`${id}: id با نام پرونده یکی نیست`)
    return [id, chartOf(chart)]
  })
  if (problems.length) {
    console.error(problems.join('\n'))
    process.exit(1)
  }
  const count = Object.values(marks).flat().length
  if (flag === '--check') console.log(`${ids.join('، ')}: درست است (${count} فراز)`)
  else {
    for (const [id, chart] of out) writeFileSync(at(`src/data/chart-${id}.json`), JSON.stringify(chart))
    writeFileSync(at('src/data/charts.json'), JSON.stringify({ list: out.map(([id, c]) => [id, c.title]), marks }))
    console.log(`${out.length} نمودار، ${count} عبارت`)
  }
}
