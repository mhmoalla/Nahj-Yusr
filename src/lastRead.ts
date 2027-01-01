import { pieces } from './nahj'

const KEY = 'nahj-last-read'
const MAX = 3

export interface Place {
  piece: number
  faraz: number
}

const same = (a: Place, b: Place) => a.piece === b.piece && a.faraz === b.faraz

/** سه جای آخری که کاربر خوانده، تازه‌ترین اول. ذخیره‌شده به شکل «۲:۲۵۵,۱۸:۱۰» است. */
export function lastPlaces(): Place[] {
  try {
    return (localStorage.getItem(KEY) ?? '')
      .split(',')
      .map((text) => {
        const [piece, faraz] = text.split(':').map(Number)
        return { piece, faraz }
      })
      .filter(({ piece, faraz }) => faraz >= 1 && faraz <= (pieces.find((s) => s.id === piece)?.farazes ?? 0))
      .slice(0, MAX)
  } catch {
    return []
  }
}

/**
 * با هر ورق زدن از from به to. اگر from خودش ثبت شده بود، همان خواندن ادامه دارد و جایش عوض می‌شود؛
 * وگرنه خواندن از جای تازه‌ای شروع شده و جاهای قبلی سر جایشان می‌مانند.
 */
export function rememberPlace(from: Place, to: Place) {
  try {
    const rest = lastPlaces().filter((p) => !same(p, from) && !same(p, to))
    localStorage.setItem(KEY, [to, ...rest].slice(0, MAX).map((p) => `${p.piece}:${p.faraz}`).join(','))
  } catch {
    // حالت خصوصی مرورگر: دفعهٔ بعد جای قبلی پیشنهاد نمی‌شود
  }
}
