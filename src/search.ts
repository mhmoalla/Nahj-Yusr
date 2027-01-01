import { kinds, pieces, type PieceInfo } from './nahj'

/** نام‌های معروفی که شاید در عنوان ما نباشد. */
const otherNames: Record<string, string[]> = {
  k3: ['شقشقیه'],
  k83: ['غراء'],
  k91: ['اشباح'],
  k165: ['طاووس'],
  k192: ['قاصعه'],
  k193: ['متقین', 'همام', 'پرهیزگاران'],
  n31: ['وصیت به امام حسن', 'نامه به فرزند'],
  n45: ['عثمان بن حنیف', 'فدک'],
  n47: ['وصیت‌نامه', 'وصیت به حسن و حسین'],
  n53: ['عهدنامه مالک اشتر', 'مالک اشتر'],
}

/** رقم‌های فارسی و عربی را به 0 تا 9 برمی‌گرداند. */
export const latinDigits = (text: string) =>
  text
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0))

/** حرف‌های فارسی و عربی را یکی می‌کند و اعراب، همزهٔ تنها، فاصله و نیم‌فاصله را برمی‌دارد. */
export function plain(text: string) {
  return latinDigits(text.normalize('NFC'))
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ك/g, 'ک')
    .replace(/[يىئ]/g, 'ی')
    .replace(/[ةۀہە]/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/[^\p{L}\p{N}]|[ءـۥۦۧۨ]/gu, '')
}

const index = pieces.map((piece) => ({ piece, names: [piece.title, ...(otherNames[piece.code] ?? [])].filter(Boolean).map(plain) }))

/** direct یعنی با زدن کلید جست‌وجو می‌توان به همین متن رفت. */
interface Match {
  found: PieceInfo[]
  error?: string
  direct?: boolean
}

/** «۲۷» هر سه را می‌آورد؛ «خطبه ۲۷»، «خطبهٔ ۲۷» و «خ ۲۷» فقط خطبه را. */
export function searchPieces(text: string): Match {
  const query = plain(text)
  if (!query) return { found: pieces }
  const address = /^(\D*)(\d+)$/.exec(query)
  if (address) {
    const [, word, number] = address
    const kind = word && kinds.find(({ name }) => plain(name) === word || name[0] === word)
    if (!word || kind) {
      const found = pieces.filter((p) => p.number === Number(number) && (!kind || p.kind === kind.id))
      if (found.length) return { found, direct: found.length === 1 }
      return { found, error: kind ? `این شماره در ${kind.plural} نیست.` : 'این شماره پیدا نشد.' }
    }
  }
  const rank = (names: string[]) =>
    names.includes(query) ? 0 : names.some((n) => n.startsWith(query)) ? 1 : query.length > 1 && names.some((n) => n.includes(query)) ? 2 : 3
  const found = index
    .map(({ piece, names }) => ({ piece, rank: rank(names) }))
    .filter((r) => r.rank < 3)
    .sort((a, b) => a.rank - b.rank)
  return { found: found.map((r) => r.piece), direct: found[0]?.rank === 0 }
}
