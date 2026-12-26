import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { CheckIcon } from "lucide-react"

import { cn } from "cn"

import { Button, buttonVariants } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

import { BODY_CHARS, CONTACT_EMAIL, eml, mailto, MAILTO_CHARS, SUBJECT_CHARS } from "./email"
import { getState, patchAction, subscribe, type EmailAction, type EmailFields } from "./store"
import { sendEmail } from "./stream"

function download({ subject, body }: EmailFields) {
  const url = URL.createObjectURL(new Blob([eml(subject, body)], { type: "message/rfc822" }))
  Object.assign(document.createElement("a"), { href: url, download: "email-to-suryaansh.eml" }).click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

/** An email Patts wrote for the visitor. Edits live in the store: opening a mail app can reload the page on a phone. */
export function EmailCard({ msgId, action, onRegister }: { msgId: string; action: EmailAction; onRegister: () => void }) {
  const { registered, canRegister, registering } = useSyncExternalStore(subscribe, getState)
  const [hint, setHint] = useState("")
  const confirmation = useRef<HTMLDivElement>(null)
  const { fields } = action
  const sent = action.state === "sent"
  const sending = action.state === "sending"
  const wasSent = useRef(sent)

  useEffect(() => {
    if (sent && !wasSent.current) confirmation.current?.focus() // the button that had the focus is gone
    wasSent.current = sent
  }, [sent])

  if (sent) {
    return (
      <div ref={confirmation} tabIndex={-1} className="flex items-center gap-2 rounded-xl border bg-card px-3 py-2.5 text-sm outline-none">
        <CheckIcon className="size-4 shrink-0 text-tertiary" aria-hidden />
        <span className="min-w-0 wrap-anywhere">{action.note}</span>
      </div>
    )
  }

  const edit = (patch: Partial<EmailFields>) => patchAction(msgId, { fields: { ...fields, ...patch } })
  const link = mailto(fields.subject, fields.body)
  const tooLong = link.length > MAILTO_CHARS
  const canSend = registered && canRegister // the server sends mail whenever it offers registration
  return (
    <form
      aria-label="Email to Suryaansh"
      className="flex flex-col gap-3 rounded-xl border bg-card p-3.5"
      onSubmit={(e) => {
        e.preventDefault()
        if (canSend) sendEmail(msgId, fields)
      }}
    >
      <div>
        <div className="font-heading text-lg leading-tight">Email Suryaansh</div>
        <p className="text-xs wrap-anywhere text-muted-foreground">To {CONTACT_EMAIL}. Change what you like; nothing is sent until you send it.</p>
      </div>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Subject
        <Input
          value={fields.subject} required maxLength={SUBJECT_CHARS} readOnly={sending} className="text-foreground"
          onChange={(e) => edit({ subject: e.target.value })}
        />
      </label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Message
        <Textarea
          value={fields.body} required maxLength={BODY_CHARS} readOnly={sending} className="max-h-64 text-foreground"
          onChange={(e) => edit({ body: e.target.value })}
        />
      </label>
      {action.note && <p role="alert" className="text-xs text-destructive">{action.note}</p>}
      {tooLong && (
        <p className="text-xs text-muted-foreground">
          This is too long for a link to your email app. Download the draft and open the file there instead.
        </p>
      )}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button" size="sm" variant={tooLong && !canSend ? "default" : "outline"}
          onClick={() => {
            download(fields)
            setHint("Open the downloaded file in your email app and send it from there.")
          }}
        >
          Download draft
        </Button>
        {!tooLong && (
          <a
            href={link} className={cn(buttonVariants({ size: "sm", variant: canSend ? "outline" : "default" }))}
            onClick={() => setHint("No email app opened? Download the draft, or copy the text.")}
          >
            Open in email app
          </a>
        )}
        {canSend && (
          <Button type="submit" size="sm" aria-disabled={sending} className="aria-disabled:opacity-50">
            {sending ? "Sending…" : "Send it for me"}
          </Button>
        )}
      </div>
      {!registered && canRegister && !registering && (
        <Button type="button" variant="link" size="xs" className="self-start px-0" onClick={onRegister}>
          Register your email and Patts can send it for you
        </Button>
      )}
    </form>
  )
}
