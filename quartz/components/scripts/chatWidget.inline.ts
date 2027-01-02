// Launcher glue for the chat widget. Everything is delegated from `document`,
// because Quartz's SPA router morphs the body on every navigation and would
// drop listeners bound to individual elements.

const STORE_KEY = "surya-chat-v1"
const MIN_SELECTION = 8
const MAX_SELECTION = 1500

let loading: Promise<void> | null = null
let isOpen = false
let available = false
let mounted = false

function apiUrl(host: HTMLElement): string {
  return ["localhost", "127.0.0.1"].includes(location.hostname)
    ? "http://localhost:7860" // local surya-bot server during development
    : (host.dataset.api ?? "")
}

// Out of budget, rate limited or down: the page then simply has no chat, instead of a broken one.
async function checkAvailable() {
  const host = document.getElementById("surya-chat")
  if (!host) return
  try {
    const res = await fetch(`${apiUrl(host).replace(/\/$/, "")}/health`, {
      signal: AbortSignal.timeout(8000),
    })
    // Servers from before this field existed are up if they reply at all.
    available = res.ok && (await res.json()).available !== false
  } catch {
    available = false
  }
  syncLauncher()
}

function loadWidget(): Promise<void> {
  if (mounted) return Promise.resolve()
  const host = document.getElementById("surya-chat")
  if (!host) return Promise.reject(new Error("chat host missing"))
  host.dataset.api = apiUrl(host)
  loading ??= new Promise<void>((resolve, reject) => {
    const s = document.createElement("script")
    s.type = "module"
    s.src = host.dataset.src!
    s.dataset.persist = "" // survive Quartz's <head> patching between pages
    s.onload = () => resolve()
    s.onerror = () => {
      loading = null
      reject(new Error("chat bundle failed to load"))
    }
    document.head.append(s)
  })
  return loading
}

function emit(name: string, detail?: unknown) {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

function syncLauncher() {
  const launcher = document.getElementById("surya-chat-launcher")
  launcher?.setAttribute("aria-expanded", String(isOpen))
  launcher?.classList.toggle("is-open", isOpen)
  if (launcher) launcher.hidden = !available && !isOpen
}

void checkAvailable()

// ── launcher ────────────────────────────────────────────────────────────
document.addEventListener("click", (e) => {
  const target = e.target as Element | null
  if (target?.closest?.("#surya-chat-launcher")) {
    void loadWidget().then(() => emit("surya-chat:toggle"))
  } else if (target?.closest?.("#surya-chat-ask")) {
    const text = (target.closest("#surya-chat-ask") as HTMLElement).dataset.text ?? ""
    hideAsk()
    window.getSelection()?.removeAllRanges()
    void loadWidget().then(() => emit("surya-chat:ask", text))
  }
})
// warm the bundle as soon as the visitor shows intent
document.addEventListener(
  "pointerover",
  (e) => {
    if ((e.target as Element | null)?.closest?.("#surya-chat-launcher"))
      void loadWidget().catch(() => {})
  },
  { passive: true },
)
window.addEventListener("surya-chat:state", (e) => {
  if (!mounted) {
    // Out of <body>: the router matches elements by position, so on some page changes it would
    // replace the running chat, or turn its element into another part of the new page.
    const host = document.getElementById("surya-chat")!
    host.removeAttribute("id") // every new page brings an empty #surya-chat of its own
    document.documentElement.append(host)
    mounted = true
  }
  isOpen = Boolean((e as CustomEvent).detail?.open)
  syncLauncher()
})
document.addEventListener("nav", syncLauncher) // the morph resets the launcher attributes

// A reload while the chat was open: bring it back without waiting for a click.
try {
  if (JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}").open) void loadWidget().catch(() => {})
} catch {
  /* storage unavailable: the launcher still works */
}

// ── "Ask about this" on text selection ──────────────────────────────────
function hideAsk() {
  document.getElementById("surya-chat-ask")?.remove()
}

function onSelection() {
  const sel = window.getSelection()
  const text = sel?.toString().trim() ?? ""
  const anchor =
    sel?.anchorNode instanceof Element ? sel.anchorNode : sel?.anchorNode?.parentElement
  if (
    !available ||
    !sel ||
    sel.isCollapsed ||
    text.length < MIN_SELECTION ||
    !anchor?.closest("article")
  ) {
    hideAsk()
    return
  }
  const rect = sel.getRangeAt(0).getBoundingClientRect()
  let btn = document.getElementById("surya-chat-ask")
  if (!btn) {
    btn = document.createElement("button")
    btn.id = "surya-chat-ask"
    btn.className = "surya-chat-ask"
    btn.setAttribute("type", "button")
    btn.textContent = "Ask about this"
    document.body.append(btn)
  }
  btn.dataset.text = text.slice(0, MAX_SELECTION)
  btn.style.top = `${window.scrollY + rect.bottom + 8}px`
  btn.style.left = `${Math.max(8, Math.min(window.scrollX + rect.left, window.scrollX + window.innerWidth - 220))}px`
}

document.addEventListener("mouseup", (e) => {
  if ((e.target as Element | null)?.closest?.("#surya-chat-ask")) return
  setTimeout(onSelection, 0) // let the browser finish updating the selection
})
document.addEventListener("keyup", (e) => {
  if (e.shiftKey || e.key === "Shift") onSelection()
})
document.addEventListener("nav", hideAsk)
