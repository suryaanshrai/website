// Entry point of the bundle Quartz lazy-loads (quartz/static/chat/widget.js).
// Mounts the chat inside a shadow root on <div id="surya-chat">, so site styles
// and widget styles never touch each other. The launcher script then moves that div out of
// <body>, which Quartz's SPA router rewrites, so a running chat survives navigation.
import { createRoot } from "react-dom/client"

import App from "./App"
import css from "./index.css?inline"
import { PortalContainer } from "./lib/portal"
import { getState, set, subscribe } from "./store"
import { checkRegistration, configure } from "./stream"

export function mount(host: HTMLElement) {
  if (host.shadowRoot) return
  configure(host.dataset.api || "")
  void checkRegistration()

  // @property rules are ignored inside shadow roots; Tailwind v4 needs them
  // (shadows, rings, transforms), so register just those at document level.
  const props = css.match(/@property\s+[^{]+\{[^}]*\}/g)
  if (props && !document.getElementById("surya-chat-props")) {
    const el = Object.assign(document.createElement("style"), { id: "surya-chat-props", textContent: props.join("\n") })
    el.dataset.persist = "" // Quartz keeps data-persist head nodes across SPA navigations
    document.head.append(el)
  }

  const shadow = host.attachShadow({ mode: "open" })
  shadow.append(Object.assign(document.createElement("style"), { textContent: css }))
  const root = shadow.appendChild(document.createElement("div"))
  const popups = shadow.appendChild(document.createElement("div"))
  createRoot(root).render(
    <PortalContainer.Provider value={popups}>
      <App mascot={host.dataset.mascot || ""} />
    </PortalContainer.Provider>,
  )

  window.addEventListener("surya-chat:toggle", () => set((s) => ({ open: !s.open })))
  window.addEventListener("surya-chat:ask", (e) =>
    set({ open: true, selection: String((e as CustomEvent).detail || "").slice(0, 1500) }),
  )
  // The launcher lives in the page (light DOM); tell it when the panel opens or closes.
  const announce = () => window.dispatchEvent(new CustomEvent("surya-chat:state", { detail: { open: getState().open } }))
  subscribe(announce)
  announce()
}

const host = document.getElementById("surya-chat")
if (host) mount(host)
