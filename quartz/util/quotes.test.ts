import fs from "node:fs"
import test from "node:test"
import assert from "node:assert"
import { fitsLanding, parseQuotes } from "./quotes"

test("parseQuotes reads one quote per block, with its lines and its source", () => {
  const quotes = parseQuotes(
    [
      "An introduction.",
      "%%",
      "## Author",
      "> An example in the hidden help.",
      "%%",
      "## Dostoyevsky",
      "",
      "### The Idiot",
      "",
      '> "punish the heart, spare the beard"',
      "",
      "> '*What is hell?' I argue thus: 'The suffering of no longer being able to love'*",
      "## Shakespeare",
      "### Romeo and Juliet",
      '> "In love?"',
      '> "Out-"',
      "",
      "## Random",
      "",
      "> *The righteous man shall depart, but his light remains*",
      "",
      "> First verse,",
      "> second line.",
      ">",
      "> Second verse - a line with a dash",
      "",
      '> "To love and win is the best thing."',
      "> — William Makepeace Thackeray",
    ].join("\n"),
  )
  assert.deepStrictEqual(quotes, [
    { text: "punish the heart, spare the beard", source: "Dostoyevsky, The Idiot" },
    {
      text: "'What is hell?' I argue thus: 'The suffering of no longer being able to love'",
      source: "Dostoyevsky, The Idiot",
    },
    { text: '"In love?"\n"Out-"', source: "Shakespeare, Romeo and Juliet" },
    { text: "The righteous man shall depart, but his light remains", source: "" },
    {
      text: "First verse,\nsecond line.\n\nSecond verse - a line with a dash",
      source: "",
    },
    { text: "To love and win is the best thing.", source: "William Makepeace Thackeray" },
  ])
})

test("fitsLanding skips what is too short, too long or has a link", () => {
  const fits = (text: string) => fitsLanding({ text, source: "" })
  assert.ok(fits("punish the heart, spare the beard"))
  assert.ok(!fits("too short"))
  assert.ok(!fits("long ".repeat(60)))
  assert.ok(!fits("a quote that links to [[Another Note]]"))
})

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

test("content/Quotes.md keeps to its format, and every quote in it is read", () => {
  const note = fs.readFileSync("content/Quotes.md", "utf8")
  // The comment is blanked, not cut, so that line numbers stay right.
  const lines = note.replace(/%%[\s\S]*?%%/g, (c) => c.replace(/[^\n]/g, "")).split(/\r?\n/)
  const first = lines.findIndex((line) => line.startsWith("## "))
  const mistakes = lines.flatMap((line, i) => {
    const wrong = i >= first && mistake(line)
    return wrong ? [`line ${i + 1}: ${wrong}: ${line.slice(0, 60)}`] : []
  })
  assert.deepStrictEqual(mistakes, [], `Fix these lines of Quotes.md:\n${mistakes.join("\n")}`)

  const letters = (text: string) => text.replace(/[^\p{L}\p{M}\p{N}]/gu, "")
  const quoted = lines.filter((line) => line.startsWith(">")).join("")
  const quotes = parseQuotes(note)
  assert.ok(quotes.length > 0)
  assert.strictEqual(
    quotes
      .map(({ text, source }) => letters(text) + (quoted.includes(`— ${source}`) ? source : ""))
      .map(letters)
      .join(""),
    letters(quoted),
  )
})
