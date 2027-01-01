import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Arch } from './Arch'
import { HomeMenu } from './HomeMenu'
import { install, InstallOffer } from './InstallOffer'
import { fa, kinds, loadArabicFont, loadPiece, pieces, type Kind, type PieceInfo } from './nahj'
import { Resume } from './Resume'
import { plain, searchPieces } from './search'
import { SearchResults } from './SearchResults'
import { ThemeMenu } from './ThemeMenu'
import { syncBrowserBar } from './themes'
import { UpdateNotice } from './UpdateNotice'

// بعد از برگشتن از یک متن یا به‌روز شدن خودکار (offline.ts)، فهرست همان‌جایی است که بود.
let lastScroll = Number(history.state?.scroll) || 0
let lastQuery = ''
let lastKind = (history.state?.kind as Kind | undefined) ?? 'k'

export function PieceList(props: {
  onOpen: (piece: number, faraz?: number) => void
  onAbout: (piece: number, question?: number) => void
  onGuide: () => void
  onChanges: () => void
  onMarks: () => void
  onCharts: () => void
}) {
  const { onOpen, onAbout } = props
  const [query, setQuery] = useState(lastQuery)
  const [kind, setKind] = useState(lastKind)
  const input = useRef<HTMLInputElement>(null)
  const mark = useRef<HTMLDivElement>(null)
  const [stuck, setStuck] = useState(false)
  const { found, error, direct } = searchPieces(query)
  const content = !error && !/\d/.test(plain(query)) && plain(query).length >= 2
  const shown = query ? found : pieces.filter((p) => p.kind === kind)

  const leave = () => {
    lastScroll = scrollY
    lastQuery = query
    lastKind = kind
  }
  const open = (piece: number, faraz?: number) => {
    leave()
    onOpen(piece, faraz)
  }

  useLayoutEffect(() => {
    scrollTo(0, lastScroll)
  }, [])
  useEffect(() => {
    syncBrowserBar()
    // قلم از همین‌جا بار می‌شود تا بازشدن متن بی‌مکث باشد.
    loadArabicFont().catch(() => {})
  }, [])
  useEffect(() => {
    const seen = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting && e.boundingClientRect.top < 0))
    seen.observe(mark.current!)
    return () => seen.disconnect()
  }, [])

  return (
    <main className="home">
      <Arch />
      <header className="home-head">
        <HomeMenu onGuide={() => { leave(); props.onGuide() }} onChanges={() => { leave(); props.onChanges() }}
          onMarks={() => { leave(); props.onMarks() }}
          onCharts={() => { leave(); props.onCharts() }}
          // راه نصب زیر جست‌وجو می‌آید و وسط جست‌وجو دیده نمی‌شود.
          onInstall={() => { setQuery(''); install() }} />
        <h1 lang="ar">نهج‌البلاغه يُسر</h1>
        <ThemeMenu />
      </header>
      <p className="home-purpose">فهم آسان سخنان امام علی (ع)</p>

      {/* جستجو با پایین‌رفتن فهرست بالای صفحه می‌ماند؛ این نشانه می‌گوید کی چسبیده است. */}
      <div ref={mark} className="search-mark" />
      <div className="search-bar" data-stuck={stuck || undefined}>
        <form
          className="search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault()
            input.current?.blur()
            if (direct && found[0]) open(found[0].id)
          }}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" />
            <path d="m16 16 4.5 4.5" />
          </svg>
          <input
            ref={input}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="شماره، نام یا عبارت"
            aria-label="جستجوی شماره، نام، موضوع یا عبارت"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query && (
            <button
              type="button"
              aria-label="پاک کردن جستجو"
              onClick={() => {
                setQuery('')
                input.current?.focus()
              }}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="m7 7 10 10M17 7 7 17" />
              </svg>
            </button>
          )}
        </form>
      </div>

      {!query && <UpdateNotice onOpen={() => { leave(); props.onChanges() }} />}
      {!query && <Resume onOpen={open} />}
      {!query && <InstallOffer />}

      {!query && (
        <div className="kinds" role="tablist" aria-label="بخش‌های نهج‌البلاغه">
          {kinds.map(({ id, plural }) => (
            <button key={id} type="button" role="tab" data-kind={id} aria-selected={kind === id} onClick={() => setKind(id)}>
              {plural} <small>{fa(pieces.filter((p) => p.kind === id).length)}</small>
            </button>
          ))}
        </div>
      )}
      <p className="no-piece" role="status">
        {error || (!content && shown.length === 0 && 'چیزی پیدا نشد.')}
      </p>
      <ol className="pieces">
        {shown.map((p) => (
          <Row key={p.id} piece={p} full={!!query} onOpen={() => open(p.id)} onAbout={() => { leave(); onAbout(p.id) }} />
        ))}
      </ol>
      {content && <SearchResults key={query} query={query} hasPiece={!!found.length} onOpen={open}
        onAbout={(s, q) => { leave(); onAbout(s, q) }} />}
      {/* معنی‌ها عین متن ترجمه نیست، پس «بر پایهٔ» نوشته می‌شود، نه نام مترجم به‌تنهایی. */}
      {!query && (
        <footer className="home-foot">
          <p>متن عربی: نسخهٔ صبحی صالح</p>
          <p>معنی‌ها: بر پایهٔ ترجمهٔ زیر نظر آیت‌الله مکارم شیرازی و ترجمهٔ حسین انصاریان</p>
          <p>توضیح‌ها: شرح «پیام امام امیرالمؤمنین (ع)»</p>
        </footer>
      )}
    </main>
  )
}

/** full یعنی در نتیجهٔ جست‌وجو هستیم و باید معلوم باشد خطبه است یا نامه یا حکمت. */
function Row({ piece, full, onOpen, onAbout }: { piece: PieceInfo; full: boolean; onOpen: () => void; onAbout: () => void }) {
  const { id, name, title, number, farazes, ready, hasAbout } = piece
  return (
    <li>
      <button type="button" onPointerDown={() => loadPiece(id).catch(() => {})} onClick={onOpen}>
        <span className="piece-n">{fa(number)}</span>
        <span className={ready ? 'piece-name' : 'piece-name unready'}>{title || name}</span>
        <span className="piece-count">{full && title ? name : ready ? `${fa(farazes)} فراز` : 'متن عربی'}</span>
      </button>
      {hasAbout && (
        <button type="button" className="piece-about" title={`دربارهٔ ${name}`} aria-label={`دربارهٔ ${name}`}
          onPointerDown={() => loadPiece(id).catch(() => {})} onClick={onAbout}>
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="12" cy="12" r="8.25" />
            <path d="M12 11.25v4.75" />
            <circle className="piece-about-dot" cx="12" cy="8" r="1" />
          </svg>
        </button>
      )}
    </li>
  )
}
