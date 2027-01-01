// رنگ هر تم در styles.css تعریف شده؛ اینجا فقط نام و رنگ نمونهٔ دکمه است.
export const themes = [
  { id: 'night', name: 'مشکی', bg: '#101413', ink: '#cbd0c9' },
  { id: 'cream', name: 'کرم', bg: '#f3efe2', ink: '#25302d' },
  { id: 'navy', name: 'لاجوردی', bg: '#0e2033', ink: '#ece8da' },
] as const

export type ThemeId = (typeof themes)[number]['id']

export function currentTheme(): ThemeId {
  const id = document.documentElement.dataset.theme
  return themes.find((t) => t.id === id)?.id ?? 'night'
}

export function applyTheme(id: ThemeId) {
  document.documentElement.dataset.theme = id
  syncBrowserBar()
  try {
    localStorage.setItem('nahj-theme', id)
  } catch {
    // حالت خصوصی مرورگر: تم فقط تا بسته‌شدن صفحه می‌ماند
  }
}

export function syncBrowserBar() {
  const theme = themes.find((t) => t.id === currentTheme())!
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.bg)
}
