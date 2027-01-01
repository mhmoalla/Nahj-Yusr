import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChartDiagram } from './ChartDiagram'
import { fa, loadChart, type Chart, type ChartMark } from './nahj'

/** رفتن به فرازی از نمودار؛ word اولین کلمهٔ عبارتی است که در نمودار آمده */
export type OpenItem = (code: string, faraz: number, word: number, mark: ChartMark) => void

/** «نمودار صبر ‹»، یا اگر خواننده از همان نمودار آمده، «بازگشت به نمودار صبر» */
export function ChartLinks(props: { marks: ChartMark[]; from?: ChartMark; onOpen: (mark: ChartMark) => void }) {
  const { marks, from, onOpen } = props
  return marks.map((mark) => (
    <button
      key={mark.id}
      type="button"
      className="chart-link"
      tabIndex={-1}
      // اگر فوکوس از کلمه برود، توضیح بسته می‌شود و لمس به دکمه نمی‌رسد.
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onOpen(mark)}
    >
      {from?.id === mark.id ? 'بازگشت به نمودار' : 'نمودار'} {mark.title}
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d="m10 3-5 5 5 5" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </button>
  ))
}

/** صفحهٔ نمودار یک موضوع. با بخشِ همین فراز باز می‌شود. */
export function ChartDialog(props: {
  mark: ChartMark
  /** فرازی که خواننده از آن آمده است */
  at?: [code: string, n: number]
  onOpen: OpenItem
  onClose: () => void
}) {
  const { mark, at, onOpen, onClose } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const [chart, setChart] = useState<Chart>()
  const [failed, setFailed] = useState(false)
  const [open, setOpen] = useState(mark.path)

  const load = useCallback(() => {
    setFailed(false)
    loadChart(mark.id).then(setChart, () => setFailed(true))
  }, [mark.id])
  useEffect(load, [load])
  useLayoutEffect(() => {
    const el = dialog.current!
    el.showModal()
    // خود نمودار فوکوس می‌گیرد، نه دکمه، تا دور دکمه خط نیفتد.
    el.focus()
    return () => el.close()
  }, [])

  const total = chart && new Set(chart.branches.flatMap((b) => b.items).map(([code, n]) => `${code}:${n}`)).size
  return (
    <dialog
      className="chart"
      ref={dialog}
      tabIndex={-1}
      aria-label={`نمودار ${mark.title}`}
      onCancel={onClose}
      // کلیدهای صفحهٔ فراز این‌جا نباید ورق بزنند.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <div>
        <header className="chart-head">
          <button type="button" className="back" aria-label={at ? 'بازگشت به فراز' : 'بازگشت'} onClick={onClose}>
            <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
              <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <h2>نمودار {mark.title}</h2>
          {total && <p>{fa(chart.branches.length)} بخش، {fa(total)} فراز</p>}
        </header>
        {failed && (
          <div className="about-failed" role="alert">
            <p>نمودار بار نشد. اینترنت را بررسی کن.</p>
            <button type="button" onClick={load}>دوباره</button>
          </div>
        )}
        {chart && (
          <ChartDiagram
            id={mark.id}
            chart={chart}
            open={open}
            here={mark.path}
            at={at}
            onToggle={(path) => setOpen(open === path ? '' : path)}
            onItem={([code, n, word, , label], path) => onOpen(code, n, word, { ...mark, path, branch: label })}
            onClose={onClose}
          />
        )}
      </div>
    </dialog>
  )
}
