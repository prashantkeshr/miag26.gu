// Prerendered pages arrive with real content in #root (data-static="page" or "app").
// The app renders into a hidden #app beside it and swaps in only once it can draw the same page,
// so a reader never sees a loader or a blank screen between the two.

const SAFETY_MS = 10_000

let released = true
let held = false

/** True while the prerendered page is still the one on screen */
export const showingStatic = () => !released

/** How the prerendered page is released: by the page itself, by the app shell, or not at all (no static page) */
export function staticMode(): 'page' | 'app' | null {
  const m = document.getElementById('root')?.dataset.static
  return m === 'page' || m === 'app' ? m : null
}

export function startApp(render: (el: HTMLElement) => void): void {
  const root = document.getElementById('root')!
  if (!staticMode()) {
    render(root)
    return
  }
  released = false
  const app = document.createElement('div')
  app.id = 'app'
  app.hidden = true
  root.after(app)
  render(app)
  // A page that never says it's ready still gets swapped in, but only if the app actually drew it
  // and nothing failed; otherwise the static page is the better thing to leave on screen.
  window.setTimeout(() => {
    const main = app.querySelector('main')
    // a loading skeleton is not a page: swapping it in would hide readable content
    if (!held && main?.childElementCount && !main.querySelector('.skeleton')) releaseStatic()
  }, SAFETY_MS)
}

/** Swap the app in for the prerendered page. Safe to call any number of times. */
export function releaseStatic(): void {
  if (released || held) return
  released = true
  const root = document.getElementById('root')
  const app = document.getElementById('app')
  const scrolled = window.scrollY > 0
  root?.replaceChildren()
  root?.remove()
  if (app) app.hidden = false
  if (!scrolled) window.scrollTo({ top: 0, behavior: 'instant' })
}

/** The app couldn't load what the static page shows (data blocked, title missing): keep the static page. */
export function holdStatic(): void {
  if (!released) held = true
}
