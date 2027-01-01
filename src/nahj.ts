import amiriUrl from '@fontsource/amiri/files/amiri-arabic-400-normal.woff2?url'
import hafsUrl from 'kfgqpc-uthmanic-script-hafs-regular/arabic.otf?url'
import amiriMarksUrl from '@fontsource/amiri/files/amiri-latin-400-normal.woff2?url'
import list from './data/pieces.json'

/** joined یعنی این کلمه با کلمهٔ قبل یک عبارت است و معنی‌شان یکی است. */
export type Word = [arabic: string, persian: string, joined?: 1]
/** توضیح کوتاه یک عبارت، برای جایی که ترجمه به‌تنهایی کافی نیست؛ از کلمهٔ from تا to. */
export interface Note {
  from: number
  to: number
  text: string
  source: string
  /** نمودارهای موضوعی که این عبارت در آن‌هاست؛ عبارتی که فقط نمودار دارد متنش خالی است. */
  charts?: ChartMark[]
}
/** جای یک عبارت در نمودار: path شمارهٔ بخش است و branch برچسب خود فراز */
export interface ChartMark {
  id: string
  title: string
  path: string
  branch: string
}
/**
 * یک فراز در نمودار؛ code متن است، مثل «k27»، from اولین کلمهٔ عبارت، label برچسبش، مثل «خشم»،
 * و action کاری که در آن موقعیت می‌شود، مثل «خویشتن‌داری».
 */
export type ChartItem = [code: string, n: number, from: number, text: string, label: string, action?: string]
/** نمودار یک موضوع: بخش‌ها و فرازهایشان (charts/*.json)؛ همهٔ نمودارها همین یک ساختار را دارند. */
export interface Chart {
  title: string
  branches: { title: string; items: ChartItem[] }[]
}
/** ریشه، ساختار یا نکتهٔ لغوی یک کلمه؛ از کلمهٔ from تا to. */
export interface WordNote {
  from: number
  to: number
  /** خالی یعنی فقط نکته دارد */
  root: string
  text: string
}
/** یک تکه از متن که حرف کاملی می‌زند؛ همان کاری را می‌کند که آیه در قرآن. */
export interface Faraz {
  n: number
  end: string
  words: Word[]
  meaning?: string
  /** سخن راوی یا سید رضی، نه امام */
  narration?: boolean
  notes?: Note[]
  grammar?: WordNote[]
}
/** یک بخش از متن: چند فراز پشت سر هم که یک حرف می‌زنند. */
export interface Part {
  from: number
  to: number
  title: string
  text: string
}
/** صفحهٔ «دربارهٔ متن»: موضوع، زمان، معرفی، بخش‌ها و چند پرسش و پاسخ */
export interface About {
  topic?: string
  when?: string
  intro?: string
  parts?: Part[]
  qa: [question: string, answer: string][]
}
export interface Piece {
  farazes: Faraz[]
  about: About
}

export type Kind = 'k' | 'n' | 'h'
export const kinds: { id: Kind; name: string; plural: string }[] = [
  { id: 'k', name: 'خطبه', plural: 'خطبه‌ها' },
  { id: 'n', name: 'نامه', plural: 'نامه‌ها' },
  { id: 'h', name: 'حکمت', plural: 'حکمت‌ها' },
]

export const fa = (n: number) => n.toLocaleString('fa-IR', { useGrouping: false })
const label = { k: 'خطبهٔ', n: 'نامهٔ', h: 'حکمت' }

/** همهٔ متن‌ها پشت سر هم: ۲۴۱ خطبه، ۷۹ نامه و ۴۸۰ حکمت؛ id شمارهٔ پیوسته از ۱ است. */
export const pieces = (list as [string, string, number, number, number][]).map(([code, title, farazes, ready, about], i) => {
  const kind = code[0] as Kind
  const number = Number(code.slice(1))
  const name = `${label[kind]} ${fa(number)}`
  return { id: i + 1, code, kind, number, name, title, farazes, ready: !!ready, hasAbout: !!about, hasTitle: kind !== 'h' }
})
export type PieceInfo = (typeof pieces)[number]

/** «k27» */
export const codeOf = (piece: number) => pieces[piece - 1].code
const ids = new Map(pieces.map((p) => [p.code, p.id]))
export const pieceOf = (code: string) => ids.get(code)

/** «خطبهٔ ۲۷، فراز ۳»؛ حکمتِ یک‌فرازی فقط نامش */
export const itemLabel = ([code, n]: ChartItem) => {
  const { name, farazes } = pieces[pieceOf(code)! - 1]
  return farazes > 1 ? `${name}، فراز ${fa(n)}` : name
}

export const ARABIC_FONT = 'Uthman Taha Nahj'

/**
 * فقط برای نمایش، نه در داده و جست‌وجو: سکون در قلم عثمان طاها، مثل مصحف، با نشانهٔ سرِ «خ» نوشته می‌شود؛
 * نشانهٔ «ص» و «ع» در این قلم نیست و با فاصلهٔ نشکن پیش از خود، از امیری کنار کلمه می‌آید.
 */
export const uthmani = (text: string) => text.replaceAll('\u0652', '\u06E1').replace(/[\u0610\u0611]/g, '\u00A0$&')

/** «فراز ۱»، «فرازهای ۲ و ۳»، «فرازهای ۴ تا ۹» */
export const rangeLabel = ({ from, to }: { from: number; to: number }) =>
  from === to ? `فراز ${fa(from)}` : `فرازهای ${fa(from)} ${to === from + 1 ? 'و' : 'تا'} ${fa(to)}`

/** قلم عثمان طاها را بار می‌کند؛ اندازه‌گیری کلمه‌ها فقط بعد از این درست است. */
let font: Promise<unknown> | undefined
export function loadArabicFont() {
  // نقطه، ویرگول، نشانهٔ سؤال و مانند آن‌ها در قلم مصحف نیست یا دایرهٔ سیاه است؛ از امیری می‌آید.
  font ??= Promise.all([
    new FontFace(ARABIC_FONT, `url(${hafsUrl})`, { unicodeRange: 'U+0620-06FF, U+200C-200F' }).load(),
    new FontFace(ARABIC_FONT, `url(${amiriUrl})`, { unicodeRange: 'U+00A0, U+0600-061F' }).load(),
    new FontFace(ARABIC_FONT, `url(${amiriMarksUrl})`, { unicodeRange: 'U+0000-009F, U+00A1-00FF, U+2010-206F' }).load(),
  ])
    .then((faces) => faces.forEach((face) => document.fonts.add(face)))
    .catch((e) => {
      font = undefined
      throw e
    })
  return font
}

/** شکل فشردهٔ پرونده‌های data؛ سازنده‌اش scripts/build.mjs است. */
interface Raw {
  f: {
    w: Word[]
    m?: string
    r?: 1
    n?: [from: number, to: number, text: string, source: string][]
    g?: [from: number, to: number, root: string, text: string][]
  }[]
  a?: Omit<About, 'parts' | 'qa'> & { parts?: [from: number, to: number, title: string, text: string][]; qa?: About['qa'] }
}
// هر خطبه و نامه پروندهٔ جداست و فقط وقتی باز شود دانلود می‌شود؛ حکمت‌ها چهل‌تا چهل‌تا.
const files = import.meta.glob<Raw>('./data/[kn][0-9]*.json', { import: 'default' })
const packs = import.meta.glob<Record<string, Raw>>('./data/h-*.json', { import: 'default' })

const charts = import.meta.glob<Chart>('./data/chart-*.json', { import: 'default' })
export const loadChart = (id: string) => charts[`./data/chart-${id}.json`]()
type RawMark = [n: number, from: number, to: number, id: string, title: string, path: string, branch: string]
/** فهرست نمودارها و عبارت‌هایشان در هر متن؛ کوچک است و همه‌اش یک پرونده است. */
export const loadCharts = () =>
  import('./data/charts.json').then((file) => file.default as unknown as { list: [id: string, title: string][]; marks: Record<string, RawMark[] | undefined> })

/** عبارت‌های نمودار را به توضیح همان عبارت می‌چسباند؛ اگر توضیحی نبود، یکی با متن خالی می‌سازد. */
function withCharts(notes: Note[], marks: RawMark[]) {
  const all = [...notes]
  for (const [, from, to, id, title, path, branch] of marks) {
    const mark = { id, title, path, branch }
    const i = all.findIndex((n) => n.from === from && n.to === to)
    if (i < 0) all.push({ from, to, text: '', source: '', charts: [mark] })
    else all[i] = { ...all[i], charts: [...(all[i].charts ?? []), mark] }
  }
  return all
}

export async function loadPiece(piece: number): Promise<Piece> {
  const { code, kind, number } = pieces[piece - 1]
  const [raw, marks] = await Promise.all([
    kind === 'h' ? packs[`./data/h-${Math.floor((number - 1) / 40)}.json`]().then((pack) => pack[code]) : files[`./data/${code}.json`](),
    // بی نمودار هم متن خوانده می‌شود.
    loadCharts().then((all) => all.marks[code] ?? [], () => []),
    loadArabicFont(),
  ])
  return {
    about: {
      ...raw.a,
      parts: raw.a?.parts?.map(([from, to, title, text]) => ({ from, to, title, text })),
      qa: raw.a?.qa ?? [],
    },
    farazes: raw.f.map((f, i) => ({
      n: i + 1,
      // این قلم رقم عربی را خودش در دل گل می‌نویسد.
      end: (i + 1).toLocaleString('ar-EG', { useGrouping: false }),
      words: f.w.map(([arabic, ...rest]) => [uthmani(arabic), ...rest] as Word),
      meaning: f.m,
      narration: !!f.r,
      notes: withCharts(
        (f.n ?? []).map(([from, to, text, source]) => ({ from, to, text, source })),
        marks.filter((m) => m[0] === i + 1),
      ),
      grammar: f.g?.map(([from, to, root, text]) => ({ from, to, root, text })),
    })),
  }
}
