// Talks to the bot backend: SSE chat stream, resume request, email to Suryaansh, email registration.
import { CONTACT_EMAIL } from "./email"
import { getState, patchAction, patchMsg, set, setRegistered, uid, type EmailFields, type Msg, type ResumeFields } from "./store"

let apiUrl = ""
let abort: AbortController | null = null
export const configure = (url: string) => (apiUrl = url.replace(/\/$/, ""))

/** The page the visitor is on, as the Quartz slug the backend indexes by. */
export function currentPage() {
  const slug = decodeURIComponent(location.pathname).replace(/^\/|\/$/g, "") || "index"
  const title = document.querySelector("h1.article-title, article h1")?.textContent?.trim() || document.title
  return { slug, title }
}

export function stop() {
  abort?.abort()
}

export async function send(text: string) {
  const s = getState()
  text = text.trim()
  if (!text || s.busy) return
  const here = s.usePage ? currentPage() : null
  // The home page adds no context, and any page context makes the backend skip its answer cache.
  const page = here?.slug === "index" ? null : here
  const selection = s.selection
  const user: Msg = {
    id: uid(), role: "user", text, steps: [], sources: {}, citations: [], done: true,
    context: { page: page?.title, selection: selection || undefined },
  }
  const bot: Msg = { id: uid(), role: "bot", text: "", status: "Thinking", steps: [], sources: {}, citations: [], done: false }
  set({ messages: [...s.messages, user, bot], busy: true, selection: "" })

  abort = new AbortController()
  try {
    const res = await fetch(`${apiUrl}/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(s.registered && { authorization: `Bearer ${s.registered.token}` }),
      },
      body: JSON.stringify({ message: text, session_id: s.sessionId, page, selection }),
      signal: abort.signal,
    })
    if (res.status === 429) return rest(user, bot, Number(res.headers.get("retry-after")) || 60)
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let buf = ""
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += value
      let cut: number
      while ((cut = buf.indexOf("\n\n")) >= 0) {
        const line = buf.slice(0, cut).replace(/^data: /, "")
        buf = buf.slice(cut + 2)
        if (!line) continue
        const event = JSON.parse(line)
        if (event.type === "paused") return rest(user, bot, event.retry_in, event.register)
        onEvent(bot.id, event)
      }
    }
  } catch (err) {
    if ((err as Error).name === "AbortError") {
      patchMsg(bot.id, (m) => ({ text: m.text || "Stopped.", status: undefined, done: true }))
    } else {
      patchMsg(bot.id, {
        text: `I can't reach my server right now. You can still email Suryaansh at ${CONTACT_EMAIL}.`,
        error: true, status: undefined, done: true,
      })
    }
  } finally {
    patchMsg(bot.id, { done: true, status: undefined })
    set({ busy: false })
    abort = null
  }
}

/** Limits and spent budgets are not shown as errors: the question goes back to the composer. */
function rest(user: Msg, bot: Msg, seconds: number, register = false) {
  if (register && getState().registered) setRegistered(null) // the server took us for a guest: the token has expired
  set((s) => ({
    messages: s.messages.filter((m) => m.id !== user.id && m.id !== bot.id),
    restUntil: Date.now() + seconds * 1000,
    restRegister: register,
    registering: s.registering || register,
    draft: s.draft || user.text,
    selection: user.context?.selection ?? "",
  }))
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function onEvent(id: string, e: any) {
  switch (e.type) {
    case "status":
      return patchMsg(id, { status: e.label })
    case "trace":
      return patchMsg(id, (m) => ({ steps: [...m.steps, e.step] }))
    case "sources": // sent after a tool round: text streamed before it was preamble, not the answer
      return patchMsg(id, { sources: e.sources, text: "" })
    case "token":
      return patchMsg(id, (m) => ({ text: m.text + e.content, status: undefined }))
    case "action":
      return patchMsg(id, { action: { ...e.action, state: "open" } })
    case "done": // canonical text with [1]-style markers replaces the streamed one
      return patchMsg(id, { text: e.answer, citations: e.citations, behavior: e.behavior, status: undefined, done: true })
    case "error":
      return patchMsg(id, { text: e.content, error: true, status: undefined, done: true })
  }
}

export async function sendResume(msgId: string, fields: ResumeFields) {
  patchAction(msgId, { fields, state: "sending", note: undefined })
  try {
    const res = await fetch(`${apiUrl}/resume-request`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(fields),
    })
    const data = res.ok ? await res.json() : { ok: false, message: "Could not send. Please check the details." }
    patchAction(msgId, { state: data.ok ? "sent" : "open", note: data.message })
  } catch {
    patchAction(msgId, { state: "open", note: "Could not reach the server. Please try again." })
  }
}

/** Have the server send the visitor's email. Only for registered visitors. */
export async function sendEmail(msgId: string, fields: EmailFields) {
  const { messages, registered } = getState()
  if (!registered || messages.find((m) => m.id === msgId)?.action?.state !== "open") return // a second click
  const fail = (why: string) => patchAction(msgId, { state: "open", note: `${why} Your text is kept: you can still send it from your own email.` })
  patchAction(msgId, { state: "sending", note: undefined })
  try {
    const res = await fetch(`${apiUrl}/contact`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${registered.token}` },
      body: JSON.stringify(fields),
    })
    if (res.status === 401) {
      setRegistered(null)
      return fail("Your registration has expired.")
    }
    if (!res.ok) return fail("The email could not be sent.")
    const data = await res.json()
    if (data.ok) patchAction(msgId, { state: "sent", note: data.message })
    else fail(data.message)
  } catch {
    fail("The server did not answer, so the email may not have been sent.")
  }
}

/** Offer registration only if the server can do it. */
export async function checkRegistration() {
  try {
    set({ canRegister: (await (await fetch(`${apiUrl}/health`)).json()).register === true })
  } catch {
    set({ canRegister: false })
  }
}

async function register(path: string, body: object, invalid: string) {
  try {
    const res = await fetch(`${apiUrl}${path}`, {
      method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body),
    })
    return res.ok ? await res.json() : { ok: false, message: invalid }
  } catch {
    return { ok: false, message: "Could not reach the server. Please try again." }
  }
}

/** Both return the problem to show, or "" when it worked. */
export async function requestCode(email: string): Promise<string> {
  const data = await register("/register", { email }, "Could not send the code. Please check the address.")
  if (data.ok) set({ codeEmail: email })
  return data.ok ? "" : data.message
}

export async function confirmCode(email: string, code: string): Promise<string> {
  const data = await register("/register/verify", { email, code }, "Could not check the code. Please try again.")
  if (!data.ok) return data.message
  setRegistered({ email: data.email, token: data.token })
  set((s) => ({ codeEmail: "", restUntil: s.restRegister ? 0 : s.restUntil, restRegister: false }))
  return ""
}
