// Small, safe markdown renderer for bot answers. Builds React nodes (never
// innerHTML), so model output cannot inject markup. Supports paragraphs, lists,
// fenced code, **bold**, *italic*, `code`, links, and citation markers.
import type { ReactNode } from "react"

type CiteRenderer = (key: string) => ReactNode // key: "S3" (streaming) or "3" (final)

// An address may hold pairs of parentheses. Keep this in step with _LINK in the bot (app/bot/guardrails.py), which checks the links.
const INLINE = /(\[S?\d+\])|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(`[^`]+`)|\[([^\]]+)\]\(((?:https?:\/\/|mailto:)(?:\([^()\s]*\)|[^)\s])+)\)/g

function inline(text: string, cite: CiteRenderer, key: string, links: boolean): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  let i = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const t = m[0]
    const k = `${key}-${i++}`
    if (m[1]) out.push(<span key={k}>{cite(t.slice(1, -1))}</span>)
    else if (m[2]) out.push(<strong key={k} className="font-semibold">{t.slice(2, -2)}</strong>)
    else if (m[3]) out.push(<em key={k}>{t.slice(1, -1)}</em>)
    else if (m[4]) out.push(<code key={k} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em]">{t.slice(1, -1)}</code>)
    else {
      const [label, href] = [m[5], m[6]]
      if (!links) out.push(label)
      else out.push(
        <a key={k} href={href} target="_blank" rel="noreferrer" className="text-primary underline underline-offset-2">
          {label}
        </a>,
      )
    }
    last = m.index + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** `links`: false until the server has checked the addresses, which it does in its last event. */
export function Markdown({ text, cite, links }: { text: string; cite: CiteRenderer; links: boolean }) {
  const blocks: ReactNode[] = []
  const lines = text.split("\n")
  let para: string[] = []
  let list: { ordered: boolean; items: string[] } | null = null
  const flush = () => {
    const k = blocks.length
    if (para.length) blocks.push(<p key={k}>{inline(para.join(" "), cite, `p${k}`, links)}</p>)
    if (list) {
      const Tag = list.ordered ? "ol" : "ul"
      blocks.push(
        <Tag key={k} className={`flex flex-col gap-1 pl-5 ${list.ordered ? "list-decimal" : "list-disc"}`}>
          {list.items.map((it, j) => <li key={j}>{inline(it, cite, `l${k}-${j}`, links)}</li>)}
        </Tag>,
      )
    }
    para = []
    list = null
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.trimStart().startsWith("```")) {
      flush()
      const code: string[] = []
      while (++i < lines.length && !lines[i].trimStart().startsWith("```")) code.push(lines[i])
      blocks.push(
        <pre key={blocks.length} className="overflow-x-auto rounded-lg bg-muted p-3 font-mono text-xs leading-relaxed">
          <code>{code.join("\n")}</code>
        </pre>,
      )
      continue
    }
    const item = /^\s*(?:([-*•])|(\d+)[.)])\s+(.*)$/.exec(line)
    if (item) {
      if (para.length || (list && list.ordered !== !!item[2])) flush()
      list ??= { ordered: !!item[2], items: [] }
      list.items.push(item[3])
    } else if (!line.trim()) flush()
    else {
      if (list) flush()
      para.push(line.replace(/^#{1,6}\s+/, ""))
    }
  }
  flush()
  return <div className="flex flex-col gap-2.5 leading-relaxed">{blocks}</div>
}
