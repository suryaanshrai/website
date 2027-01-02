// Chat state lives outside React so an in-flight stream keeps running no matter
// what the page (or Quartz's SPA router) does to the DOM. Mirrored to
// sessionStorage so a full reload restores the conversation.

export type Source = { title: string; heading: string; kind: "page" | "resume" | "web"; url: string; snippet: string }
export type Citation = Source & { n: number; sid: string }
export type Step = { tool: string; [k: string]: unknown }
export type ResumeFields = { name: string; email: string; organization: string; reason: string; message: string }
export type EmailFields = { subject: string; body: string }
type Progress = { state?: "open" | "sending" | "sent" | "cancelled"; note?: string }
export type ResumeAction = Progress & { type: "resume_confirm"; fields: ResumeFields; role?: string } // role: opened from a role check
export type EmailAction = Progress & { type: "email_draft"; fields: EmailFields }
export type Action = ResumeAction | EmailAction
export type MatchRow = {
  text: string
  must: boolean
  verdict: "mismatch" | "meets" | "partly" | "not_shown" | "ask"
  note: string
  evidence: (Omit<Source, "snippet"> & { quote: string; label: string })[]
}
export type MatchResult = {
  title: string
  verdict: "strong" | "early" | "partial" | "weak" | "none" | "unclear"
  label: string
  headline: string
  reasons: string[]
  count: string
  relevant: string[]
  rows: MatchRow[]
  questions: string[]
  follow_ups: string[]
  notes: string[]
  disclaimer: string
}

export type Msg = {
  id: string
  role: "user" | "bot"
  text: string
  status?: string // live step label while the bot works
  steps: Step[]
  sources: Record<string, Source> // S1.. while streaming
  citations: Citation[] // final, numbered
  action?: Action
  match?: MatchResult // role check: shown as a card, `text` is its plain version
  roles?: string[] // role check: the post holds several, one has to be picked
  behavior?: string
  error?: boolean
  done: boolean
  context?: { page?: string; selection?: string }
}

export type Registration = { email: string; token: string }
export type Audience = "recruiter" | "engineer" | "other"
export type State = {
  open: boolean
  sessionId: string
  messages: Msg[]
  busy: boolean
  audience: Audience
  selection: string // quoted text waiting in the composer
  usePage: boolean // send the current page as context
  restUntil: number // the bot takes no questions before this time (ms); 0 = it is awake
  restRegister: boolean // registering an email ends the current rest
  draft: string // text in the composer
  canRegister: boolean // the server offers registration
  registered: Registration | null
  registering: boolean // the registration form is open
  matching: boolean // the role-check form is open
  post: string // job description in that form
  postNote: string // why the form is open, or why the check did not run
  postFocus: number // changes when the form should take the focus; 0 = it should not
  codeEmail: string // address a code was sent to; "" = the form still asks for one
}

const KEY = "surya-chat-v1"
const REGISTRATION_KEY = "surya-chat-registration" // localStorage: outlives the tab
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
// Whoever knows a session id can ask the bot what was said in it, so it must not be guessable.
const newSession = () => `web-${Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("")}`

function load(): State {
  const fresh: State = {
    open: false, sessionId: newSession(), messages: [], busy: false,
    audience: "recruiter", selection: "", usePage: true, restUntil: 0, draft: "",
    restRegister: false, canRegister: false, registered: null, registering: false, codeEmail: "",
    matching: false, post: "", postNote: "", postFocus: 0,
  }
  try {
    fresh.registered = JSON.parse(localStorage.getItem(REGISTRATION_KEY) || "null")
    const saved = JSON.parse(sessionStorage.getItem(KEY) || "null")
    if (saved?.sessionId) {
      // a reload kills any stream: close out half-finished messages
      const messages = (saved.messages as Msg[]).map((m) => {
        const action = m.action?.state === "sending"
          ? { ...m.action, state: "open" as const, note: "The page was reloaded while this was being sent, so it may already have gone." }
          : m.action
        return { ...m, action, done: true, status: undefined }
      })
      return { ...fresh, ...saved, messages, busy: false, postFocus: 0, registered: fresh.registered }
    }
  } catch {
    /* private mode or corrupt entry: start fresh */
  }
  return fresh
}

let state = load()
const listeners = new Set<() => void>()

export const getState = () => state
export function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
export function set(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) }
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ ...state, registered: undefined }))
  } catch {
    /* storage full or blocked: the chat still works for this page view */
  }
  listeners.forEach((fn) => fn())
}
export function patchMsg(id: string, patch: Partial<Msg> | ((m: Msg) => Partial<Msg>)) {
  set((s) => ({
    messages: s.messages.map((m) => (m.id === id ? { ...m, ...(typeof patch === "function" ? patch(m) : patch) } : m)),
  }))
}
export function patchAction(id: string, patch: object) {
  patchMsg(id, (m) => ({ action: { ...m.action!, ...patch } }))
}
/** Keep a registration on this device, or forget it with null. */
export function setRegistered(registered: Registration | null) {
  set({ registered })
  try {
    if (registered) localStorage.setItem(REGISTRATION_KEY, JSON.stringify(registered))
    else localStorage.removeItem(REGISTRATION_KEY)
  } catch {
    /* storage blocked: it lasts for this page view */
  }
}
export function resetChat() {
  set({ messages: [], sessionId: newSession(), busy: false, selection: "", usePage: true, matching: false, post: "", postNote: "" })
}
export { uid }
