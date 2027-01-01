import { ARABIC_FONT, type Faraz, type Part } from './nahj'
import { textScale } from './textSize'

/** کلمهٔ i از فراز n */
export interface Token {
  n: number
  i: number
}

/** یک صفحه: چند فراز کوتاه پشت سر هم، یک فراز کامل، یا بخشی از فرازی که در یک صفحه جا نمی‌شود. */
export interface Page {
  piece: number
  /** اولین و آخرین فراز صفحه */
  faraz: number
  to: number
  part: number
  parts: number
  /** کلمه‌ها، خط به خط */
  lines: Token[][]
  /** اولین کلمهٔ صفحه در فراز اول و آخرین کلمه‌اش در فراز آخر */
  first: number
  last: number
}

export interface Metrics {
  width: number
  height: number
  fontSize: number
  lineHeight: number
  gap: number
}

const clamp = (min: number, v: number, max: number) => Math.min(max, Math.max(min, v))

export function metricsFor(width: number, height: number): Metrics {
  // اگر کاربر نوشته را بزرگ کرده باشد، فراز هم به همان نسبت بزرگ می‌شود.
  const scale = textScale()
  const fontSize = Math.round(clamp(34, Math.min(width, height) * 0.1, 54) * scale)
  return { width, height, fontSize, lineHeight: Math.round(fontSize * 2), gap: fontSize * 0.26 }
}

/** بیشترین تعداد خط در هر صفحه؛ بقیهٔ فراز با «…» به صفحهٔ بعد می‌رود. */
const MAX_LINES = 5
/** فرازهای کوتاه تا این تعداد خط کنار هم در یک صفحه می‌آیند. */
const GROUP_LINES = 3
/** اگر بخش‌های متن بار نشده باشند، فرازها ده‌تا ده‌تا چیده می‌شوند. */
const BLOCK = 10

/** شکستن فراز بلند بعد از این نشانه‌ها طبیعی‌تر است. */
const WAQF = /[.،؛:؟]$/

/** شکستن کلمه‌های from تا to (خود to نه) در خط‌هایی به عرض limit */
function breakLines(from: number, to: number, limit: number, width: (i: number) => number) {
  const lines: number[][] = []
  let room = -1
  for (let i = from; i < to; i++) {
    const w = width(i)
    if (!lines.length || w > room) {
      lines.push([])
      room = limit
    }
    lines[lines.length - 1].push(i)
    room -= w
  }
  return lines
}

/**
 * صفحه‌های هر بخش متن فقط وقتی لازم شود حساب می‌شود، نه همهٔ متن با هم؛
 * وگرنه باز شدن متن بلندی مثل بقره روی گوشی مکث می‌کند.
 */
export function paginate(piece: number, farazes: Faraz[], parts: Part[] | undefined, m: Metrics) {
  const ctx = document.createElement('canvas').getContext('2d')!
  ctx.font = `${m.fontSize}px "${ARABIC_FONT}", "Vazirmatn Variable"`
  ctx.direction = 'rtl'
  const cache = new Map<string, number>()
  const measure = (text: string) => {
    let w = cache.get(text)
    if (w === undefined) cache.set(text, (w = ctx.measureText(text).width + m.gap))
    return w
  }
  /** عرض کلمه‌های فراز؛ نشان پایان فراز از کلمهٔ آخر جدا نمی‌شود. */
  const widthsOf = (faraz: Faraz) => {
    const widths = faraz.words.map((w) => measure(w[0]))
    widths[widths.length - 1] += measure(faraz.end)
    return widths
  }

  const maxWidth = Math.min(m.width - 32, 760)
  // بالای فراز همیشه جای ترجمهٔ کلمه می‌ماند؛ پایین هم همان اندازه تا فراز وسط بماند.
  // با نوشتهٔ بزرگ، ترجمه و عنوان بخش هم جای بیشتری می‌خواهند.
  const reserve = clamp(84, m.height * 0.18, 170) * textScale()
  /** بیشترین تعداد خط هر صفحه */
  const maxLines = Math.max(1, Math.min(MAX_LINES, Math.floor((m.height - 2 * reserve) / m.lineHeight)))
  const moreWidth = m.fontSize // جای «…» آخر صفحه‌ای که فرازش ادامه دارد و اول صفحهٔ بعدش

  // کم‌عرض‌ترین حالتی که تعداد خط را زیاد نکند، تا خط‌ها هم‌اندازه شوند.
  const balanced = (from: number, to: number, width: (i: number) => number) => {
    const target = breakLines(from, to, maxWidth, width).length
    let lo = 0
    let hi = maxWidth
    while (hi - lo > 4) {
      const mid = (lo + hi) / 2
      if (breakLines(from, to, mid, width).length <= target) hi = mid
      else lo = mid
    }
    return breakLines(from, to, hi, width)
  }

  /** صفحه‌های یک فراز به‌تنهایی */
  const split = (faraz: Faraz, widths: number[]): Page[] => {
    const count = widths.length
    const widthIn = (from: number, to: number) => (i: number) =>
      widths[i] + (i === to - 1 && to < count ? moreWidth : 0) + (i === from && from > 0 ? moreWidth : 0)
    const linesOf = (from: number, to: number) => breakLines(from, to, maxWidth, widthIn(from, to))

    const ranges: [number, number][] = []
    for (let from = 0; from < count; ) {
      const lines = linesOf(from, count)
      if (lines.length <= maxLines) {
        ranges.push([from, count])
        break
      }
      const limit = lines[maxLines][0]
      const ideal = (count - from) / Math.ceil(lines.length / maxLines)
      let best = from + 1
      let bestScore = Infinity
      for (let end = from + 1; end <= limit; end++) {
        if (faraz.words[end]?.[2]) continue // ترکیب بین دو صفحه نصف نمی‌شود
        // «…» هم باید در خط آخر جا شود.
        if (end > from + 1 && linesOf(from, end).length > maxLines) break
        // عبارتی که توضیح دارد هم تا بشود در یک صفحه می‌ماند.
        const cutsNote = faraz.notes?.some((n) => end > n.from && end <= n.to)
        const score = Math.abs(end - from - ideal) + (WAQF.test(faraz.words[end - 1][0]) ? 0 : 7) + (cutsNote ? 7 : 0)
        if (score < bestScore) [best, bestScore] = [end, score]
      }
      ranges.push([from, best])
      from = best
    }

    return ranges.map(([from, to], part) => ({
      piece,
      faraz: faraz.n,
      to: faraz.n,
      part,
      parts: ranges.length,
      lines: balanced(from, to, widthIn(from, to)).map((line) => line.map((i) => ({ n: faraz.n, i }))),
      first: from,
      last: to - 1,
    }))
  }

  /**
   * صفحه‌های فرازهای from تا to: فرازهای کوتاه کنار هم، با کمترین تعداد صفحه؛
   * و میان چیدمان‌های هم‌تعداد، آن که صفحه‌هایش هم‌اندازه‌ترند، تا فراز دوکلمه‌ای تنها نماند.
   */
  const layBlock = (from: number, to: number): Page[] => {
    const list = farazes.slice(from - 1, to)
    const widths = list.map(widthsOf)
    const alone = list.map((faraz, k) => split(faraz, widths[k]))
    /** cost[k]: هزینهٔ چیدن فراز k تا آخر؛ next[k]: اولین فراز صفحهٔ بعد */
    const cost: number[] = Array(list.length + 1).fill(0)
    const next: number[] = []
    for (let k = list.length - 1; k >= 0; k--) {
      cost[k] = Infinity
      const row: number[] = []
      let sum = 0
      for (let j = k; j < list.length; j++) {
        if (j > k && (alone[k].length > 1 || alone[j].length > 1)) break
        for (const w of widths[j]) {
          row.push(w)
          sum += w / maxWidth
        }
        if (j > k && breakLines(0, row.length, maxWidth, (i) => row[i]).length > Math.min(GROUP_LINES, maxLines)) break
        const c = 1000 + sum * sum + cost[j + 1]
        if (c < cost[k]) [cost[k], next[k]] = [c, j + 1]
      }
    }

    const pages: Page[] = []
    for (let k = 0; k < list.length; k = next[k]) {
      const end = next[k]
      if (end === k + 1) {
        pages.push(...alone[k])
        continue
      }
      const group = list.slice(k, end)
      const tokens = group.flatMap((faraz) => faraz.words.map((_, i) => ({ n: faraz.n, i })))
      const row = widths.slice(k, end).flat()
      pages.push({
        piece,
        faraz: group[0].n,
        to: group[group.length - 1].n,
        part: 0,
        parts: 1,
        lines: balanced(0, row.length, (i) => row[i]).map((line) => line.map((i) => tokens[i])),
        first: 0,
        last: tokens[tokens.length - 1].i,
      })
    }
    return pages
  }

  // دو بخش متن در یک صفحه نمی‌آیند؛ عنوان بالای صفحه و «جای فراز در متن» همیشه مال همهٔ صفحه است.
  const blocks: { from: number; to: number }[] =
    parts ??
    Array.from({ length: Math.ceil(farazes.length / BLOCK) }, (_, b) => ({
      from: b * BLOCK + 1,
      to: Math.min(farazes.length, (b + 1) * BLOCK),
    }))
  const blockOf = (faraz: number) => blocks.findIndex((b) => faraz >= b.from && faraz <= b.to)
  const ready: Page[][] = []
  /** صفحه‌های بخش b، یا undefined اگر متن چنین بخشی ندارد */
  const pagesOf = (b: number): Page[] | undefined =>
    blocks[b] && (ready[b] ??= layBlock(blocks[b].from, blocks[b].to))

  return {
    /** صفحه‌ای که این کلمهٔ فراز در آن است */
    at: (faraz: number, word: number) =>
      pagesOf(blockOf(faraz))!.find(
        (p) => faraz >= p.faraz && faraz <= p.to && (p.parts === 1 || (word >= p.first && word <= p.last)),
      )!,
    /** صفحه‌ای که delta صفحه بعد (یا قبل) از page است؛ undefined یعنی متن تمام شده */
    near(page: Page, delta: number): Page | undefined {
      let b = blockOf(page.faraz)
      let list = pagesOf(b)
      let i = list!.indexOf(page) + delta
      while (list && i < 0) {
        list = pagesOf(--b)
        i += list?.length ?? 0
      }
      while (list && i >= list.length) {
        i -= list.length
        list = pagesOf(++b)
      }
      return list?.[i]
    },
  }
}
