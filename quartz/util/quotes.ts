export interface Quote {
  text: string
  source: string
}

const MIN_CHARS = 25
const MAX_CHARS = 200

/**
 * Reads every quote of Quotes.md, whose format is described in the comment at its top: one `>`
 * block per quote. Its source is the name on a last line `> — Name`, else the headings above
 * it, else empty.
 */
export function parseQuotes(markdown: string): Quote[] {
  const quotes: Quote[] = []
  const headings: string[] = []
  let block: string[] = []
  for (const line of [...markdown.replace(/%%[\s\S]*?%%/g, "").split(/\r?\n/), ""]) {
    const quoted = line.match(/^>(.*)$/)
    if (quoted) {
      block.push(quoted[1].trim())
      continue
    }
    if (block.length) {
      const name = block.length > 1 && block.at(-1)!.match(/^—\s*(.+)$/)?.[1]
      if (name) block.pop()
      let text = block.join("\n").replace(/[*_]+/g, "").trim()
      // Drop the quote marks only when one pair wraps the whole quote; dialogue keeps its own.
      const wrapped = text.match(/^(?:["“]([^"“”]+)["”]|['‘](.+)['’])$/)
      const inner = wrapped?.[1] ?? wrapped?.[2]
      if (inner && !/['’] | ['‘]/.test(inner)) text = inner.trim()
      const source = name || headings.filter((h) => h && h.toLowerCase() !== "random").join(", ")
      if (text) quotes.push({ text, source })
      block = []
    }
    const heading = line.match(/^(#{2,6})\s+(.*)$/)
    if (heading) {
      const depth = heading[1].length - 2
      headings.length = Math.min(headings.length, depth)
      headings[depth] = heading[2].trim()
    }
  }
  return quotes
}

/** Whether the landing page has room for the quote, and can show it as plain text. */
export const fitsLanding = ({ text }: Quote) =>
  text.length >= MIN_CHARS && text.length <= MAX_CHARS && !/https?:|\[\[/.test(text)
