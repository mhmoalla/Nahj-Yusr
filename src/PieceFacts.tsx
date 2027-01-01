import { fa, pieces, type About } from './nahj'

/** مشخصات متن در یک نگاه؛ هر ردیف یک خط. تا about بار نشده، فقط تعداد فراز می‌آید. */
export function PieceFacts({ piece, about }: { piece: number; about?: About }) {
  return (
    <dl className="about-facts">
      {about?.topic && (
        <>
          <dt>موضوع</dt>
          <dd>{about.topic}</dd>
        </>
      )}
      {about?.when && (
        <>
          <dt>زمان</dt>
          <dd>{about.when}</dd>
        </>
      )}
      <dt>تعداد فراز</dt>
      <dd>{fa(pieces[piece - 1].farazes)}</dd>
    </dl>
  )
}
