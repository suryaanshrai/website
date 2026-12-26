import { useEffect, useRef, type FormEvent } from "react"
import { XIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"

import { set, type State } from "./store"
import { sendMatch } from "./stream"

const POST_CHARS = 8000 // also in the bot (app/config.py)

/** Takes a job description. The text lives in the store: a phone may reload the page while the visitor copies it. */
export function MatchForm({ s, onClose }: { s: State; onClose: () => void }) {
  const text = useRef<HTMLTextAreaElement>(null)
  const length = s.post.trim().length
  const over = length - POST_CHARS

  useEffect(() => {
    if (s.postFocus) text.current?.focus() // opened by a click or a paste, not by an answer that is still being read
  }, [s.postFocus])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (length && over <= 0 && !s.busy && !s.restUntil) {
      sendMatch(s.post)
      onClose() // hands the focus on: this form is gone
    }
  }

  return (
    <form onSubmit={submit} aria-label="Match a role" className="mb-2 flex flex-col gap-2 rounded-xl border bg-card p-3">
      <div className="flex items-center justify-between">
        <label htmlFor="match-post" className="font-heading text-lg leading-tight">Match a role</label>
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Close role check" onClick={onClose}>
          <XIcon />
        </Button>
      </div>
      <Textarea
        ref={text} id="match-post" value={s.post} rows={5} required
        placeholder="Paste the job description, or describe the role in a sentence"
        aria-describedby="match-help match-count" aria-invalid={over > 0 || undefined}
        className="max-h-40 min-h-24 resize-none [field-sizing:fixed]"
        onChange={(e) => set({ post: e.target.value })}
      />
      <p id="match-help" className="text-xs text-muted-foreground">
        The text goes to an AI model and is not stored by this site. Only the result stays in this chat. Please leave out
        anything confidential.
      </p>
      {s.postNote && <p role="status" className="text-xs text-foreground">{s.postNote}</p>}
      <div className="flex items-center justify-between gap-2">
        <span id="match-count" role={over > 0 ? "alert" : undefined} className={over > 0 ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {over > 0
            ? `${over.toLocaleString("en")} characters too long. Keep the requirements, cut the rest.`
            : `${length.toLocaleString("en")} of ${POST_CHARS.toLocaleString("en")} characters`}
        </span>
        <Button type="submit" size="sm" disabled={!length || over > 0 || s.busy || s.restUntil > 0}>Compare</Button>
      </div>
    </form>
  )
}
