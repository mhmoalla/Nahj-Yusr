/**
 * از scripts/book.json (متن عربی) و content/*.txt (معنی و توضیح) پرونده‌های src/data را می‌سازد.
 * اگر چیزی درست نباشد، می‌گوید و چیزی نمی‌سازد.
 *   node scripts/build.mjs              همه
 *   node scripts/build.mjs --check k27  فقط سنجیدن یک یا چند متن
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'

const root = new URL('..', import.meta.url)
const at = (path) => new URL(path, root)
const book = JSON.parse(readFileSync(at('scripts/book.json'), 'utf8'))
const byId = new Map(book.map((b) => [b.id, b]))
/** متن بلند چند پرونده دارد: n53.1، n53.2 …؛ هر کدام فرازهای [از، تا]ی برگه را می‌پوشاند. */
const { ranges } = JSON.parse(readFileSync(at('scripts/batches.json'), 'utf8'))
const partsOf = (id) => Object.keys(ranges).filter((p) => p.startsWith(id + '.'))

const LIMIT = { نام: 24, موضوع: 45, زمان: 45, معرفی: 220, بخش: 24, 'متن بخش': 175, توضیح: 260, نکته: 150, پرسش: 70, پاسخ: 450 }
const SOURCE = /^(پیام امام|ابن‌میثم) [۰-۹]+\/[۰-۹]+(–[۰-۹]+)?(، ([۰-۹]+\/)?[۰-۹]+(–[۰-۹]+)?)*$/
const BOOK = /^(پیام امام|ابن‌میثم): /

/** حروف اصلی کلمه؛ نوشتهٔ بی‌اعراب نویسنده با متن اعراب‌دار با همین مقایسه می‌شود. */
export const skeleton = (word) =>
  word
    .replace(/[\u064B-\u065F\u0670\u0610-\u061Aـ]/g, '')
    .replace(/[أإآٱا]/g, '')
    .replace(/[ىیئ]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/[ةۀ]/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/[^\u0621-\u064A]|ء/g, '')

const count = (text) => [...text].length

function parse(name, text) {
  const errors = []
  const id = name.split('.')[0]
  const piece = byId.get(id)
  const range = ranges[name]
  const fail = (line, message) => errors.push(`${name}:${line} ${message}`)
  const words = piece.faraz.slice(0, range?.[1]).flatMap((f) => f.ar.split(' '))
  const starts = []
  piece.faraz.reduce((sum, f) => (starts.push(sum), sum + f.ar.split(' ').length), 0)
  const out = { head: {}, faraz: [], parts: [], qa: [] }
  const limit = (line, name, value) => {
    if (!value) fail(line, `${name} خالی است`)
    else if (count(value) > LIMIT[name]) fail(line, `${name} ${count(value)} نویسه است؛ حداکثر ${LIMIT[name]}`)
    if (/!/.test(value ?? '')) fail(line, 'علامت تعجب نمی‌آید')
    if (/[يك]/.test((value ?? '').replace(/«[^»]*»/g, ''))) fail(line, '«ي» یا «ك» عربی در متن فارسی')
  }
  const fields = (line, body, n) => {
    const list = body.split('|').map((s) => s.trim())
    if (list.length !== n) fail(line, `باید ${n} تکه با | باشد؛ ${list.length} تاست`)
    return list
  }
  /** بعد از اولین ناهماهنگی با متن، بقیهٔ کلمه‌ها سنجیده نمی‌شوند تا خطاها سیل نشود. */
  let lost = false
  let pos = range ? starts[range[0] - 1] : 0
  /** جای عبارت در فراز آخر: [از کلمهٔ، تا کلمهٔ] */
  const find = (line, phrase) => {
    const f = out.faraz.at(-1)
    const want = phrase.split(/\s+/).map(skeleton).filter(Boolean)
    const have = f.words.map((w) => skeleton(w[0]))
    for (let i = 0; i + want.length <= have.length; i++) if (want.length && want.every((w, k) => have[i + k] === w)) return [i, i + want.length - 1]
    if (!lost) fail(line, `«${phrase}» در این فراز نیست`)
  }

  text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((raw, i) => {
    const line = i + 1
    const s = raw.trim()
    if (!s || s.startsWith('#')) return
    const last = out.faraz.at(-1)
    if (s.startsWith('==')) {
      const [title, body] = fields(line, s.slice(2), 2)
      limit(line, 'بخش', title)
      limit(line, 'متن بخش', body)
      out.parts.push([out.faraz.length + 1, 0, title, body])
    } else if (s.startsWith('>r')) {
      const n = Number(s.slice(2).trim())
      const f = piece.faraz[n - 1]
      if (!f) return fail(line, `فراز ${n} در برگه نیست`)
      if (!f.k) fail(line, `فراز ${n} سخن امام است؛ باید با > و معنی بیاید`)
      if (!lost && starts[n - 1] !== pos) fail(line, `این‌جا نوبت «${words.slice(pos, pos + 4).join(' ')}» است، نه فراز ${n}`)
      const list = f.ar.split(' ')
      pos = starts[n - 1] + list.length
      out.faraz.push({ line, r: 1, words: list.map((w) => [w, '']), notes: [], grammar: [] })
    } else if (s.startsWith('>')) {
      const list = []
      for (const item of s.slice(1).split(' / ')) {
        const eq = item.indexOf('=')
        if (eq < 0) { fail(line, `«${item.trim()}» معنی ندارد`); continue }
        const ar = item.slice(0, eq).trim().split(/\s+/).filter((w) => skeleton(w))
        const fa = item.slice(eq + 1).trim()
        if (!fa) fail(line, `«${ar.join(' ')}» معنی ندارد`)
        if (count(fa) > 75) fail(line, `معنی «${ar.join(' ')}» ${count(fa)} نویسه است`)
        if (ar.length > 5) fail(line, `«${ar.join(' ')}» بیشتر از چهار کلمه است`)
        if (/[!=[\]{}]|[.،؛]$/.test(fa)) fail(line, `نشانهٔ اضافه در معنی «${ar.join(' ')}»`)
        if (/[يك]/.test(fa)) fail(line, `«ي» یا «ك» عربی در معنی «${ar.join(' ')}»`)
        if ((fa.match(/\(/g) ?? []).length !== (fa.match(/\)/g) ?? []).length) fail(line, `پرانتز باز مانده: «${fa}»`)
        ar.forEach((w, k) => {
          const real = words[pos]
          if (real === undefined) return lost ? undefined : fail(line, `«${w}» بعد از پایان متن است`)
          if (!lost && skeleton(real) !== skeleton(w)) {
            fail(line, `نوشته شده «${w}» ولی متن «${real}» است (بعد از «${words.slice(Math.max(0, pos - 3), pos).join(' ')}»)`)
            // تا یک کلمهٔ جاافتاده بقیهٔ فراز را هم خطا نشان ندهد
            const jump = words.slice(pos, pos + 6).findIndex((x) => skeleton(x) === skeleton(w))
            if (jump > 0) pos += jump
            else lost = true
          }
          list.push(k ? [words[pos], fa, 1] : [words[pos], fa])
          pos++
        })
      }
      out.faraz.push({ line, words: list, notes: [], grammar: [] })
      if (list.length > 34) fail(line, `فراز ${list.length} کلمه است؛ بشکنش`)
    } else if (s.startsWith('=')) {
      if (!last || last.meaning) return fail(line, 'معنی روان باید درست زیر فرازش باشد')
      last.meaning = s.slice(1).trim()
      if (!last.meaning || /!|[يك]/.test(last.meaning)) fail(line, 'معنی روان خالی است یا «!»، «ي» یا «ك» دارد')
    } else if (s.startsWith('!')) {
      // اعراب خراب چاپ را درست می‌کند؛ خود حروف عوض نمی‌شود.
      const [ar, right] = fields(line, s.slice(1), 2)
      if (!last) return fail(line, 'اصلاح اعراب پیش از فراز آمده')
      if (ar.includes(' ') || skeleton(ar) !== skeleton(right ?? '')) return fail(line, `اصلاح «${right}» باید یک کلمه و با همان حروف «${ar}» باشد`)
      const range = find(line, ar)
      if (range) last.words[range[0]][0] = right + (/[.،؛:؟»)]+$/.exec(last.words[range[0]][0])?.[0] ?? '')
    } else if (s.startsWith('*')) {
      const [ar, fa, src] = fields(line, s.slice(1), 3)
      limit(line, 'توضیح', fa)
      if (!BOOK.test(fa ?? '')) fail(line, 'توضیح باید با نام کتاب شروع شود: «پیام امام: »')
      if (!SOURCE.test(src ?? '')) fail(line, `منبع «${src}» به شکل «پیام امام ۲/۱۲۵» نیست`)
      if (!last) return fail(line, 'توضیح پیش از فراز آمده')
      const range = find(line, ar)
      if (range && last.notes.some((n) => range[0] <= n[1] && range[1] >= n[0])) fail(line, 'دو توضیح روی هم افتاده‌اند')
      if (range) last.notes.push([...range, fa, src])
    } else if (s.startsWith('~')) {
      const [ar, stem, fa, src] = fields(line, s.slice(1), 4)
      limit(line, 'نکته', fa)
      if (src !== 'صبحی صالح' && !SOURCE.test(src ?? '')) fail(line, `منبع «${src}» درست نیست`)
      if (!last) return fail(line, 'نکته پیش از فراز آمده')
      const range = find(line, ar)
      if (range && last.grammar.some((n) => range[0] <= n[1] && range[1] >= n[0])) fail(line, 'دو نکته روی هم افتاده‌اند')
      if (range) last.grammar.push([...range, stem, fa])
    } else if (s.startsWith('?')) {
      const [q, a, src] = fields(line, s.slice(1), 3)
      limit(line, 'پرسش', q)
      limit(line, 'پاسخ', a)
      if (!BOOK.test(a ?? '')) fail(line, 'پاسخ باید با نام کتاب شروع شود')
      if (!SOURCE.test(src ?? '')) fail(line, `منبع «${src}» درست نیست`)
      out.qa.push([q, a])
    } else {
      const m = /^(نام|موضوع|زمان|معرفی|منبع):\s*(.*)$/.exec(s)
      if (!m) return fail(line, `این خط شناخته نشد: «${s.slice(0, 40)}»`)
      if (m[1] === 'منبع') { if (!SOURCE.test(m[2])) fail(line, `منبع «${m[2]}» درست نیست`) } else limit(line, m[1], m[2])
      if (m[1] === 'معرفی' && !BOOK.test(m[2])) fail(line, 'معرفی باید با نام کتاب شروع شود')
      out.head[m[1]] = m[2]
    }
  })

  for (const f of out.faraz) if (!f.meaning) fail(f.line, 'این فراز معنی روان (=) ندارد')
  if (!lost && pos < words.length) fail('آخر', `متن تمام نشده؛ از «${words.slice(pos, pos + 6).join(' ')}» مانده است`)
  const first = !range || range[0] === 1
  if (first && !out.head.نام) fail(1, '«نام» نیامده است')
  if (first && id[0] !== 'h' && (!out.head.معرفی || !out.head.منبع || !out.head.موضوع)) fail(1, 'خطبه و نامه «موضوع»، «معرفی» و «منبع» می‌خواهند')
  if (id[0] === 'h' && out.parts.length) fail(1, 'حکمت بخش ندارد')
  if (out.parts.length) {
    if (first && out.parts[0][0] !== 1) fail(1, 'بخش اول باید پیش از فراز اول باشد')
    out.parts.forEach((p, k) => (p[1] = (out.parts[k + 1]?.[0] ?? out.faraz.length + 1) - 1))
    for (const p of out.parts) if (p[1] < p[0]) fail(1, `بخش «${p[2]}» فراز ندارد`)
  }
  return { ...out, errors }
}

const readFile = (name) => parse(name, readFileSync(at(`content/${name}.txt`), 'utf8'))
/** همهٔ تکه‌های یک متن، پشت سر هم */
function read(id) {
  const names = partsOf(id)
  if (!names.length || existsSync(at(`content/${id}.txt`))) return readFile(id)
  const all = { head: {}, faraz: [], parts: [], qa: [], errors: [] }
  for (const name of names) {
    const d = readFile(name)
    const before = all.faraz.length
    // تکه‌ای که با بخش تازه شروع نشده، ادامهٔ بخش قبل است.
    if (all.parts.length) all.parts.at(-1)[1] = before + (d.parts[0]?.[0] ?? d.faraz.length + 1) - 1
    all.parts.push(...d.parts.map(([a, b, ...rest]) => [a + before, b + before, ...rest]))
    all.faraz.push(...d.faraz)
    all.qa.push(...d.qa)
    all.errors.push(...d.errors)
    Object.assign(all.head, d.head)
  }
  return all
}
const args = process.argv.slice(2)

if (args[0] === '--check') {
  let bad = 0
  for (const id of args.slice(1)) {
    if (!byId.has(id.split('.')[0]) || !existsSync(at(`content/${id}.txt`))) { console.log(`${id}: پرونده نیست`); bad++; continue }
    const { errors, faraz } = readFile(id)
    bad += errors.length
    console.log(errors.length ? errors.slice(0, 25).join('\n') : `${id}: درست است (${faraz.length} فراز)`)
  }
  process.exit(bad ? 1 : 0)
}

const files = new Set(existsSync(at('content')) ? readdirSync(at('content')).map((f) => f.replace(/\.txt$/, '')) : [])
// متن چندتکه پس از join.py یک پرونده دارد؛ پیش از آن تا همهٔ تکه‌هایش نیامده، فقط عربی است.
const ids = new Set(book.map((b) => b.id).filter((id) => files.has(id) || (partsOf(id).length > 0 && partsOf(id).every((p) => files.has(p)))))
const done = new Map([...ids].map((id) => [id, read(id)]))
const errors = [...done.values()].flatMap((d) => d.errors)
if (errors.length) {
  console.error(errors.slice(0, 40).join('\n'))
  console.error(`${errors.length} خطا؛ چیزی ساخته نشد.`)
  process.exit(1)
}

rmSync(at('src/data'), { recursive: true, force: true })
mkdirSync(at('src/data'), { recursive: true })
const write = (name, data) => writeFileSync(at(`src/data/${name}.json`), JSON.stringify(data))
const index = []
const search = []
/** حکمت‌ها کوتاه‌اند؛ چهل‌تا چهل‌تا در یک پرونده می‌روند. */
const packs = {}
book.forEach((piece, i) => {
  const d = done.get(piece.id)
  const data = d
    ? {
        f: d.faraz.map(({ words, meaning, notes, grammar, r }) => ({ w: words, m: meaning, ...(r && { r }), ...(notes.length && { n: notes }), ...(grammar.length && { g: grammar }) })),
        a: {
          topic: d.head.موضوع, when: d.head.زمان, intro: d.head.معرفی,
          ...(d.parts.length && { parts: d.parts }), ...(d.qa.length && { qa: d.qa }),
        },
      }
    : { f: piece.faraz.map((f) => ({ w: f.ar.split(' ').map((w) => [w, '']), ...(f.k && { r: 1 }) })) }
  const title = d?.head.نام ?? ''
  index.push([piece.id, title, data.f.length, d ? 1 : 0, d?.head.معرفی ? 1 : 0])
  data.f.forEach((f, n) => search.push([i + 1, n + 1, 'text', f.w.map((w) => w[0]).join(' '), ...(f.m ? [f.m] : [])]))
  d?.parts.forEach(([from, , title, text]) => search.push([i + 1, from, 'part', `${title}: ${text}`]))
  d?.qa.forEach(([q, a], n) => search.push([i + 1, n + 1, 'question', q, a]))
  if (piece.id[0] === 'h') (packs[Math.floor((Number(piece.id.slice(1)) - 1) / 40)] ??= {})[piece.id] = data
  else write(piece.id, data)
})
for (const [n, pack] of Object.entries(packs)) write(`h-${n}`, pack)
write('pieces', index)
write('search', search)
console.log(`${book.length} متن، ${done.size} متن با معنی`)
