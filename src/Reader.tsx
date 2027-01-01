import { Fragment, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { FocusEvent, PointerEvent, ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { ChartDialog, ChartLinks, type OpenItem } from './ChartDialog'
import { GoTo } from './GoTo'
import { hintsLeft, learnHint } from './hints'
import { rememberPlace } from './lastRead'
import { readMarks, toggleMark } from './markedFaraz'
import { metricsFor, paginate, type Metrics, type Page, type Token } from './layout'
import { NoteText } from './NoteText'
import { codeOf, fa, loadPiece, pieces, rangeLabel, type ChartMark, type Faraz, type Note, type Part, type Piece } from './nahj'
import { PieceFacts } from './PieceFacts'
import { textScale } from './textSize'
import { syncBrowserBar } from './themes'

/**
 * مثل ورق‌زدن کتاب فارسی: فراز بعد سمت چپ است و با سوایپ به راست می‌آید (-1).
 * مقدار 1 یعنی برعکس.
 */
const NEXT_SIDE = -1 as 1 | -1

const SLOP = 8 // جابه‌جایی انگشت تا معلوم شود سوایپ است یا کشیدن کلمه
const SHOW_AT = 22 // از این مقدار کشیدن، ترجمه (پایین) یا توضیح (بالا) می‌آید
const HIDE_AT = 12
const FULL_AT = 150 // از این مقدار بالا کشیدن، توضیح کل صفحه را می‌گیرد
const DROP_AT = 60 // در حالت تمام‌صفحه، از این مقدار پایین کشیدن فراز برمی‌گردد
const EDGE = 40 // در حالت تمام‌صفحه، لمس این‌قدر از لبهٔ چپ و راست، حتی روی متن، فراز را برمی‌گرداند
const SIDE = 1 / 3 // لمس این سهم از چپ و راست صفحه ورق می‌زند؛ لمس وسط کاری نمی‌کند تا هر تماسی فراز را عوض نکند

/** ریشه و نکتهٔ یک کلمه؛ همراه معنی‌اش، زیر فراز می‌آید. */
type Grammar = { phrase: string; root: string; text: string }

type Gesture = {
  id: number
  x: number
  y: number
  /** whole: پایین کشیدنِ جای خالی یا شمارهٔ فراز؛ معنی کامل فرازهای صفحه یا همان فراز می‌آید */
  mode: 'wait' | 'swipe' | 'pull' | 'whole' | 'lift' | 'grow' | 'none'
  /** از این مقدار بالا کشیدن، توضیح تمام‌صفحه می‌شود */
  fullAt: number
  startOffset: number
  /** کلمهٔ زیر انگشت و کلمه‌های هم‌ترکیبش؛ همه با هم پایین می‌آیند */
  words: HTMLElement[]
  /** فرازی که کلمه یا شمارهٔ زیر انگشت مال آن است */
  faraz?: Faraz
  /** توضیحی که کلمهٔ زیر انگشت جزو آن است؛ با کشیدن به بالا می‌آید */
  note?: Note
  /** انگشت روی هیچ کلمه‌ای نیست (شمارهٔ فراز یا جای خالی)؛ بالا کشیدنش جای فراز در متن را می‌آورد */
  blank: boolean
  /** انگشت بیرون کادر فرازهاست؛ لمسش در چپ یا راست صفحه ورق می‌زند. کنار کلمه‌ها نه، تا لمسِ کمی خطا صفحه را ورق نزند. */
  outside: boolean
  trail: { x: number; t: number }[]
}

const learned = (key: string) => {
  try {
    return localStorage.getItem(key) === '1'
  } catch {
    return false
  }
}
const learn = (key: string) => {
  try {
    localStorage.setItem(key, '1')
  } catch {
    // حالت خصوصی مرورگر: راهنما دفعهٔ بعد دوباره می‌آید
  }
}

export function Reader(props: { piece: number; startFaraz: number; onAbout: (piece: number) => void; onJump: OpenItem; onClose: () => void }) {
  const { piece, startFaraz, onAbout, onJump, onClose } = props
  /** متن‌های بارشده؛ متن قبل و بعد هم وقتی خواننده به مرزشان برسد این‌جا می‌آیند. */
  const [books, setBooks] = useState<Record<number, Piece>>({})
  const [failed, setFailed] = useState<number[]>([])
  const asked = useRef(new Set<number>())
  const [size, setSize] = useState<{ w: number; h: number }>()
  const stage = useRef<HTMLDivElement>(null)

  const load = useCallback((id: number) => {
    if (!pieces[id - 1] || asked.current.has(id)) return
    asked.current.add(id)
    setFailed((list) => list.filter((n) => n !== id))
    loadPiece(id).then(
      (book) => setBooks((all) => ({ ...all, [id]: book })),
      () => {
        asked.current.delete(id)
        setFailed((list) => [...list, id])
      },
    )
  }, [])
  useEffect(() => load(piece), [load, piece])
  useEffect(syncBrowserBar, [])

  useLayoutEffect(() => {
    const el = stage.current!
    const read = () =>
      setSize((s) =>
        s?.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight },
      )
    read()
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <main className="reader" ref={stage}>
      {books[piece] && size && size.w > 0 && (
        <Pager books={books} failed={failed} load={load} size={size} startPiece={piece} startFaraz={startFaraz} onAbout={onAbout} onJump={onJump} />
      )}
      {!books[piece] && failed.includes(piece) && (
        <div className="failed" role="alert">
          <p>متن بار نشد. اینترنت را بررسی کن.</p>
          <button type="button" onClick={() => load(piece)}>
            دوباره
          </button>
        </div>
      )}
      <button type="button" className="back" aria-label="فهرست متن‌ها" onClick={onClose}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </main>
  )
}

/** صفحهٔ عنوان خطبه یا نامه، پیش از فراز اول؛ فرازش صفر است. حکمت کوتاه است و صفحهٔ عنوان ندارد. */
const titlePage = (piece: number): Page | undefined =>
  pieces[piece - 1]?.hasTitle ? { piece, faraz: 0, to: 0, part: 0, parts: 1, lines: [], first: 0, last: 0 } : undefined

const NO_FARAZ: Faraz[] = []
const NO_MEANING = 'معنی این متن هنوز آماده نشده است.'

function Pager(props: {
  books: Record<number, Piece>
  /** متن‌هایی که بار نشدند */
  failed: number[]
  load: (piece: number) => void
  size: { w: number; h: number }
  startPiece: number
  startFaraz: number
  onAbout: (piece: number) => void
  onJump: OpenItem
}) {
  const { books, failed, load, size, startPiece, startFaraz, onAbout, onJump } = props
  const metrics = useMemo(() => metricsFor(size.w, size.h), [size])
  /** صفحه‌بندی هر متن یک بار حساب می‌شود، وقتی نوبتش برسد. */
  const paged = useMemo(() => new Map<number, ReturnType<typeof paginate>>(), [metrics])
  const pagesOf = (id: number) => {
    const book = books[id]
    if (book && !paged.has(id)) paged.set(id, paginate(id, book.farazes, book.about?.parts, metrics))
    return paged.get(id)
  }

  // جای کاربر با «فراز و کلمه» نگه داشته می‌شود تا با چرخش گوشی گم نشود. فراز صفر یعنی صفحهٔ عنوان متن.
  const [pos, setPos] = useState(() => ({
    piece: startPiece,
    faraz: Math.min(pieces[startPiece - 1].farazes, Math.max(0, startFaraz)),
    // بعد از به‌روز شدن خودکار برنامه (offline.ts)، فراز چندصفحه‌ای از همان صفحه می‌آید.
    word: Number(history.state?.word) || 0,
  }))
  const { piece } = pos
  const farazes = books[piece]?.farazes ?? NO_FARAZ
  const parts = books[piece]?.about?.parts
  const page = pos.faraz ? pagesOf(piece)!.at(pos.faraz, pos.word) : titlePage(piece)!
  const onTitle = !page.faraz

  const lastOf = (id: number) => {
    const list = books[id]?.farazes
    return list && pagesOf(id)!.at(list.length, list[list.length - 1].words.length - 1)
  }
  /**
   * صفحه‌ای که delta صفحه بعد (یا قبل) از from است. میان آخر یک متن و اول متن بعد، صفحهٔ عنوان می‌آید.
   * undefined یعنی کتاب تمام شده یا آن متن هنوز بار نشده است.
   */
  const near = (from: Page, delta: number) => {
    const way = Math.sign(delta)
    let p: Page | undefined = from
    for (let left = Math.abs(delta); p && left; left--) {
      const id: number = p.piece
      if (!p.faraz) p = way > 0 ? pagesOf(id)?.at(1, 0) : lastOf(id - 1)
      else
        p = pagesOf(id)!.near(p, way) ??
          (way > 0 ? titlePage(id + 1) ?? pagesOf(id + 1)?.at(1, 0) : titlePage(id) ?? lastOf(id - 1))
    }
    return p
  }
  /** کاربر خواسته به این سمت برود (1 بعد، ‎-1 قبل) ولی متن آن سمت هنوز بار نشده است؛ تا بیاید خودش ورق می‌خورد. */
  const [waiting, setWaiting] = useState(0)
  /** متنی که از این صفحه به آن سمت می‌رسیم */
  const toward = (way: number) => (onTitle && way > 0 ? piece : piece + way)
  useEffect(() => {
    // متن بعد کمی پیش از رسیدن بار می‌شود، و متن قبل وقتی اول این متن باشیم.
    if (!near(page, 3)) load(onTitle ? piece : piece + 1)
    if (page.faraz <= 1) load(piece - 1)
  }, [books, piece, page.faraz, page.part])
  /** بخشی از متن که فرازهای این صفحه در آن‌اند؛ ‎-1 اگر متن بخش‌بندی نشده باشد */
  const partIndex = parts?.findIndex((p) => page.faraz >= p.from && page.faraz <= p.to) ?? -1
  const part = parts?.[partIndex]

  const [marks, setMarks] = useState(readMarks)
  /** فرازهای نشان‌شدهٔ هر متن؛ شمارهٔ پایان فرازشان رنگی می‌شود. */
  const markedIn = useMemo(() => {
    const map = new Map<number, number[]>()
    for (const m of marks) map.set(m.piece, [...(map.get(m.piece) ?? []), m.faraz])
    return map
  }, [marks])

  const track = useRef<HTMLDivElement>(null)
  const gesture = useRef<Gesture | null>(null)
  /** whole یعنی معنی کامل فراز است، نه یک عبارت؛ from و to می‌گوید کدام فرازها */
  const [gloss, setGloss] = useState({ text: '', on: false, whole: false, from: 0, to: 0 })
  /**
   * آنچه زیر فراز می‌آید: توضیح یک عبارت، ریشه و نکتهٔ کلمه‌ای که معنی‌اش بالاست (grammar)، یا اگر part صفر یا بیشتر باشد، جای فراز در متن.
   * full یعنی کل صفحه را گرفته است.
   */
  const [note, setNote] = useState({
    item: undefined as Note | undefined, grammar: undefined as Grammar[] | undefined, phrase: '', part: -1, on: false, full: false,
  })
  const charts = note.item?.charts
  /** نموداری که باز است */
  const [chart, setChart] = useState<ChartMark>()
  /** نموداری که خواننده از آن به این فراز آمده است */
  const [origin] = useState(() => history.state?.chart as ChartMark | undefined)
  const atOrigin = !!origin && piece === startPiece && page.faraz <= startFaraz && page.to >= startFaraz
  /** عبارتی که توضیحش بعد از برداشتن انگشت هنوز روی صفحه است */
  const held = useRef<HTMLElement[]>([])
  const [hints, setHints] = useState(hintsLeft)

  useEffect(() => {
    // صفحهٔ عنوان هم نشانی خودش را دارد («#/k2/0») تا بعد از به‌روز شدن خودکار همان بیاید.
    history.replaceState({ ...history.state, word: pos.word }, '', `#/${codeOf(piece)}/${pos.faraz}`)
  }, [piece, pos.faraz, pos.word])

  const readOffset = () => new DOMMatrixReadOnly(getComputedStyle(track.current!).transform).m41
  const moveTrack = (x: number, ms = 0) => {
    const el = track.current!
    el.style.transition = ms ? `transform ${ms}ms cubic-bezier(0.22, 0.8, 0.24, 1)` : 'none'
    el.style.transform = `translate3d(${x}px, 0, 0)`
  }

  const settle = (delta: number, speed = 0) => {
    const next = near(page, delta)
    let from = readOffset()
    if (delta && !next && pieces[toward(delta) - 1]) {
      // متن آن سمت هنوز بار نشده است.
      setWaiting(delta)
      load(toward(delta))
    }
    if (delta && next) {
      closeNote()
      flushSync(() => {
        setWaiting(0)
        setPos({ piece: next.piece, faraz: next.faraz, word: next.first })
        setGloss((g) => ({ ...g, on: false }))
      })
      // فقط با ورق زدن ثبت می‌شود؛ سر زدن به یک متن جای خواندن را عوض نمی‌کند.
      // صفحهٔ عنوان، فراز اول همان متن حساب می‌شود.
      rememberPlace({ piece, faraz: pos.faraz || 1 }, { piece: next.piece, faraz: next.faraz || 1 })
      // صفحه‌ها یک خانه جابه‌جا شدند؛ ریل همان‌قدر برعکس می‌رود تا پرشی دیده نشود.
      from += Math.sign(delta) * NEXT_SIDE * size.w
      moveTrack(from)
      track.current!.getBoundingClientRect()
    }
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const ms = speed > 0 ? Math.min(420, Math.max(220, (Math.abs(from) / speed) * 1.6)) : 380
    moveTrack(0, still ? 0 : ms)
  }

  /** رفتن به فراز دلخواه. جای خواندن با این ثبت نمی‌شود، چون شاید فقط سر زدن باشد؛ با اولین ورق زدن ثبت می‌شود. */
  const goTo = (faraz: number) => {
    closeNote()
    setGloss((g) => ({ ...g, on: false }))
    setPos({ piece, faraz, word: 0 })
    moveTrack(0)
  }

  const wordAt = (target: Element) => target.closest<HTMLElement>('[data-word]')
  /** فراز این کلمه یا این نشان پایان فراز */
  const farazAt = (target: Element): Faraz | undefined =>
    farazes[Number(target.closest<HTMLElement>('[data-faraz]')?.dataset.faraz) - 1]
  /** معنی عبارتی که این کلمه جزو آن است */
  const meaningAt = (el: HTMLElement) => farazAt(el)!.words[Number(el.dataset.word)][1]
  const wordsBetween = (el: HTMLElement, from: number, to: number) =>
    [...el.closest('.faraz')!.querySelectorAll<HTMLElement>(`[data-word][data-faraz="${el.dataset.faraz}"]`)].filter((w) => {
      const i = Number(w.dataset.word)
      return i >= from && i <= to
    })
  const phraseAt = (el: HTMLElement) => {
    const { words } = farazAt(el)!
    let from = Number(el.dataset.word)
    let to = from
    while (words[from][2]) from--
    while (words[to + 1]?.[2]) to++
    return wordsBetween(el, from, to)
  }
  const noteAt = (el: HTMLElement) => {
    const i = Number(el.dataset.word)
    return farazAt(el)!.notes?.find((n) => i >= n.from && i <= n.to)
  }
  /**
   * معنی روان همان فراز، یا همهٔ فرازهای صفحه که شمارهٔ هر کدام بعدش می‌آید.
   * ترجمه حتی در فراز چندصفحه‌ای، یک جمله‌بندی مستقل از شکست سطرهای عربی دارد.
   */
  const wholeMeaning = (only?: Faraz) => {
    const list = only ? [only] : farazes.slice(page.faraz - 1, page.to)
    const text = list.every((a) => a.meaning)
      ? list.map((a) => (list.length > 1 ? `${a.meaning} (${fa(a.n)})` : a.meaning)).join(' ')
      : NO_MEANING
    return { text, on: true, whole: true, from: list[0].n, to: list[list.length - 1].n }
  }
  /** سخن راوی و سید رضی عبارت‌به‌عبارت معنی نشده است؛ معنی روانش یک‌جا می‌آید. */
  const showWord = (el: HTMLElement) => {
    const text = meaningAt(el)
    setGloss((g) => (text ? { ...g, text, on: true, whole: false } : wholeMeaning(farazAt(el))))
  }

  const holdWords = (words: HTMLElement[]) => {
    for (const el of words) el.classList.add('pulled')
    track.current!.classList.add('pulling')
  }
  const releaseWords = (words: HTMLElement[]) => {
    for (const el of words) {
      el.classList.remove('pulled')
      el.style.transform = ''
    }
    track.current?.classList.remove('pulling', 'resting')
  }
  /** انگشت برداشته شده و این کلمه‌ها پررنگ می‌مانند؛ بقیهٔ فراز کمتر کم‌رنگ می‌شود تا خوانا بماند. */
  const rest = (words: HTMLElement[]) => {
    for (const el of words) el.style.transform = ''
    held.current = words
    track.current!.classList.add('resting')
  }
  const closeNote = () => {
    releaseWords(held.current)
    held.current = []
    setNote((n) => (n.on ? { ...n, on: false, full: false } : n))
  }
  /** هر چه بعد از برداشتن انگشت روی صفحه مانده است: توضیح، یا معنی‌ای که با لمس یا پایین کشیدن آمده */
  const closeShown = () => {
    closeNote()
    setGloss((g) => (g.on ? { ...g, on: false } : g))
  }
  const phraseText = (faraz: Faraz, from: number, to: number) =>
    faraz.words
      .slice(from, to + 1)
      .map((w) => w[0])
      .join(' ')
  const openNote = (n: Note, faraz: Faraz) =>
    setNote({
      item: n,
      grammar: undefined,
      phrase: phraseText(faraz, n.from, n.to),
      part: -1,
      on: true,
      full: false,
    })
  /** ریشه و نکتهٔ کلمه‌هایی که با این کلمه یک معنی دارند؛ اگر نداشته باشند، پایین فراز خالی می‌ماند. */
  const openGrammar = (el: HTMLElement) => {
    const faraz = farazAt(el)!
    const at = phraseAt(el).map((word) => Number(word.dataset.word))
    const grammar = faraz.grammar
      ?.filter((w) => at.some((i) => i >= w.from && i <= w.to))
      .map((w) => ({ phrase: phraseText(faraz, w.from, w.to), root: w.root, text: w.text }))
    if (grammar?.length) setNote({ item: undefined, grammar, phrase: '', part: -1, on: true, full: false })
  }
  const openPart = () => {
    setNote({ item: undefined, grammar: undefined, phrase: '', part: partIndex, on: true, full: false })
    learnHint('part')
  }
  const setFull = (full: boolean) => setNote((n) => (n.full === full ? n : { ...n, full }))
  // با چرخش گوشی کلمه‌ها جابه‌جا می‌شوند.
  useEffect(closeShown, [size])

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (gesture.current || !e.isPrimary || e.button !== 0) return
    const target = e.target as Element
    // گرفتن لمس روی «اطلاعات بیشتر» نمی‌گذارد کلیک به خود دکمه برسد؛ اگر کشیده شد، در onPointerMove گرفته می‌شود.
    if (!target.closest('button')) e.currentTarget.setPointerCapture(e.pointerId)
    const el = wordAt(target)
    const startOffset = readOffset()
    moveTrack(startOffset)
    setWaiting(0)
    gesture.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      mode: 'wait',
      startOffset,
      // کلمهٔ نزدیک لبهٔ بالا جای زیادی برای بالا رفتن ندارد.
      fullAt: Math.min(FULL_AT, size.h * 0.28, e.clientY * 0.7),
      words: el ? phraseAt(el) : [],
      faraz: farazAt(target),
      note: el ? noteAt(el) : undefined,
      blank: !el,
      outside: !target.closest('.faraz, button'),
      trail: [{ x: e.clientX, t: e.timeStamp }],
    }
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    const dx = e.clientX - g.x
    const dy = e.clientY - g.y

    if (g.mode === 'wait') {
      if (Math.hypot(dx, dy) < SLOP) return
      e.currentTarget.setPointerCapture(e.pointerId)
      // توضیحِ باز با هر لمسی بسته می‌شود، مگر این‌که کاربر بخواهد با بالا کشیدن بزرگش کند.
      const up = -dy > Math.abs(dx)
      const open = held.current
      // اگر نکتهٔ صرفی باز است، بالا کشیدنِ عبارت نقطه‌دار مثل همیشه توضیحش را می‌آورد.
      const grows = note.grammar ? !g.note : !g.note || open.includes(g.words[0])
      if (up && note.on && (open.length || note.part >= 0) && grows) {
        g.mode = 'grow'
        moveTrack(0, 200)
        return
      }
      closeShown()
      if (Math.abs(dx) > Math.abs(dy)) g.mode = 'swipe'
      else if (dy > 0 && g.words.length) {
        g.mode = 'pull'
        moveTrack(0, 200)
        holdWords(g.words)
      } else if (dy > 0 && !onTitle) {
        // انگشت روی هیچ کلمه‌ای نیست: همهٔ کلمه‌های صفحه، یا فرازی که شماره‌اش زیر انگشت است، با هم پایین می‌آیند.
        g.mode = 'whole'
        moveTrack(0, 200)
        const { faraz } = g
        g.words = [...track.current!.querySelectorAll<HTMLElement>('.panel:not([inert]) [data-word]')].filter(
          (w) => !faraz || farazAt(w) === faraz,
        )
        holdWords(g.words)
      } else if (dy < 0 && g.note) {
        g.mode = 'lift'
        moveTrack(0, 200)
        g.words = wordsBetween(g.words[0], g.note.from, g.note.to)
        holdWords(g.words)
      } else if (dy < 0 && g.blank && part) {
        // بالا کشیدنِ شمارهٔ فراز یا جای خالی: این فراز کجای متن است. فراز کم‌رنگ نمی‌شود.
        g.mode = 'lift'
        moveTrack(0, 200)
      } else {
        g.mode = 'none'
        moveTrack(0, 200)
      }
    }

    if (g.mode === 'swipe') {
      g.trail.push({ x: e.clientX, t: e.timeStamp })
      while (g.trail.length > 2 && e.timeStamp - g.trail[0].t > 90) g.trail.shift()
      const toward = dx * NEXT_SIDE < 0 ? 1 : -1
      moveTrack(g.startOffset + (near(page, toward) ? dx : dx * 0.25))
    } else if (g.mode === 'pull' || g.mode === 'whole' || g.mode === 'lift') {
      // کلمه با کمی مقاومت دنبال انگشت می‌آید و از خط خودش زیاد دور نمی‌شود.
      const way = g.mode === 'lift' ? -1 : 1
      const pull = Math.max(0, dy * way)
      const max = metrics.lineHeight * 0.32
      const y = way * max * (1 - Math.exp(-pull / (max * 1.6)))
      for (const el of g.words) el.style.transform = `translate3d(0, ${y}px, 0)`
      if (g.mode === 'lift') {
        if (pull >= SHOW_AT) {
          if (!note.on) g.note ? openNote(g.note, g.faraz!) : openPart()
          if (pull >= g.fullAt) setFull(true)
          else if (pull < g.fullAt - 40) setFull(false)
        } else if (pull < HIDE_AT && note.on) setNote((n) => ({ ...n, on: false }))
      } else if (pull >= SHOW_AT) {
        const whole = g.mode === 'whole'
        if (!gloss.on) {
          if (whole) setGloss(wholeMeaning(g.faraz))
          else {
            showWord(g.words[0])
            openGrammar(g.words[0])
          }
        }
        learnHint(whole ? 'whole' : 'pull')
      } else if (pull < HIDE_AT && gloss.on) {
        setGloss((s) => ({ ...s, on: false }))
        setNote((n) => ({ ...n, on: false }))
      }
    } else if (g.mode === 'grow') setFull(-dy >= DROP_AT)
  }

  const onPointerEnd = (e: PointerEvent<HTMLDivElement>) => {
    const g = gesture.current
    if (!g || g.id !== e.pointerId) return
    gesture.current = null
    /** لمس ساده روی یک کلمه، بی کشیدن */
    const tap = g.mode === 'wait' && e.type === 'pointerup' && g.words.length > 0
    /** معنی همهٔ فراز آمده و انگشت برداشته شده است */
    const stays = g.mode === 'whole' && gloss.on

    if (g.mode === 'pull' || g.mode === 'whole') {
      releaseWords(g.words)
      const hint = g.mode
      if (gloss.on && hints[hint]) setHints((h) => ({ ...h, [hint]: false }))
      // معنی همهٔ فراز چند خط است و با انگشتِ نگه‌داشته خوانده نمی‌شود؛ تا لمس بعدی می‌ماند.
      if (!stays) {
        setGloss((s) => ({ ...s, on: false }))
        setNote((n) => ({ ...n, on: false }))
      }
      return
    }
    if (g.mode === 'lift') {
      if (!note.on) return releaseWords(g.words)
      // دست جلوی پایین صفحه را می‌گیرد؛ پس توضیح می‌ماند تا انگشت دوباره به صفحه بخورد.
      rest(g.words)
      if (!g.note && hints.part) setHints((h) => ({ ...h, part: false }))
      if (g.note && hints.lift) {
        learnHint('lift')
        setHints((h) => ({ ...h, lift: false }))
      }
      return
    }
    if (g.mode === 'swipe' && e.type === 'pointerup') {
      const dx = e.clientX - g.x
      const first = g.trail[0]
      const v = (e.clientX - first.x) / Math.max(1, e.timeStamp - first.t)
      const flick = Math.abs(v) > 0.3 && Math.sign(v) === Math.sign(dx)
      const far = Math.abs(dx) > size.w * 0.3 && Math.abs(v) < 0.3
      settle(flick || far ? (dx * NEXT_SIDE < 0 ? 1 : -1) : 0, Math.abs(v))
      return
    }
    if (g.mode === 'grow') return
    if (g.mode === 'wait') {
      // لمس دوبارهٔ همان عبارت، یا لمس هر جای دیگر، معنی را می‌بندد.
      const again = gloss.on && held.current[0] === g.words[0]
      const clear = !gloss.on && !note.on
      closeShown()
      if (clear && g.outside && e.type === 'pointerup') {
        // لمس سمتی که صفحهٔ بعد آن‌جاست به بعدی می‌رود و سمت دیگر به قبلی. اگر چیزی باز بود، لمس اول فقط آن را می‌بندد.
        const side = g.x < size.w * SIDE ? -1 : g.x > size.w * (1 - SIDE) ? 1 : 0
        if (side) {
          learnHint('sides')
          if (hints.sides) setHints((h) => ({ ...h, sides: false }))
          return settle(side * NEXT_SIDE)
        }
      }
      if (tap && !again) {
        // لمس کلمه: معنی‌اش، و اگر داشت ریشه و نکته‌اش، می‌آید و تا لمس بعدی می‌ماند.
        showWord(g.words[0])
        holdWords(g.words)
        rest(g.words)
        openGrammar(g.words[0])
        learnHint('pull')
        if (hints.pull) setHints((h) => ({ ...h, pull: false }))
      }
    }
    settle(0)
  }

  const settleRef = useRef(settle)
  settleRef.current = settle
  // متنی که منتظرش بودیم رسید.
  useEffect(() => {
    if (!waiting || !near(page, waiting)) return
    // settle از flushSync استفاده می‌کند که وسط effect کار نمی‌کند.
    const timer = setTimeout(() => settleRef.current(waiting))
    return () => clearTimeout(timer)
  }, [books, waiting])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (gesture.current) return
      if (note.on && (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'Escape')) {
        e.preventDefault()
        setFull(e.key === 'ArrowUp')
      } else if (note.full) return
      else if (e.key === 'ArrowRight') settleRef.current(NEXT_SIDE)
      else if (e.key === 'ArrowLeft') settleRef.current(-NEXT_SIDE)
      else if (e.key === 'Enter' && document.activeElement?.matches('.stage [data-word]'))
        openGrammar(document.activeElement as HTMLElement)
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [note.on, note.full, farazes])

  // با صفحه‌کلید: رفتن روی هر کلمه با Tab ترجمه‌اش و اگر داشت توضیحش را نشان می‌دهد.
  const onFocus = (e: FocusEvent<HTMLDivElement>) => {
    const el = e.target as HTMLElement
    if (el.dataset.word === undefined || !el.matches(':focus-visible')) return
    showWord(el)
    const found = noteAt(el)
    if (found) openNote(found, farazAt(el)!)
    else openGrammar(el)
  }
  const onBlur = () => {
    if (gesture.current || note.full) return
    setGloss((g) => (g.on ? { ...g, on: false } : g))
    closeNote()
  }

  const textTop = (size.h - page.lines.length * metrics.lineHeight) / 2
  // حرکت‌ها یکی‌یکی گفته می‌شوند: معنی کلمه، نقطهٔ زیر عبارت (اگر روی صفحه هست)، معنی همهٔ فراز، جای فراز در متن.
  const hasNote = farazes
    .slice(page.faraz - 1, page.to)
    .some((a) => a.notes?.some((n) => page.parts === 1 || (n.to >= page.first && n.from <= page.last)))
  const liftHint = hints.lift && !hints.pull && hasNote
  const wholeHint = hints.whole && !hints.pull && !liftHint
  const partHint = hints.part && !hints.pull && !liftHint && !hints.whole && !!part
  // در هر فرازی می‌آیند، نه فقط فراز اول: خیلی‌ها با «ادامهٔ خواندن» یا جستجو وسط متن باز می‌کنند.
  const showHints = !onTitle && !atOrigin && !gloss.on && !note.on && (hints.pull || liftHint || wholeHint || partHint || hints.sides)
  /** بخشی که الان زیر فراز یا در تمام‌صفحه نشان داده می‌شود */
  const shown = parts?.[note.part]

  // توضیح بلند در گوشی کوچک: قلم تا جایی ریز می‌شود که متن در جایش جا شود.
  const glossBox = useRef<HTMLParagraphElement>(null)
  const [longMeaning, setLongMeaning] = useState(false)
  const noteBox = useRef<HTMLDivElement>(null)
  const fullBox = useRef<HTMLDivElement>(null)
  const hintsBox = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    // اول زیر دکمه‌های بالا؛ اگر با قلم خوانا جا نشد، از کنار دکمه‌ها تا لبهٔ صفحه و با قلم کمی ریزتر،
    // تا معنی بلند در گوشی کوچک روی خط اول فراز نیفتد.
    const el = glossBox.current!
    const box = el.parentElement!
    box.classList.remove('tight')
    // کسی که قلم را بزرگ کرده، متن ریزشده نمی‌خواهد؛ متن بلند زودتر به نمای قابل پیمایش می‌رود.
    const scale = textScale()
    let room = fitFont(el, textTop, 16)
    if (el.offsetHeight > room) {
      box.classList.add('tight')
      room = fitFont(el, textTop, gloss.whole ? 16 * scale : 14)
    }
    setLongMeaning(gloss.whole && el.offsetHeight > room)
  }, [gloss.text, gloss.whole, size, textTop])
  // زیر فراز پنج‌خطی جا کم است.
  useLayoutEffect(() => {
    fitFont(hintsBox.current!, textTop, 13)
  }, [hints, liftHint, partHint, size, textTop])
  useLayoutEffect(() => {
    // متنی که با قلم خوانا جا نشود پایینش محو می‌شود؛ با بیشتر بالا کشیدن همه‌اش دیده می‌شود.
    const el = noteBox.current!
    el.classList.remove('cut')
    el.style.maxHeight = ''
    const scale = textScale()
    const room = fitFont(el, textTop, 16 * scale)
    if (el.offsetHeight > room) {
      el.classList.add('cut')
      el.style.maxHeight = `${room}px`
    }
    const full = fullBox.current!
    full.classList.remove('brief')
    const fullRoom = fitFont(full, size.h, 15 * scale)
    if (full.offsetHeight > fullRoom) {
      // سه بخش با قلم خوانا جا نشدند: از بخش قبل و بعد فقط عنوان می‌ماند.
      full.classList.add('brief')
      fitFont(full, size.h, 15 * scale)
    }
    full.parentElement!.scrollTop = 0
  }, [note.item, note.grammar, note.part, note.full, size, textTop])

  return (
    <>
      <div
        className="stage"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerEnd}
        onPointerCancel={onPointerEnd}
        onContextMenu={(e) => e.preventDefault()}
        onFocus={onFocus}
        onBlur={onBlur}
      >
        <div className="track" ref={track}>
          {[-2, -1, 0, 1, 2].map((d) => {
            const p = near(page, d)
            if (!p) return null
            return (
              <div
                key={`${p.piece}-${p.faraz}-${p.part}`}
                className="panel"
                inert={d !== 0}
                style={{ transform: `translate3d(${d * NEXT_SIDE * size.w}px, 0, 0)` }}
              >
                {p.faraz ? (
                  <FarazText page={p} farazes={books[p.piece].farazes} metrics={metrics} marked={markedIn.get(p.piece)} />
                ) : (
                  <div className="piece-title">
                    <p>{pieces[p.piece - 1].name}</p>
                    <h1>{pieces[p.piece - 1].title}</h1>
                    <PieceFacts piece={p.piece} about={books[p.piece]?.about} />
                    {pieces[p.piece - 1].hasAbout && (
                      <button type="button" className="piece-more" onClick={() => onAbout(p.piece)}>
                        اطلاعات بیشتر
                        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
                          <path d="m10 3-5 5 5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                        </svg>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      <div className="above" style={{ height: textTop }}>
        <p
          ref={glossBox}
          className={`gloss${gloss.on && !longMeaning ? ' on' : ''}${gloss.whole ? ' whole' : ''}`}
          aria-live="polite"
        >
          {gloss.text.split(/(\[[^\]]*\]+|\([^)]*\))/).map((part, i, all) =>
            // داخل پرانتز و قلاب، توضیحِ افزوده است نه معنی خود کلمه.
            i % 2 ? (
              <span className={all[i + 1]?.trim() || !all[0].trim() ? 'note mid' : 'note'} key={i}>
                {part}
              </span>
            ) : (
              part
            ),
          )}
        </p>
      </div>

      <div className="below" style={{ height: textTop }}>
        <div ref={noteBox} className="explain" data-on={note.on} aria-live="polite">
          <div className="explain-text">
            {shown ? <PartText part={shown} /> : note.grammar ? <GrammarText items={note.grammar} /> : <NoteText text={note.item?.text ?? ''} />}
          </div>
          {note.item && !note.item.text && <ChartPlace marks={charts} />}
          {charts && (
            <div className="note-links">
              <ChartLinks marks={charts} from={atOrigin ? origin : undefined} onOpen={setChart} />
            </div>
          )}
        </div>
        <div ref={hintsBox} className={showHints ? 'hints on' : 'hints'} aria-hidden={!showHints}>
          {hints.pull && <p>کلمه را لمس کن؛ معنی‌اش بالای فراز می‌آید.</p>}
          {liftHint && <p>عبارت نقطه‌دار را بالا بکش تا توضیحش بیاید.</p>}
          {wholeHint && <p>جای خالی را پایین بکش تا معنی روان را ببینی.</p>}
          {partHint && <p>جای خالی را بالا بکش تا پیوند فرازها را ببینی.</p>}
          {hints.sides && (
            <p>
              لمس سمت {NEXT_SIDE === 1 ? 'راست' : 'چپ'}: صفحهٔ بعد
              <br />
              لمس سمت {NEXT_SIDE === 1 ? 'چپ' : 'راست'}: صفحهٔ قبل
            </p>
          )}
        </div>
      </div>
      {atOrigin && !note.on && (
        <div className="chart-back">
          <ChartLinks marks={[origin]} from={origin} onOpen={setChart} />
        </div>
      )}
      {waiting !== 0 && (
        <p className="waiting" role="status">
          {failed.includes(toward(waiting))
            ? 'متن بار نشد. اینترنت را بررسی کن و دوباره ورق بزن.'
            : 'متن دارد بار می‌شود…'}
        </p>
      )}

      {/* در صفحهٔ عنوان، نام متن وسط صفحه است. */}
      {!onTitle && (
        <div className={gloss.on ? 'where off' : 'where'}>
          <GoTo
            count={farazes.length}
            hidden={gloss.on}
            from={page.faraz}
            to={page.to}
            marked={markedIn.get(piece)}
            onMark={(faraz) => setMarks(toggleMark({ piece, faraz }))}
            onGo={goTo}
          >
            <span>{pieces[piece - 1].name}</span>
            {farazes.length > 1 && (
              <span className="where-n">فراز {page.to > page.faraz ? `${fa(page.faraz)} تا ${fa(page.to)}` : fa(page.faraz)}</span>
            )}
            <svg viewBox="0 0 12 12" aria-hidden="true">
              <path d="m3 4.5 3 3 3-3" />
            </svg>
            <span className="where-part">{part?.title ?? pieces[piece - 1].title}</span>
          </GoTo>
        </div>
      )}

      {gloss.on && longMeaning && (
        <LongMeaning title={`${pieces[piece - 1].name}، ${rangeLabel(gloss)}`} text={gloss.text} onClose={closeShown} />
      )}
      {chart && (
        <ChartDialog
          mark={chart}
          at={[codeOf(piece), note.item && held.current[0] ? Number(held.current[0].dataset.faraz) : startFaraz]}
          onOpen={onJump}
          onClose={() => setChart(undefined)}
        />
      )}
      <FullNote open={note.full} onClose={() => setFull(false)}>
        <div ref={fullBox} className="full-text">
          {shown ? (
            // سیاق: بخش قبل، همین بخش و بخش بعد
            <div className="around">
              {[-1, 0, 1].map((d) => {
                const p = parts![note.part + d]
                return (
                  p && (
                    <div key={p.from} className={d ? undefined : 'here'}>
                      <PartText part={p} />
                    </div>
                  )
                )
              })}
            </div>
          ) : note.grammar ? (
            <GrammarText items={note.grammar} />
          ) : (
            <>
              <p className="full-phrase" lang="ar">{note.phrase}</p>
              {note.item?.text && <NoteText text={note.item.text} source={note.item.source} />}
              {note.item && !note.item.text && <ChartPlace marks={charts} />}
              {charts && (
                <div className="note-links">
                  <ChartLinks marks={charts} from={atOrigin ? origin : undefined} onOpen={setChart} />
                </div>
              )}
            </>
          )}
        </div>
      </FullNote>
    </>
  )
}

function LongMeaning({ title, text, onClose }: { title: string; text: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    // خود متن فوکوس می‌گیرد، نه دکمه: دور دکمه خط نمی‌افتد و با صفحه‌کلید هم می‌شود پایین رفت.
    el.focus()
    return () => el.close()
  }, [])
  return (
    <dialog className="long-meaning" ref={dialog} tabIndex={-1} onCancel={onClose} aria-label={title}
      onKeyDown={(e) => e.stopPropagation()}>
      <button type="button" onClick={onClose}>بازگشت به فراز</button>
      <article onClick={onClose}>
        <h2>{title}</h2>
        <p>{text}</p>
      </article>
    </dialog>
  )
}

/** قلم el را تا min ریز می‌کند تا در room (منهای حاشیهٔ جعبه‌اش) جا شود؛ جای خالص را برمی‌گرداند. */
function fitFont(el: HTMLElement, room: number, min: number) {
  const { paddingTop, paddingBottom } = getComputedStyle(el.parentElement!)
  room -= parseFloat(paddingTop) + parseFloat(paddingBottom)
  el.style.fontSize = ''
  for (let size = parseFloat(getComputedStyle(el).fontSize); el.offsetHeight > room && size > min; size--)
    el.style.fontSize = `${size - 1}px`
  return room
}

/** عبارتی که توضیحی ندارد: فقط می‌گوید در نمودار کجاست، مثل «صبر: مصیبت» */
function ChartPlace({ marks = [] }: { marks?: ChartMark[] }) {
  return marks.map((m) => (
    <p key={m.id} className="chart-place">
      {m.title}: <b>{m.branch}</b>
    </p>
  ))
}

/** یک بخش متن: عنوان، فرازهایش، و این‌که چه می‌گوید و به قبلش چه ربطی دارد. */
function PartText({ part }: { part: Part }) {
  return (
    <>
      <p>
        <b className="part-title">{part.title}</b> <span className="part-range">{rangeLabel(part)}</span>
      </p>
      <p>{part.text}</p>
    </>
  )
}

/** ریشه، ساختار یا نکتهٔ نحوی کلمه‌ها */
function GrammarText({ items }: { items: Grammar[] }) {
  return items.map(({ phrase, root, text }) => (
    <Fragment key={phrase}>
      <p className="grammar-head">
        <b lang="ar">{phrase}</b>
        {root && <span> ریشه: {root}</span>}
      </p>
      <p>{text}</p>
    </Fragment>
  ))
}

/** توضیح در کل صفحه؛ با پایین کشیدن یا لمس اطراف متن کنار می‌رود و فراز برمی‌گردد. */
function FullNote(props: { open: boolean; onClose: () => void; children: ReactNode }) {
  const { open, onClose, children } = props
  const box = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; x: number; y: number; top: number; blank: boolean; moved: boolean } | null>(null)
  const [hint, setHint] = useState(() => !learned('nahj-learned-drop'))

  const follow = (y: number | null) => {
    const el = box.current!
    el.style.transition = y === null ? '' : 'none'
    el.style.transform = y === null ? '' : `translate3d(0, ${y}px, 0)`
  }
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (drag.current || !e.isPrimary || e.button !== 0) return
    const target = e.target as Element
    if (!target.closest('button')) e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      top: content.current!.scrollTop,
      // متن بلند همهٔ صفحه را پر می‌کند؛ لبهٔ چپ و راست همیشه «اطراف» حساب می‌شود.
      blank: !target.closest('p, button') || (!target.closest('button') && Math.min(e.clientX, innerWidth - e.clientX) < EDGE),
      moved: false,
    }
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    const dy = e.clientY - d.y
    if (Math.hypot(e.clientX - d.x, dy) > SLOP) d.moved = true
    if (Math.abs(dy) > SLOP) e.currentTarget.setPointerCapture(e.pointerId)
    content.current!.scrollTop = Math.max(0, d.top - dy)
    if (d.top === 0) follow(Math.max(0, dy))
  }
  const onEnd = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (d?.id !== e.pointerId) return
    drag.current = null
    follow(null)
    if (e.type !== 'pointerup') return
    const around = d.blank && !d.moved
    const dropped = d.top === 0 && e.clientY - d.y >= DROP_AT
    if (!around && !dropped) return
    learn('nahj-learned-drop')
    setHint(false)
    onClose()
  }

  return (
    <div
      ref={box}
      className={open ? 'full on' : 'full'}
      aria-hidden={!open}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onEnd}
      onPointerCancel={onEnd}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="full-content" ref={content}>{children}</div>
      {hint && <p className="full-hint">برای برگشتن به متن، پایین بکش یا اطراف توضیح را لمس کن.</p>}
    </div>
  )
}

const FarazText = memo(function FarazText(props: {
  page: Page
  farazes: Faraz[]
  metrics: Metrics
  /** فرازهای نشان‌شدهٔ این متن */
  marked?: number[]
}) {
  const { page, farazes, metrics, marked } = props
  const noteOf = ({ n, i }: Token) => farazes[n - 1].notes?.find((note) => i >= note.from && i <= note.to)
  // عبارتی که در دو خط افتاده یک نشانه دارد، در خطی که کلمه‌های بیشتری از آن هست.
  const markedLine = (n: Note) => {
    const count = page.lines.map((line) => line.filter((t) => noteOf(t) === n).length)
    return count.indexOf(Math.max(...count))
  }
  const word = ({ n, i }: Token) => {
    const [arabic, , joined] = farazes[n - 1].words[i]
    return (
      <span key={i} className={farazes[n - 1].narration ? 'word narration' : 'word'} data-faraz={n} data-word={i} tabIndex={joined ? undefined : 0} style={{ paddingInline: metrics.gap / 2 }}>
        {arabic}
      </span>
    )
  }
  /** کلمه‌ها یا عبارتِ توضیح‌داری که از کلمهٔ k این خط شروع می‌شود؛ ادامهٔ عبارت با کلمهٔ اولش آمده است. */
  const phrase = (line: Token[], k: number, row: number) => {
    const n = noteOf(line[k])
    if (!n) return word(line[k])
    if (k && noteOf(line[k - 1]) === n) return null
    return (
      <span className="noted">
        {line.filter((t) => noteOf(t) === n).map(word)}
        {markedLine(n) === row && (
          <span className="dots">
            {n.text && <i className="dot-explain" />}
            {n.charts && <i className="dot-chart" />}
          </span>
        )}
      </span>
    )
  }
  return (
    <div className="faraz" lang="ar" style={{ fontSize: metrics.fontSize, lineHeight: `${metrics.lineHeight}px` }}>
      {page.lines.map((line, row) => (
        <div className="line" key={row}>
          {page.part > 0 && row === 0 && (
            <span className="more" style={{ width: metrics.fontSize }} aria-label="ادامهٔ فراز">
              …
            </span>
          )}
          {line.map((t, k) => (
            <Fragment key={`${t.n}-${t.i}`}>
              {phrase(line, k, row)}
              {t.i === farazes[t.n - 1].words.length - 1 && (
                <span className={marked?.includes(t.n) ? 'end marked' : 'end'} data-faraz={t.n} style={{ paddingInline: metrics.gap / 2 }}>
                  {farazes[t.n - 1].end}
                </span>
              )}
            </Fragment>
          ))}
          {page.part < page.parts - 1 && row === page.lines.length - 1 && (
            <span className="more" style={{ width: metrics.fontSize }} aria-label="ادامه دارد">
              …
            </span>
          )}
        </div>
      ))}
    </div>
  )
})
