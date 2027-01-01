import { useEffect, useState } from 'react'
import { About } from './About'
import { ChangeLog } from './ChangeLog'
import type { OpenItem } from './ChartDialog'
import { Charts } from './Charts'
import { Guide } from './Guide'
import { Marks } from './Marks'
import { codeOf, pieceOf, pieces } from './nahj'
import { PieceList } from './PieceList'
import { Reader } from './Reader'

// نشانی‌ها: «#/» فهرست، «#/k27/3» فراز ۳ خطبهٔ ۲۷، «#/n31/0» صفحهٔ عنوان نامهٔ ۳۱، «#/h5» حکمت ۵،
// «#/k27/about» دربارهٔ خطبه، «#/help/move» بخشی از راهنما، «#/marks» فرازهای نشان‌شده، «#/charts» نمودارها، «#/changes» آخرین تغییرات
type Route = { guide: true; topic?: string } | { changes: true } | { marks: true } | { charts: true } | { piece: number; about: true; question: number } | { piece: number; faraz: number; jump: number }
function readRoute(): Route | null {
  const help = /^#\/help(?:\/(\w+))?$/.exec(location.hash)
  if (help) return { guide: true, topic: help[1] }
  if (location.hash === '#/changes') return { changes: true }
  if (location.hash === '#/marks') return { marks: true }
  if (location.hash === '#/charts') return { charts: true }
  const m = /^#\/([knh]\d+)(?:\/(\d+|about)(?:\/(\d+))?)?/.exec(location.hash)
  const piece = m && pieceOf(m[1])
  if (!piece) return null
  const { hasAbout, hasTitle } = pieces[piece - 1]
  if (m[2] === 'about' && hasAbout) return { piece, about: true, question: Number(m[3]) || 0 }
  return { piece, faraz: m[2] === '0' && hasTitle ? 0 : Number(m[2]) || 1, jump: Number(history.state?.jump) || 0 }
}

export function App() {
  const [route, setRoute] = useState(readRoute)

  useEffect(() => {
    const sync = () => setRoute(readRoute())
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])

  // inApp یعنی صفحهٔ قبلی هم در همین برنامه است و «برگشت» به همان‌جا می‌رود.
  const go = (path: string) => {
    history.pushState({ inApp: true }, '', `#/${path}`)
    setRoute(readRoute())
  }
  const read = (piece: number, faraz = 1) => go(`${codeOf(piece)}/${faraz}`)
  const about = (piece: number, question?: number) => go(`${codeOf(piece)}/about${question ? '/' + question : ''}`)
  /**
   * رفتن از نمودار به یکی از فرازهایش. فقط بار اول صفحه‌ای به تاریخچه اضافه می‌شود؛
   * پس خواننده هر چند فراز را هم ببیند، با یک «برگشت» به همان جایی می‌رسد که می‌خواند.
   */
  const jump: OpenItem = (code, faraz, word, chart) => {
    const state = { inApp: true, jump: (Number(history.state?.jump) || 0) + 1, word, chart }
    const path = `#/${code}/${faraz}`
    if (history.state?.chart) history.replaceState(state, '', path)
    else history.pushState(state, '', path)
    setRoute(readRoute())
  }
  const close = () => {
    if (history.state?.inApp) history.back()
    else {
      history.replaceState(null, '', '#/')
      setRoute(null)
    }
  }

  if (!route)
    return <PieceList onOpen={read} onAbout={about} onGuide={() => go('help')} onChanges={() => go('changes')} onMarks={() => go('marks')} onCharts={() => go('charts')} />
  if ('guide' in route) return <Guide topic={route.topic} onClose={close} />
  if ('changes' in route) return <ChangeLog onHelp={(topic) => go(`help/${topic}`)} onClose={close} />
  if ('marks' in route) return <Marks onOpen={read} onClose={close} />
  if ('charts' in route) return <Charts onOpen={jump} onClose={close} />
  if ('about' in route)
    return <About key={route.piece} piece={route.piece} question={route.question} onRead={(faraz) => read(route.piece, faraz)} onClose={close} />
  return <Reader key={`${route.piece}/${route.faraz}/${route.jump}`} piece={route.piece} startFaraz={route.faraz} onAbout={about} onJump={jump} onClose={close} />
}
