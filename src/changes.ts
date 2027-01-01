import type { GuideTopic } from './Guide'

/** فقط تغییرهای مهم، با یک تیتر کوتاه؛ تازه‌ترین اول. */
export const changes: { date: string; items: { text: string; help?: GuideTopic }[] }[] = [
  { date: '2027-01-01', items: [{ text: 'آیکن تازهٔ برنامه' }, { text: 'نمودار سی مفهوم', help: 'note' }, { text: 'خط عثمان طاها و اندازهٔ کوچک‌تر نوشته', help: 'look' }, { text: 'شروع نهج‌البلاغه یُسر', help: 'meaning' }] },
]
