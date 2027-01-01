// بزرگی هر اندازه در styles.css است و مقدار ذخیره‌شده در index.html پیش از اولین نمایش خوانده می‌شود.
export const textSizes = [
  { id: 'small', name: 'کوچک' },
  { id: 'normal', name: 'متوسط' },
  { id: 'large', name: 'بزرگ' },
] as const

export type TextSizeId = (typeof textSizes)[number]['id']

export function currentTextSize(): TextSizeId {
  const id = document.documentElement.dataset.size
  return textSizes.find((s) => s.id === id)?.id ?? 'normal'
}

export function applyTextSize(id: TextSizeId) {
  document.documentElement.dataset.size = id
  try {
    localStorage.setItem('nahj-size', id)
  } catch {
    // حالت خصوصی مرورگر: اندازه فقط تا بسته‌شدن صفحه می‌ماند
  }
}

/** نسبت قلم صفحه به ۱۶ پیکسل؛ هم انتخاب داخل برنامه در آن است و هم قلمی که در مرورگر بزرگ شده */
export const textScale = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1
