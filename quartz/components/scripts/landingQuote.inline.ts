const ROTATE_MS = 14000
const FADE_MS = 280
const PHONE_CHARS = 120 // four lines on a phone

document.addEventListener("nav", () => {
  const el = document.querySelector<HTMLElement>(".landing-footer-quote")
  if (!el) return
  const all: { text: string; source: string }[] = JSON.parse(el.dataset.quotes ?? "[]")
  const phone = window.matchMedia("(max-width: 600px)").matches
  const quotes = phone ? all.filter((q) => q.text.length <= PHONE_CHARS) : all
  if (quotes.length < 2) return
  const text = el.querySelector(".landing-quote-text")!
  const source = el.querySelector(".landing-quote-source")!
  const button = el.querySelector<HTMLElement>(".landing-quote-button")!
  let current = 0
  let timer = 0
  let fade = 0

  const show = () => {
    let next = Math.floor(Math.random() * (quotes.length - 1))
    if (next >= current) next++
    current = next
    const q = quotes[current]
    // Quotes that carry their own marks (dialogue) are shown as written.
    text.textContent = /["“]/.test(q.text) ? q.text : `“${q.text}”`
    source.textContent = q.source
    // A quote of many lines makes the box taller. It never shrinks back, so the page cannot jump.
    button.style.minHeight = `${button.offsetHeight}px`
    el.classList.remove("is-changing")
  }
  const change = () => {
    el.classList.add("is-changing")
    window.clearTimeout(fade)
    fade = window.setTimeout(show, FADE_MS)
  }
  const restart = () => {
    window.clearInterval(timer)
    // Text that changes by itself is motion: people who opt out change it with a click.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    timer = window.setInterval(() => {
      if (!document.hidden && !el.matches(":hover, :has(:focus-visible)")) change()
    }, ROTATE_MS)
  }
  const onClick = () => {
    change()
    restart()
  }

  show()
  restart()
  button.addEventListener("click", onClick)
  window.addCleanup(() => {
    window.clearInterval(timer)
    window.clearTimeout(fade)
    button.removeEventListener("click", onClick)
  })
})
