import { useEffect, useRef, useState } from "react"
import { CheckIcon, XIcon } from "lucide-react"

import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"

import { patchMsg, type Msg, type ResumeAction, type ResumeFields } from "./store"
import { sendResume } from "./stream"

/** A résumé request, or a message about a checked role. Nothing is sent until the visitor presses the button. */
export function ResumeCard({ msg, action }: { msg: Msg; action: ResumeAction }) {
  const [fields, setFields] = useState<ResumeFields>(action.fields)
  const [review, setReview] = useState(false) // role check only: the visitor typed everything, so it is read back once
  const card = useRef<HTMLFormElement>(null)
  const locked = action.state !== "open"
  useEffect(() => {
    if (action.role) card.current?.querySelector<HTMLElement>(review ? "[data-review]" : "input")?.focus()
  }, [action.role, review])
  const field = (key: keyof ResumeFields, label: string, type = "text", maxLength = 200) => (
    <label className={cn("flex flex-col gap-1 text-xs text-muted-foreground", key === "organization" && !action.role && "col-span-2")}>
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
    const rows = [["Name", fields.name], ["Email", fields.email], ["Company", fields.organization], ["Subject", fields.reason], ["Message", fields.message]]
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
        {action.role && field("reason", "Subject", "text", 500)}
      </div>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">
        Anything you'd like to say (optional)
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
