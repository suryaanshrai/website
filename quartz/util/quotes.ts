export interface Quote {
  text: string
  source: string
}

const MIN_CHARS = 25
const MAX_CHARS = 200

/**
 * Reads the bullets of Quotes.md. A bullet's source is the name after its last dash
 * (`- "Text" - Author, Work`), else the headings above it, else empty.
 */
export function parseQuotes(markdown: string): Quote[] {
  const quotes: Quote[] = []
  const headings: string[] = []
  for (const line of markdown.split(/\r?\n/)) {
    const heading = line.match(/^(#{2,6})\s+(.*)$/)
    if (heading) {
      const depth = heading[1].length - 2
      headings.length = Math.min(headings.length, depth)
      headings[depth] = heading[2].replace(/[\s,:-]+$/, "").trim()
      continue
    }
    const bullet = line.match(/^ ?- (.+)$/)
    if (!bullet) continue
    let text = bullet[1].replace(/[*_]+/g, "").trim()
    const signed = text.match(
      /^(.+?["”'’.!?]?)\s+[-–—]\s+(\p{Lu}(?:[^.!?"“”]|(?<=\b\p{Lu})\.){2,60})$/u,
    )
    if (signed) text = signed[1]
    // Drop the quote marks only when one pair wraps the whole line; dialogue keeps its own.
    const wrapped = text.match(/^(?:["“]([^"“”]+)["”]|['‘](.+)['’])$/)
    const inner = wrapped?.[1] ?? wrapped?.[2]
    if (inner && !/['’] | ['‘]/.test(inner)) text = inner.trim()
    if (text.length < MIN_CHARS || text.length > MAX_CHARS || /https?:|\[\[/.test(text)) continue
    const source =
      signed?.[2].trim() ?? headings.filter((h) => h && h.toLowerCase() !== "random").join(", ")
    quotes.push({ text, source })
  }
  return quotes
}
