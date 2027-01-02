import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react"
import { flushSync } from "react-dom"
import {
  ArrowUpIcon, ArrowUpRightIcon, CheckIcon, CopyIcon, FileTextIcon, GlobeIcon, ListChecksIcon, QuoteIcon, RotateCcwIcon, SquareIcon, XIcon,
} from "lucide-react"

import { cn } from "cn"

import { Bubble, BubbleContent } from "@/components/ui/bubble"
import { Button } from "@/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupTextarea } from "@/components/ui/input-group"
import { Message, MessageContent, MessageFooter } from "@/components/ui/message"
import {
  MessageScroller, MessageScrollerButton, MessageScrollerContent, MessageScrollerItem,
  MessageScrollerProvider, MessageScrollerViewport,
} from "@/components/ui/message-scroller"
import { Textarea } from "@/components/ui/textarea"
import {
  Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceLine, TraceTitle,
} from "@/components/ui/trace"

import { EmailCard } from "./EmailCard"
import { Markdown } from "./markdown"
import { MatchCard } from "./MatchCard"
import { MatchForm } from "./MatchForm"
import { Register } from "./Register"
import {
  getState, patchMsg, resetChat, set, setRegistered, subscribe,
  type Audience, type Msg, type ResumeAction, type ResumeFields, type Source, type Step,
} from "./store"
import { currentPage, send, sendMatch, sendResume, stop } from "./stream"

const SITE_HOST = "suryaansh.dev"
const SUGGESTIONS: Record<Audience, string[]> = {
  recruiter: ["Who is Suryaansh, in three lines?", "What has he built?", "What does he write about?", "I'd like his resume"],
  engineer: [
    "What's his take on AI in software development?", "Walk me through the Minesweeper AI",
    "Central or modular router registration?", "How does this chatbot work?",
  ],
  other: ["What will I find on this site?", "Which post should I read first?", "Does he write poetry?", "How do I get in touch with him?"],
}
const MESSAGE_CHARS = 1000
const AUDIENCES: [Audience, string][] = [["recruiter", "Recruiters"], ["engineer", "Engineers"], ["other", "Others"]]

const openMatch = (patch: { post?: string; postNote?: string } = {}) =>
  set({ matching: true, postNote: "", ...patch, postFocus: Date.now() })

/** Open a cited source. Site pages go through Quartz's SPA router so the chat stays alive. */
function openSource(src: Source) {
  if (src.kind === "resume") return void send("I'd like to request Suryaansh's resume")
  const u = new URL(src.url)
  if (src.kind === "web" || (u.hostname !== SITE_HOST && u.origin !== location.origin)) {
    return void window.open(src.url, "_blank", "noopener")
  }
  const target = new URL(u.pathname + u.hash, location.origin) // same path on localhost in dev
  const nav = (window as unknown as { spaNavigate?: (u: URL) => Promise<void> }).spaNavigate
  if (window.matchMedia("(max-width: 640px)").matches) set({ open: false }) // full-screen sheet would hide the page
  Promise.resolve(nav ? nav(target) : location.assign(target)).then(() => {
    const el = u.hash && document.getElementById(decodeURIComponent(u.hash.slice(1)))
    if (!el) return
    el.classList.add("surya-cite-flash") // first: the class carries the scroll-margin that clears the sticky header
    el.scrollIntoView({ block: "start" })
    setTimeout(() => el.classList.remove("surya-cite-flash"), 2400)
  })
}

function SourceIcon({ kind }: { kind: Source["kind"] }) {
  const Icon = kind === "web" ? GlobeIcon : FileTextIcon
  return <Icon className="size-3.5 shrink-0" aria-hidden />
}

function CiteChip({ n, src }: { n: number; src: Source }) {
  return (
    <HoverCard>
      <HoverCardTrigger
        delay={80}
        closeDelay={120}
        render={
          <button
            type="button"
            onClick={() => openSource(src)}
            aria-label={`Source ${n}: ${src.title}`}
            className="mx-0.5 inline-flex h-4.5 min-w-4.5 cursor-pointer items-center justify-center rounded-full bg-accent px-1 align-[0.1em] font-mono text-[0.65rem] font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          />
        }
      >
        {n}
      </HoverCardTrigger>
      <HoverCardContent side="top" className="flex w-72 flex-col gap-1.5">
        <div className="flex items-center gap-1.5 font-mono text-[0.65rem] tracking-widest text-muted-foreground uppercase">
          <SourceIcon kind={src.kind} />
          {src.kind === "web" ? "External source" : src.kind === "resume" ? "From his résumé" : "On this site"}
        </div>
        <div className="font-heading text-lg leading-tight">{src.title}</div>
        {src.heading && src.heading !== src.title && <div className="text-xs text-muted-foreground">§ {src.heading}</div>}
        {src.snippet && <p className="line-clamp-4 text-xs leading-relaxed text-muted-foreground">{src.snippet}…</p>}
        <div className="text-xs font-medium text-primary">
          {src.kind === "resume" ? "Click to request the résumé" : src.kind === "web" ? "Click to open in a new tab" : "Click to open the page"}
        </div>
      </HoverCardContent>
    </HoverCard>
  )
}

function describe(step: Step): { title: string; detail?: string } {
  if (step.tool === "search_knowledge") {
    const f = (step.filters ?? {}) as Record<string, unknown>
    const filters = Object.entries(f).filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join(", ")
    const results = (step.results as { title: string; heading: string; grade: number }[] | undefined) ?? []
    return {
      title: `Searched “${step.query}”${filters ? ` (${filters})` : ""}`,
      detail:
        `${step.fused ?? 0} candidates` + (step.reranked ? ", reranked" : "") +
        (results.length ? ` → kept ${results.map((r) => r.title).filter((t, i, a) => a.indexOf(t) === i).join("; ")}` : " → nothing relevant"),
    }
  }
  if (step.tool === "read_page") return { title: `Read page ${step.slug}`, detail: step.found ? undefined : "not found" }
  if (step.tool === "web_search") return { title: `Web search “${step.query}”`, detail: step.allowed ? String(step.reason ?? "") : "blocked by guardrail" }
  return { title: step.tool }
}

function ResumeCard({ msg, action }: { msg: Msg; action: ResumeAction }) {
  const [fields, setFields] = useState<ResumeFields>(action.fields)
  const [review, setReview] = useState(false) // role check only: the visitor typed everything, so it is read back once
  const card = useRef<HTMLFormElement>(null)
  const locked = action.state !== "open"
  useEffect(() => {
    if (action.role) card.current?.querySelector<HTMLElement>(review ? "[data-review]" : "input")?.focus()
  }, [action.role, review])
  const field = (key: keyof ResumeFields, label: string, type = "text", maxLength = 200) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">
      {label}
      <Input
        type={type} value={fields[key]} disabled={locked} maxLength={maxLength}
        required={key === "name" || key === "email" || (key === "organization" && !!action.role)}
        autoComplete={{ name: "name", email: "email", organization: "organization", reason: "off", message: "off" }[key]}
        onChange={(e) => setFields({ ...fields, [key]: e.target.value })}
        className="text-foreground"
      />
    </label>
  )
  if (action.state === "sent" || action.state === "cancelled") {
    return (
      <div className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm">
        {action.state === "sent" ? <CheckIcon className="size-4 text-tertiary" aria-hidden /> : <XIcon className="size-4" aria-hidden />}
        {action.state === "sent" ? action.note || "Request sent." : "Request cancelled. Nothing was sent."}
      </div>
    )
  }
  const title = action.role ? "Contact Suryaansh about this role" : "Request Suryaansh's résumé"
  if (review) {
    const rows = [["Name", fields.name], ["Email", fields.email], ["Company", fields.organization], ["Subject", fields.reason], ["Note", fields.message]]
    return (
      <form
        ref={card} aria-label="Check your details" className="flex flex-col gap-3 rounded-xl border bg-card p-3.5"
        onSubmit={(e) => {
          e.preventDefault()
          if (!locked) sendResume(msg.id, fields)
        }}
      >
        <div data-review tabIndex={-1} className="font-heading text-lg leading-tight outline-none">Are these details correct?</div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
          {rows.filter(([, value]) => value.trim()).map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-xs leading-5 text-muted-foreground">{label}</dt>
              <dd className="min-w-0 wrap-anywhere whitespace-pre-wrap">{value}</dd>
            </div>
          ))}
        </dl>
        {action.note && <p role="alert" className="text-xs text-destructive">{action.note}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" size="sm" disabled={locked} onClick={() => setReview(false)}>Edit</Button>
          <Button type="submit" size="sm" disabled={locked}>{action.state === "sending" ? "Sending…" : "Yes, send it"}</Button>
        </div>
      </form>
    )
  }
  return (
    <form
      ref={card} aria-label={title}
      className="flex flex-col gap-3 rounded-xl border bg-card p-3.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (action.role) setReview(true)
        else sendResume(msg.id, fields)
      }}
    >
      <div>
        <div className="font-heading text-lg leading-tight">{title}</div>
        <p className="text-xs text-muted-foreground">
          {action.role
            ? "This reaches him as a résumé request that names the role. He reads it himself and replies by email."
            : "Check the details. Nothing is sent until you press Send."}
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2.5">
        {field("name", "Name")}
        {field("email", "Email", "email")}
        {field("organization", action.role ? "Company" : "Organization")}
        {field("reason", action.role ? "Subject" : "Reason", "text", 500)}
      </div>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Note to Suryaansh (optional)
        <Textarea
          value={fields.message} disabled={locked} rows={2} maxLength={2000} className="text-foreground"
          onChange={(e) => setFields({ ...fields, message: e.target.value })}
        />
      </label>
      {action.note && <p role="alert" className="text-xs text-destructive">{action.note}</p>}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" size="sm" disabled={locked}
          onClick={() => patchMsg(msg.id, { action: { ...action, state: "cancelled" } })}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={locked}>{action.role ? "Check details" : action.state === "sending" ? "Sending…" : "Send request"}</Button>
      </div>
    </form>
  )
}

function BotMessage({ msg, busy, onRegister }: { msg: Msg; busy: boolean; onRegister: () => void }) {
  const [copied, setCopied] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const hadMatch = useRef(!!msg.match)
  useEffect(() => {
    if (!msg.match || hadMatch.current) return
    hadMatch.current = true
    // after the scroller has followed the new content to its end: the verdict stands at the top of a long card
    const t = setTimeout(() => card.current?.scrollIntoView({ block: "start" }), 120)
    return () => clearTimeout(t)
  }, [msg.match])
  // While streaming, markers are [S3] (tool ids), numbered here by first use.
  // After `done`, the server's canonical text uses [1].. matching msg.citations.
  const order: string[] = []
  const cite = (key: string): ReactNode => {
    if (key.startsWith("S")) {
      const src = msg.sources[key]
      if (!src) return null
      if (!order.includes(key)) order.push(key)
      return <CiteChip n={order.indexOf(key) + 1} src={src} />
    }
    const c = msg.citations.find((x) => String(x.n) === key)
    return c ? <CiteChip n={c.n} src={c} /> : null
  }
  const steps = msg.steps.map(describe)
  return (
    <Message>
      <MessageContent>
        {(msg.status || steps.length > 0) && (
          <Trace>
            {msg.status ? (
              <TraceLine status="running"><TraceTitle>{msg.status}…</TraceTitle></TraceLine>
            ) : (
              <TraceCollapsible>
                <TraceCollapsibleTrigger>
                  <TraceLine><TraceTitle className="text-xs">How I answered · {steps.length} step{steps.length > 1 ? "s" : ""}</TraceTitle></TraceLine>
                </TraceCollapsibleTrigger>
                <TraceCollapsibleContent className="flex flex-col gap-2 text-xs">
                  {steps.map((s, i) => (
                    <div key={i}>
                      <div className="text-foreground">{s.title}</div>
                      {s.detail && <div>{s.detail}</div>}
                    </div>
                  ))}
                </TraceCollapsibleContent>
              </TraceCollapsible>
            )}
          </Trace>
        )}
        {msg.text && !msg.match && (
          <Bubble variant={msg.error ? "destructive" : "ghost"}>
            <BubbleContent><Markdown text={msg.text} cite={cite} links={msg.behavior !== undefined} /></BubbleContent>
          </Bubble>
        )}
        {msg.roles && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="Roles in the text">
            {msg.roles.map((r) => (
              <Button
                key={r} size="sm" variant="outline" disabled={busy || !getState().post} className="h-auto min-h-8 whitespace-normal"
                onClick={() => sendMatch(getState().post, r)}
              >
                {r}
              </Button>
            ))}
          </div>
        )}
        {msg.match && (
          <MatchCard
            ref={card} result={msg.match} busy={busy} onSource={openSource} onAsk={send} onAnother={() => openMatch()}
            onContact={msg.action && msg.action.state !== "cancelled" ? undefined : () => patchMsg(msg.id, {
              action: {
                type: "resume_confirm", state: "open", role: msg.match!.title,
                fields: { name: "", email: "", organization: "", reason: `Role: ${msg.match!.title}`, message: "" },
              },
            })}
          />
        )}
        {msg.action?.type === "resume_confirm" && <ResumeCard msg={msg} action={msg.action} />}
        {msg.action?.type === "email_draft" && <EmailCard msgId={msg.id} action={msg.action} onRegister={onRegister} />}
        {msg.done && msg.citations.length > 0 && (
          <div className="flex flex-wrap gap-1.5" aria-label="Sources">
            {msg.citations.map((c) => (
              <button
                key={c.n} type="button" onClick={() => openSource(c)}
                className="inline-flex max-w-full cursor-pointer items-center gap-1.5 rounded-full border bg-card py-1 pr-2.5 pl-1.5 text-xs transition-colors hover:border-primary hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              >
                <span className="flex size-4 items-center justify-center rounded-full bg-accent font-mono text-[0.6rem] text-primary">{c.n}</span>
                <SourceIcon kind={c.kind} />
                <span className="truncate">
                  {c.kind === "resume" ? "Résumé (request access)" : c.heading && c.heading !== c.title ? `${c.title} · ${c.heading}` : c.title}
                </span>
              </button>
            ))}
          </div>
        )}
      </MessageContent>
      {msg.done && msg.text && !msg.error && (
        <MessageFooter className="px-0 opacity-0 transition-opacity group-hover/message:opacity-100 focus-within:opacity-100">
          <Button
            variant="ghost" size="icon-xs" aria-label="Copy answer"
            onClick={() => {
              navigator.clipboard.writeText(msg.text)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            }}
          >
            {copied ? <CheckIcon /> : <CopyIcon />}
          </Button>
        </MessageFooter>
      )}
    </Message>
  )
}

function Chip({ icon, children, onRemove }: { icon: ReactNode; children: ReactNode; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-secondary py-0.5 pr-1 pl-2 text-xs text-secondary-foreground">
      {icon}
      <span className="truncate">{children}</span>
      <button type="button" onClick={onRemove} aria-label="Remove context"
        className="flex size-4 cursor-pointer items-center justify-center rounded-full hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        <XIcon className="size-3" />
      </button>
    </span>
  )
}

/** "5:40 PM", with the day in front when that is not today, or "1 January" when it is days away. */
function clock(ms: number) {
  if (ms - Date.now() > 6 * 86_400_000) return new Date(ms).toLocaleDateString([], { day: "numeric", month: "long" })
  const day = new Date(ms).toDateString() === new Date().toDateString() ? undefined : "long"
  return new Date(ms).toLocaleString([], { weekday: day, hour: "numeric", minute: "2-digit" })
}

export default function App({ mascot }: { mascot: string }) {
  const s = useSyncExternalStore(subscribe, getState)
  const [page, setPage] = useState(currentPage)
  const [confirmed, setConfirmed] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const footer = useRef<HTMLElement>(null)

  useEffect(() => {
    const onNav = () => setPage(currentPage())
    document.addEventListener("nav", onNav) // Quartz SPA navigation
    return () => document.removeEventListener("nav", onNav)
  }, [])
  useEffect(() => {
    if (s.open) input.current?.focus()
  }, [s.open, s.selection])

  useEffect(() => {
    if (!s.restUntil) return
    // setTimeout fires at once when the wait does not fit 32 bits (24 days)
    const t = setTimeout(() => set({ restUntil: 0 }), Math.min(2 ** 31 - 1, Math.max(0, s.restUntil - Date.now())))
    return () => clearTimeout(t)
  }, [s.restUntil])

  if (!s.open) return null
  const resting = s.restUntil > 0
  const submit = () => {
    if (resting) return
    const text = s.draft
    setConfirmed(false)
    set({ draft: "" })
    send(text)
  }
  const openRegister = () => {
    flushSync(() => set({ registering: true })) // the field must exist before it can take the focus
    footer.current?.querySelector("input")?.focus()
  }
  const showPage = s.usePage && page.slug !== "index"

  return (
    <div
      role="dialog" aria-label="Chat with Pratibimb"
      onKeyDown={(e) => e.key === "Escape" && set({ open: false })}
      className="fixed inset-0 z-[90] flex flex-col overflow-hidden bg-background text-sm text-foreground shadow-2xl sm:bg-background/92 sm:backdrop-blur-xl sm:inset-auto sm:right-5 sm:bottom-24 sm:h-[min(40rem,calc(100dvh-7.5rem))] sm:w-[25.5rem] sm:rounded-2xl sm:border"
      style={{ animation: "sb-panel-in 180ms ease-out" }}
    >
      <header className="flex items-center gap-3 border-b px-4 py-3">
        <img src={mascot} alt="" className="size-10 rounded-full ring-[1.5px] ring-primary ring-offset-2 ring-offset-background" />
        <div className="min-w-0 flex-1">
          <div className="font-heading text-xl leading-none">Pratibimb</div>
          <div className="mt-1 font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">
            Suryaansh's work, with sources
          </div>
        </div>
        {s.messages.length > 0 && (
          <Button variant="ghost" size="icon-sm" aria-label="Start a new chat" disabled={s.busy} onClick={resetChat}>
            <RotateCcwIcon />
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" aria-label="Close chat" onClick={() => set({ open: false })}>
          <XIcon />
        </Button>
      </header>

      <MessageScrollerProvider autoScroll>
        <MessageScroller className="min-h-0 flex-1">
          <MessageScrollerViewport>
            <MessageScrollerContent className="flex flex-col gap-5 px-4 py-4" aria-live="polite">
              {s.messages.length === 0 && (
                <div className="flex flex-col gap-5 pt-1">
                  <div>
                    <div className="font-mono text-[0.62rem] tracking-[0.16em] text-primary uppercase">
                      <span className="text-[0.8rem] tracking-normal">प्रतिबिंब</span> · reflection
                    </div>
                    <p className="mt-2 font-heading text-[1.7rem] leading-[1.15]">Pratibimb, at your service.</p>
                    <p className="mt-2 leading-relaxed text-muted-foreground">
                      The name means reflection. I hold up what Suryaansh has built and written, and show you the
                      page each answer came from. Patts, if you prefer.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Questions for">
                    <span className="font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">For</span>
                    {AUDIENCES.map(([a, label]) => (
                      <button
                        key={a} type="button" aria-pressed={s.audience === a} onClick={() => set({ audience: a })}
                        className={cn(
                          "cursor-pointer rounded-full border px-3 py-1 font-mono text-[0.62rem] tracking-[0.16em] uppercase transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                          s.audience === a ? "border-primary/50 bg-accent text-primary" : "text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button" onClick={() => openMatch()}
                    className="flex w-full cursor-pointer items-center gap-3 rounded-xl border bg-card px-3.5 py-3 text-left transition-colors hover:border-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    <ListChecksIcon className="size-5 shrink-0 text-primary" aria-hidden />
                    <span>
                      <span className="block font-medium">Match a role</span>
                      <span className="block text-xs text-muted-foreground">Paste a job description. See what fits, what does not and what to ask him.</span>
                    </span>
                  </button>
                  {/* numbered, ruled rows: the same pattern as the index list on the landing page */}
                  <div className="border-t">
                    {SUGGESTIONS[s.audience].map((q, i) => (
                      <button
                        key={q} type="button" disabled={resting} onClick={() => send(q)}
                        className="group flex w-full cursor-pointer items-baseline gap-3 border-b px-1 py-2.5 text-left transition-colors hover:text-primary focus-visible:bg-accent focus-visible:text-primary focus-visible:outline-none"
                      >
                        <span className="font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground">0{i + 1}</span>
                        <span className="flex-1">{q}</span>
                        <ArrowUpRightIcon className="size-3.5 self-center opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
                      </button>
                    ))}
                  </div>
                  {s.registered ? (
                    <p className="text-xs wrap-anywhere text-muted-foreground">
                      Registered as {s.registered.email}.{" "}
                      <Button
                        variant="link" size="xs" className="px-0"
                        onClick={() => {
                          setRegistered(null)
                          input.current?.focus()
                        }}
                      >
                        Forget it on this device
                      </Button>
                    </p>
                  ) : (
                    s.canRegister && !s.registering && (
                      <Button variant="link" size="xs" className="self-start px-0" onClick={openRegister}>
                        Register your email to ask more questions
                      </Button>
                    )
                  )}
                </div>
              )}
              {s.messages.map((m) => (
                <MessageScrollerItem key={m.id} messageId={m.id} scrollAnchor={m.role === "user"}>
                  {m.role === "user" ? (
                    <Message align="end">
                      <MessageContent>
                        {(m.context?.selection || m.context?.page) && (
                          <span className="max-w-[80%] truncate text-xs text-muted-foreground">
                            {m.context.selection ? `“${m.context.selection}”` : `on ${m.context.page}`}
                          </span>
                        )}
                        <Bubble align="end" variant="secondary"><BubbleContent>{m.text}</BubbleContent></Bubble>
                      </MessageContent>
                    </Message>
                  ) : (
                    <BotMessage msg={m} busy={s.busy} onRegister={openRegister} />
                  )}
                </MessageScrollerItem>
              ))}
            </MessageScrollerContent>
          </MessageScrollerViewport>
          <MessageScrollerButton />
        </MessageScroller>
      </MessageScrollerProvider>

      <footer ref={footer} className="border-t p-3">
        {resting && (
          <p role="status" className="px-1 pb-2 text-xs text-muted-foreground">
            Patts is catching its breath and will be back at{" "}
            {clock(s.restUntil)}. What you wrote is kept below.
            {s.restRegister && " To go on now, register your email."}
          </p>
        )}
        {resting && s.restRegister && !s.registering && (
          <Button variant="link" size="xs" className="mb-2 px-1" onClick={openRegister}>Register your email</Button>
        )}
        {s.registering && !s.registered && (
          <Register
            codeEmail={s.codeEmail}
            onClose={(done) => {
              setConfirmed(done)
              set({ registering: false })
              input.current?.focus()
            }}
          />
        )}
        {s.matching && (
          <MatchForm
            s={s}
            onClose={() => {
              set({ matching: false })
              input.current?.focus()
            }}
          />
        )}
        {confirmed && <p role="status" className="px-1 pb-2 text-xs text-muted-foreground">Email confirmed.</p>}
        <InputGroup>
          {(showPage || s.selection) && (
            <InputGroupAddon align="block-start" className="flex-wrap">
              {s.selection && <Chip icon={<QuoteIcon className="size-3 shrink-0" />} onRemove={() => set({ selection: "" })}>{s.selection}</Chip>}
              {showPage && <Chip icon={<FileTextIcon className="size-3 shrink-0" />} onRemove={() => set({ usePage: false })}>{page.title}</Chip>}
            </InputGroupAddon>
          )}
          <InputGroupTextarea
            ref={input} value={s.draft} rows={1} maxLength={MESSAGE_CHARS}
            placeholder={s.selection ? "Ask about the selected text" : "Ask about Suryaansh"}
            aria-label="Message"
            className="max-h-32 min-h-9"
            onChange={(e) => set({ draft: e.target.value })}
            onPaste={(e) => {
              const text = e.clipboardData.getData("text")
              if (text.length <= MESSAGE_CHARS) return
              e.preventDefault() // the field would silently cut it
              openMatch({ post: text, postNote: "That is too long for a chat message. If it is a job description, compare it here." })
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault()
                submit()
              }
            }}
          />
          <InputGroupAddon align="inline-end" className="self-end pb-1.5">
            {s.busy ? (
              <InputGroupButton variant="secondary" size="icon-xs" aria-label="Stop" onClick={stop}><SquareIcon /></InputGroupButton>
            ) : (
              <InputGroupButton variant="default" size="icon-xs" aria-label="Send" disabled={resting || !s.draft.trim()} onClick={submit}><ArrowUpIcon /></InputGroupButton>
            )}
          </InputGroupAddon>
        </InputGroup>
        {s.messages.length > 0 && !s.matching && (
          <Button variant="link" size="xs" className="mt-1.5 px-1" onClick={() => openMatch()}>
            <ListChecksIcon aria-hidden /> Match a role
          </Button>
        )}
      </footer>
    </div>
  )
}
