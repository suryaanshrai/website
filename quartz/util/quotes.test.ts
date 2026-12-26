import test from "node:test"
import assert from "node:assert"
import { parseQuotes } from "./quotes"

test("parseQuotes reads bullets, names the source and skips what does not fit", () => {
  const quotes = parseQuotes(
    [
      "## Dostoyevsky, ",
      "### The Idiot,",
      '- "punish the heart, spare the beard and mind"',
      "- too short",
      "## Shakespeare, Romeo and Juliet-",
      ' - "In love?" "Out-" "Of love?" "Out of her favor."',
      "## Random",
      "- *The righteous man shall depart, but his light remains*",
      '- "To love and win is the best thing." - W. M. Thackeray, Pendennis',
      "- That is a mediocre man who is desperate - and not a name",
      "## Dostoyevsky",
      "- '*What is hell?' I argue thus: 'The suffering of no longer being able to love'*",
      `- ${"long ".repeat(60)}`,
    ].join("\n"),
  )
  assert.deepStrictEqual(quotes, [
    { text: "punish the heart, spare the beard and mind", source: "Dostoyevsky, The Idiot" },
    {
      text: '"In love?" "Out-" "Of love?" "Out of her favor."',
      source: "Shakespeare, Romeo and Juliet",
    },
    { text: "The righteous man shall depart, but his light remains", source: "" },
    { text: "To love and win is the best thing.", source: "W. M. Thackeray, Pendennis" },
    { text: "That is a mediocre man who is desperate - and not a name", source: "" },
    {
      text: "'What is hell?' I argue thus: 'The suffering of no longer being able to love'",
      source: "Dostoyevsky",
    },
  ])
})
