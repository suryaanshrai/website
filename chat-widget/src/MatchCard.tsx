import type { Ref } from "react"
import {
  CheckIcon, CircleDashedIcon, CircleHelpIcon, MessageCircleQuestionIcon, XIcon, type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"

import { CONTACT_EMAIL } from "./email"
import type { MatchResult, MatchRow, Source } from "./store"

const GROUPS: Record<MatchRow["verdict"], { title: string; hint?: string; Icon: LucideIcon; tone: string }> = {
  mismatch: { title: "Does not match", Icon: XIcon, tone: "text-destructive" },
  meets: { title: "Matches", Icon: CheckIcon, tone: "text-tertiary" },
  partly: { title: "Partly shown", Icon: CircleDashedIcon, tone: "text-primary" },
  not_shown: {
    title: "Not shown", hint: "Not found in his résumé or on this site. That does not mean he cannot do it.",
    Icon: CircleHelpIcon, tone: "text-muted-foreground",
  },
  ask: { title: "Ask him directly", Icon: MessageCircleQuestionIcon, tone: "text-muted-foreground" },
}

function Row({ row, onSource }: { row: MatchRow; onSource: (s: Source) => void }) {
  const labels = [...new Set(row.evidence.map((q) => q.label))].map((l, i) => (i ? l[0].toLowerCase() + l.slice(1) : l))
  return (
    <li className="flex flex-col gap-0.5 py-1.5">
      <span className="wrap-anywhere">
        {row.text}
        {!row.must && <span className="text-xs text-muted-foreground"> (nice to have)</span>}
      </span>
      {row.note && <span className="text-xs text-muted-foreground">{row.note}</span>}
      {row.evidence.length > 0 && (
        <details className="text-xs">
          <summary className="cursor-pointer rounded-sm text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            {labels.join(", ")}: see the evidence<span className="sr-only"> for {row.text}</span>
          </summary>
          <ul className="mt-1.5 flex flex-col gap-2">
            {row.evidence.map((q) => (
              <li key={q.quote} className="border-l-2 pl-2.5">
                <q className="wrap-anywhere">{q.quote}</q>
                <div className="text-muted-foreground">
                  {q.label} ·{" "}
                  <button
                    type="button" onClick={() => onSource({ ...q, snippet: "" })}
                    className="cursor-pointer text-left underline underline-offset-2 hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                  >
                    {q.kind === "resume" ? `${q.title}, from his résumé (request it)` : q.title}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </details>
      )}
    </li>
  )
}

/** The result of a role check. Every word about him comes from the server; this only lays it out. */
export function MatchCard({ ref, result, busy, onSource, onAsk, onContact, onAnother }: {
  ref?: Ref<HTMLElement>
  result: MatchResult
  busy: boolean
  onSource: (s: Source) => void
  onAsk: (question: string) => void
  onContact?: () => void // absent once the contact card is open
  onAnother: () => void
}) {
  const far = result.verdict === "none" || result.verdict === "weak"
  return (
    <section ref={ref} aria-label={`Role check: ${result.title}`} className="flex scroll-mt-3 flex-col gap-3.5 rounded-xl border bg-card p-3.5">
      <div>
        <div className="font-mono text-[0.62rem] tracking-[0.16em] text-muted-foreground uppercase">Role check</div>
        <h3 className="mt-1 text-sm wrap-anywhere">{result.title}</h3>
        <p className="mt-1 font-heading text-2xl leading-tight">{result.label}</p>
        <p className="mt-1 leading-relaxed">{result.headline}</p>
        {result.reasons.map((r) => <p key={r} className="mt-1 leading-relaxed">{r}</p>)}
        {result.count && <p className="mt-1 text-xs text-muted-foreground">{result.count}</p>}
        {far && result.relevant.length > 0 && <p className="mt-1 leading-relaxed">Still relevant: {result.relevant.join(", ")}.</p>}
      </div>

      {(Object.keys(GROUPS) as MatchRow["verdict"][]).map((verdict) => {
        const rows = result.rows.filter((r) => r.verdict === verdict)
        const { title, hint, Icon, tone } = GROUPS[verdict]
        return rows.length > 0 && (
          <div key={verdict}>
            <h4 className="flex items-center gap-1.5 font-medium">
              <Icon className={`size-4 shrink-0 ${tone}`} aria-hidden />
              {title} ({rows.length})
            </h4>
            {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
            <ul className="mt-1 divide-y border-t">
              {rows.map((r, i) => <Row key={i} row={r} onSource={onSource} />)}
            </ul>
          </div>
        )
      })}

      {result.questions.length > 0 && (
        <div>
          <h4 className="font-medium">Worth asking him</h4>
          <ul className="mt-1 list-disc pl-4 leading-relaxed">{result.questions.map((q) => <li key={q}>{q}</li>)}</ul>
        </div>
      )}

      <div className="flex flex-col gap-1 border-t pt-3 text-xs text-muted-foreground">
        {result.notes.map((n) => <p key={n}>{n}</p>)}
        <p>
          {result.disclaimer.split(CONTACT_EMAIL)[0]}
          <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline underline-offset-2">{CONTACT_EMAIL}</a>.
        </p>
      </div>

      <div className="flex flex-col items-start gap-1">
        {result.follow_ups.map((q) => (
          <Button key={q} variant="link" size="xs" disabled={busy} className="h-auto px-0 py-1 text-left whitespace-normal" onClick={() => onAsk(q)}>{q}</Button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {onContact && <Button size="sm" onClick={onContact}>Contact Suryaansh about this role</Button>}
        <Button size="sm" variant="outline" disabled={busy} onClick={onAnother}>Match another role</Button>
      </div>
    </section>
  )
}
