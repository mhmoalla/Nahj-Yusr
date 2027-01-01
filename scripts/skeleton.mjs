/** حروف اصلی کلمه؛ نوشتهٔ بی‌اعراب نویسنده با متن اعراب‌دار با همین مقایسه می‌شود. */
export const skeleton = (word) =>
  word
    .replace(/[\u064B-\u065F\u0670\u0610-\u061Aـ]/g, '')
    .replace(/[أإآٱا]/g, '')
    .replace(/[ىیئ]/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/[ةۀ]/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/[^\u0621-\u064A]|ء/g, '')
