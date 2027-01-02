import test from "node:test"
import assert from "node:assert"
import { fitsLanding, parseQuotes, quoteMistakes } from "./quotes"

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

test("a quote that breaks the format is reported with its line, and left out", () => {
  const note = [
    "An introduction.",
    "%%",
    "- hidden help",
    "%%",
    "## Random",
    "",
    "> A good quote.",
    "",
    "- an old bullet",
    "",
    "> A quote with a short dash",
    "> - Someone",
    "",
    "> A quote with a line",
    "that lost its mark",
    "",
    "> Another good quote.",
  ].join("\n")
  assert.deepStrictEqual(
    quoteMistakes(note).map(({ line }) => line),
    [9, 12, 15],
  )
  assert.deepStrictEqual(
    parseQuotes(note).map(({ text }) => text),
    ["A good quote.", "Another good quote."],
  )
})
