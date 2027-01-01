import { useCallback, useEffect, useLayoutEffect, useState } from 'react'
import { NoteText } from './NoteText'
import { loadPiece, pieces, rangeLabel, type About as AboutData, type Part } from './nahj'
import { PieceFacts } from './PieceFacts'
import { syncBrowserBar } from './themes'

/**
 * صفحهٔ «دربارهٔ متن»: چند خط کلیات، بخش‌های متن به ترتیب فراز، و چند پرسش که جوابشان با لمس باز می‌شود.
 * مقاله نیست؛ هر تکه‌اش کوتاه است و خواننده فقط همان را که می‌خواهد باز می‌کند.
 */
export function About(props: { piece: number; question: number; onRead: (faraz: number) => void; onClose: () => void }) {
  const { piece, onRead, onClose } = props
  const [about, setAbout] = useState<AboutData>()
  const [failed, setFailed] = useState(false)
  const { name, title } = pieces[piece - 1]

  const load = useCallback(() => {
    setFailed(false)
    loadPiece(piece).then((book) => setAbout(book.about), () => setFailed(true))
  }, [piece])
  useEffect(load, [load])
  useEffect(syncBrowserBar, [])
  // فهرست معمولاً وسط راه است؛ این صفحه از بالا شروع می‌شود.
  useLayoutEffect(() => {
    scrollTo(0, 0)
  }, [])
  useLayoutEffect(() => {
    if (about && props.question) document.getElementById('question-' + props.question)?.scrollIntoView({ block: 'center' })
  }, [about, props.question])

  // هر بخش دکمه است: متن را از اولین فراز همان بخش باز می‌کند.
  const parts = (list: Part[]) => (
    <ol className="about-parts">
      {list.map((part) => (
        <li key={part.from}>
          <button type="button" onClick={() => onRead(part.from)}>
            <b className="part-title">{part.title}</b>
            <span className="part-range">{rangeLabel(part)}</span>
            <span className="part-text">{part.text}</span>
          </button>
        </li>
      ))}
    </ol>
  )

  return (
    <main className="about">
      <button type="button" className="back" aria-label="برگشت" onClick={onClose}>
        <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
          <path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>

      <header className="about-head">
        <p>{name}</p>
        <h1>{title}</h1>
      </header>

      {failed && (
        <div className="about-failed" role="alert">
          <p>بار نشد. اینترنت را بررسی کن.</p>
          <button type="button" onClick={load}>
            دوباره
          </button>
        </div>
      )}

      {about && (
        <>
          <PieceFacts piece={piece} about={about} />

          {about.intro && (
            <div className="about-intro">
              <NoteText text={about.intro} />
            </div>
          )}

          {about.parts && (
            <section>
              <h2>سیر سخن</h2>
              {parts(about.parts)}
            </section>
          )}

          {about.qa.length > 0 && (
            <section>
              <h2>چند پرسش</h2>
              {about.qa.map(([question, answer], i) => (
                <details key={question} id={`question-${i + 1}`} open={props.question === i + 1} className="about-qa">
                  <summary>{question}</summary>
                  <div>
                    <NoteText text={answer} />
                  </div>
                </details>
              ))}
            </section>
          )}

          <button type="button" className="about-read" onClick={() => onRead(1)}>
            خواندن متن
          </button>
        </>
      )}
    </main>
  )
}
