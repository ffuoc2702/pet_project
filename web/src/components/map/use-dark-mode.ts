import { useSyncExternalStore } from 'react'

const systemDark = '(prefers-color-scheme: dark)'

function subscribe(notify: () => void) {
  const media = matchMedia(systemDark)
  const root = new MutationObserver(notify)
  media.addEventListener('change', notify)
  root.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['class', 'style', 'data-theme'],
  })
  return () => {
    media.removeEventListener('change', notify)
    root.disconnect()
  }
}

/** Đọc `color-scheme` thật của trang nên đúng cả khi giao diện theo hệ thống lẫn khi người dùng tự chọn. */
const isDark = () => getComputedStyle(document.documentElement).colorScheme.includes('dark')

export const useDarkMode = () => useSyncExternalStore(subscribe, isDark)
