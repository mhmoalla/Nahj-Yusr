import raw from './data/search.json'
import { plain } from './search'

type Kind = 'text' | 'part' | 'question'
type Entry = [piece: number, n: number, kind: Kind, title: string, body?: string]

const prepare = ([piece, n, kind, title, body]: Entry) => ({
  piece, n, kind, title, body, primary: plain(title), secondary: plain(body ?? ''),
})

// تکه‌تکه آماده می‌شود تا کاربر وسط نوشتن معطل نماند؛ import این پرونده بعد از آماده شدن همه‌اش تمام می‌شود.
const entries = raw as unknown as Entry[]
const index: ReturnType<typeof prepare>[] = []
while (index.length < entries.length) {
  index.push(...entries.slice(index.length, index.length + 300).map(prepare))
  await new Promise((next) => setTimeout(next))
}

const cut = (text: string, start: number) =>
  (start ? '… ' : '') + (text.length > start + 110 ? text.slice(start, start + 110).replace(/\s+\S*$/, '') + ' …' : text.slice(start))

const SKIP = new Set(['چرا', 'را', 'در', 'به', 'از', 'درباره', 'دربارهٔ'].map(plain))

/** عبارت دقیق جلوتر از واژه‌های پراکنده می‌آید. */
export function findContent(query: string) {
  const key = plain(query)
  const terms = query.split(/\s+/).map(plain).filter((t) => t.length > 1 && !SKIP.has(t))
  const results = []
  for (const { piece, n, kind, title, body, primary, secondary } of index) {
    const at = primary.indexOf(key)
    const other = secondary.indexOf(key)
    const has = (t: string) => primary.includes(t) || secondary.includes(t)
    if (at < 0 && other < 0 && !(terms.length > 1 && terms.every(has))) continue
    const rank = at === 0 ? 0 : at > 0 ? 1 : other >= 0 ? 2 : 3
    const arabic = kind === 'text' && (at >= 0 || !body)
    const text = kind === 'text' && !arabic ? body! : title
    const position = arabic || kind !== 'text' ? at : other
    // فراز بلند را از نزدیکی عبارت پیداشده نشان بده.
    let start = 0
    if (kind === 'text' && position > 36) {
      let left = position - 22
      for (const word of text.split(' ')) {
        left -= plain(word).length
        if (left < 0) break
        start += word.length + 1
      }
    }
    results.push({ piece, n, kind, arabic, rank, preview: cut(text, start) })
  }
  // خود عبارت عربی پیدا شده است؛ فرازهایی که فقط همین کلمه‌ها را پراکنده دارند نتیجه را شلوغ می‌کنند.
  const phrase = results.some((r) => r.arabic && r.rank < 2)
  return results.filter((r) => !(phrase && r.rank === 3 && r.kind === 'text')).sort((a, b) => a.rank - b.rank)
}
