export interface Quote {
  text: string
  source: string
}

const MIN_CHARS = 25
const MAX_CHARS = 200

/** The lines of the note. Its comment is blanked, not cut, so that line numbers stay right. */
const linesOf = (markdown: string) =>
  markdown.replace(/%%[\s\S]*?%%/g, (c) => c.replace(/[^\n]/g, "")).split(/\r?\n/)

/** What is wrong with a line of the note, if anything. */
function mistake(line: string): string | undefined {
  if (line === "") return
  if (line.startsWith("#")) {
    if (/^#{2,4} .*[^\s,:-]$/.test(line)) return
    return 'a heading is "## Author" or "### Work", with no comma or dash at its end'
  }
  if (!/^>( \S|$)/.test(line)) return 'every line of a quote starts with "> "'
  if (/^> [-–]/.test(line)) return 'a name is written "> — Name", with the long dash'
}

/** The lines of Quotes.md that break its format, from the first author on. */
export function quoteMistakes(markdown: string): { line: number; message: string }[] {
  const lines = linesOf(markdown)
  const first = lines.findIndex((line) => line.startsWith("## "))
  return lines.flatMap((line, i) => {
    const wrong = first >= 0 && i >= first && mistake(line)
    return wrong ? [{ line: i + 1, message: `${wrong}: ${line.slice(0, 60)}` }] : []
  })
}

/**
 * Reads every quote of Quotes.md, whose format is described in the comment at its top: one `>`
 * block per quote. Its source is the name on a last line `> — Name`, else the headings above
 * it, else empty. A quote that breaks the format is left out.
 */
export function parseQuotes(markdown: string): Quote[] {
  const quotes: Quote[] = []
  const headings: string[] = []
  let block: string[] = []
  let broken = false
  for (const line of [...linesOf(markdown), ""]) {
    const quoted = line.match(/^>(.*)$/)
    if (quoted) {
      broken ||= Boolean(mistake(line))
      block.push(quoted[1].trim())
      continue
    }
    if (block.length) {
      broken ||= line !== "" && !line.startsWith("#") // loose text that belongs to the quote
      const name = block.length > 1 && block.at(-1)!.match(/^—\s*(.+)$/)?.[1]
      if (name) block.pop()
      let text = block.join("\n").replace(/[*_]+/g, "").trim()
      // Drop the quote marks only when one pair wraps the whole quote; dialogue keeps its own.
      const wrapped = text.match(/^(?:["“]([^"“”]+)["”]|['‘](.+)['’])$/)
      const inner = wrapped?.[1] ?? wrapped?.[2]
      if (inner && !/['’] | ['‘]/.test(inner)) text = inner.trim()
      const source = name || headings.filter((h) => h && h.toLowerCase() !== "random").join(", ")
      if (text && !broken) quotes.push({ text, source })
      block = []
      broken = false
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
