/** نام کتاب در ابتدای توضیح: «پیام امام: …» */
const BOOK = /^((?:پیام امام|ابن‌میثم):) /

/** «پیام امام ۲/۱۲۵–۱۲۶» ← «پیام امام، جلد ۲، صفحه‌های ۱۲۵ تا ۱۲۶» */
const address = (source: string) =>
  source.replace(
    /^(\D+?) ([۰-۹]+)\/(.+)$/,
    (_, book: string, volume: string, pages: string) =>
      `${book}، جلد ${volume}، ${/[–،]/.test(pages) ? 'صفحه‌های' : 'صفحهٔ'} ${pages.replace(/–/g, ' تا ')}`,
  )

/** منبع فقط در نمای کامل می‌آید. */
export function NoteText({ text, source }: { text: string; source?: string }) {
  const book = BOOK.exec(text)
  return (
    <p>
      {book && <b className="tafsir">{book[1]} </b>}
      {book ? text.slice(book[0].length) : text}
      {source && <small className="note-source">{address(source)}</small>}
    </p>
  )
}
