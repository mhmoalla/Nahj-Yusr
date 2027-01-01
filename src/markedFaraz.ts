import type { Place } from './lastRead'
import { pieces } from './nahj'

const KEY = 'nahj-marks'
const NOTES = 'nahj-mark-notes'

export const samePlace = (a: Place, b: Place) => a.piece === b.piece && a.faraz === b.faraz

/** فرازهایی که خواننده نشان کرده، تازه‌ترین اول. ذخیره‌شده به شکل «2:255,18:10» است. */
export function readMarks(): Place[] {
  try {
    return (localStorage.getItem(KEY) ?? '')
      .split(',')
      .map((text) => {
        const [piece, faraz] = text.split(':').map(Number)
        return { piece, faraz }
      })
      .filter(({ piece, faraz }) => faraz >= 1 && faraz <= (pieces[piece - 1]?.farazes ?? 0))
  } catch {
    return []
  }
}

export function saveMarks(marks: Place[]) {
  try {
    localStorage.setItem(KEY, marks.map((m) => `${m.piece}:${m.faraz}`).join(','))
  } catch {
    // حالت خصوصی مرورگر: نشان‌ها فقط تا بسته‌شدن صفحه می‌مانند
  }
}

/** یادداشت خواننده برای فرازهای نشان‌شده؛ کلیدش «2:255» است. */
export type MarkNotes = Record<string, string>
export const placeKey = ({ piece, faraz }: Place) => `${piece}:${faraz}`

export function readMarkNotes(): MarkNotes {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(NOTES) ?? '{}')
    return saved && typeof saved === 'object' ? (saved as MarkNotes) : {}
  } catch {
    return {}
  }
}

/** با برداشتن نشان، یادداشت پاک نمی‌شود تا اگر اشتباهی بود یا فراز دوباره نشان شد، برگردد. */
export function saveMarkNotes(notes: MarkNotes) {
  try {
    localStorage.setItem(NOTES, JSON.stringify(notes))
  } catch {
    // حالت خصوصی مرورگر: یادداشت فقط تا بسته‌شدن این صفحه می‌ماند
  }
}

/** نشان این فراز را می‌گذارد یا برمی‌دارد و فهرست تازه را برمی‌گرداند. */
export function toggleMark(place: Place): Place[] {
  const marks = readMarks()
  const rest = marks.filter((m) => !samePlace(m, place))
  const now = rest.length < marks.length ? rest : [place, ...marks]
  saveMarks(now)
  return now
}
