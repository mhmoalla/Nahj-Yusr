import { useEffect, useState } from 'react'
import { ChartDialog, type OpenItem } from './ChartDialog'
import { loadCharts, type ChartMark } from './nahj'

/** فهرست نمودارهای موضوعی؛ هر کدام با لمس باز می‌شود. */
export function Charts({ onOpen, onClose }: { onOpen: OpenItem; onClose: () => void }) {
  const [list, setList] = useState<[id: string, title: string][]>([])
  const [failed, setFailed] = useState(false)
  const [chart, setChart] = useState<ChartMark>()
  useEffect(() => {
    scrollTo(0, 0)
    loadCharts().then((all) => setList(all.list), () => setFailed(true))
  }, [])
  return (
    <>
    <main className="guide">
      <header>
        <button type="button" aria-label="بازگشت به فهرست" onClick={onClose}>
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </button>
        <h1>نمودار مفهوم‌ها</h1>
      </header>
      {failed && <p role="alert">نمودارها بار نشد. اینترنت را بررسی کن.</p>}
      <nav className="charts" aria-label="نمودار مفهوم‌ها">
        {list.map(([id, title]) => (
          <button type="button" key={id} onClick={() => setChart({ id, title, path: '', branch: '' })}>
            {title}
          </button>
        ))}
      </nav>
    </main>
    {chart && <ChartDialog mark={chart} onOpen={onOpen} onClose={() => setChart(undefined)} />}
    </>
  )
}
