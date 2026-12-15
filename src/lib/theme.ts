export const themes = ['light', 'dark', 'system'] as const
export type Theme = (typeof themes)[number]

// The theme is saved on the user and mirrored to a cookie, so the inline
// script can apply it before the first paint, including on the sign-in page.
const cookieName = 'envelove-theme'
const changeEvent = 'envelove-theme'

const cookie = (theme: Theme) =>
  `${cookieName}=${theme}; Path=/; Max-Age=31536000; SameSite=Lax`

// Runs before the page paints and stays installed: it applies the mirrored
// theme, or the system one for Automatic, and follows system changes live.
export const themeScript = `(function(){var m=window.matchMedia('(prefers-color-scheme: dark)');var a=function(){var t=(document.cookie.match(/(?:^|; )${cookieName}=(light|dark)(?:;|$)/)||[])[1];var d=t?t==='dark':m.matches;var r=document.documentElement;r.classList.toggle('dark',d);r.classList.toggle('light',!d);r.style.colorScheme=d?'dark':'light';var c=document.querySelector('meta[name=theme-color]');if(c)c.content=d?'#0a0a0a':'#ffffff'};a();m.addEventListener('change',a);window.addEventListener('${changeEvent}',a)})();`

// Mirrors the signed-in user's theme into this browser before it paints.
export const syncThemeScript = (theme: Theme) =>
  `document.cookie=${JSON.stringify(cookie(theme))};window.dispatchEvent(new Event('${changeEvent}'))`

export const userTheme = (value: string | null | undefined): Theme =>
  themes.find((theme) => theme === value) ?? 'system'

export function setTheme(theme: Theme) {
  if (document.cookie.includes(`${cookieName}=${theme}`)) return
  document.cookie = cookie(theme)
  window.dispatchEvent(new Event(changeEvent))
}
