import { useEffect, useRef, useState, type FormEvent } from "react"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"

import { set } from "./store"
import { confirmCode, requestCode } from "./stream"

/** Email, then code. The step lives in the store: a phone may reload the page while the visitor reads the mail. */
export function Register({ codeEmail, onClose }: { codeEmail: string; onClose: (confirmed: boolean) => void }) {
  const [value, setValue] = useState("")
  const [note, setNote] = useState("")
  const [sending, setSending] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  const shownStep = useRef(codeEmail)

  useEffect(() => {
    if (shownStep.current === codeEmail) return // just opened: whoever opened the form decides about focus
    shownStep.current = codeEmail
    input.current?.focus()
  }, [codeEmail])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (sending) return
    setSending(true)
    setNote("")
    const problem = await (codeEmail ? confirmCode(codeEmail, value) : requestCode(value.trim()))
    setSending(false)
    if (problem) {
      setNote(problem)
      input.current?.focus()
    } else if (codeEmail) onClose(true)
    else setValue("")
  }

  return (
    <form onSubmit={submit} aria-label="Register your email" className="mb-2 flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between">
        <label htmlFor="register-field" className="text-xs text-muted-foreground">{codeEmail ? "6-digit code" : "Your email"}</label>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Close registration" onClick={() => onClose(false)}>
          <XIcon />
        </Button>
      </div>
      <div className="flex gap-2">
        {codeEmail ? (
          <Input
            key="code" ref={input} id="register-field" value={value} required readOnly={sending}
            inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" title="The 6 digits from the mail"
            aria-describedby="register-help" aria-invalid={note ? true : undefined}
            onChange={(e) => setValue(e.target.value.replace(/\D/g, "").slice(0, 6))}
          />
        ) : (
          <Input
            key="email" ref={input} id="register-field" type="email" value={value} required readOnly={sending}
            autoComplete="email" maxLength={254}
            aria-describedby="register-help" aria-invalid={note ? true : undefined}
            onChange={(e) => setValue(e.target.value)}
          />
        )}
        <Button type="submit" disabled={sending}>{sending ? "Wait…" : codeEmail ? "Confirm" : "Send code"}</Button>
      </div>
      <p id="register-help" role="status" className="text-xs wrap-anywhere text-muted-foreground">
        {codeEmail
          ? `Type the code sent to ${codeEmail}. It works for 10 minutes. Not there? Check the spam folder.`
          : "Registered visitors can ask more, and send their emails to Suryaansh from this chat. Your address is used to send you a code, to count your messages and as the reply address on those emails. Suryaansh keeps it with the date."}
      </p>
      {note && <p role="alert" className="text-xs text-destructive">{note}</p>}
      {codeEmail && (
        <Button
          type="button" variant="link" size="xs" className="self-start px-0" disabled={sending}
          onClick={() => {
            setValue(codeEmail)
            setNote("")
            set({ codeEmail: "" })
          }}
        >
          New code or another address
        </Button>
      )}
    </form>
  )
}
