import test from "node:test"
import assert from "node:assert"
import { chunks, decide, speakable } from "./narrate"

test("speakable keeps the prose and drops what cannot be read out", () => {
  const text = speakable(
    [
      "## A *heading* 🎉",
      "[![](https://a.b/x_y)](https://a.b)",
      "Read [the post](https://a.b) and [[Page|this page]] on snake_case, **now**.",
      "```js",
      "const hidden = 1",
      "```",
      "| a | b |",
      "> [!note] Mind this",
      "- one<br>",
    ].join("\n"),
  )
  assert.equal(
    text.replace(/\n+/g, "\n"),
    "A heading\nRead the post and this page on snake_case, now.\nMind this\none",
  )
})

test("chunks loses nothing and respects the size", () => {
  const text = `${"A sentence here. ".repeat(20)}\n\nShort one.`
  const parts = chunks(text, 100)
  assert.ok(parts.every((p) => p.length <= 100))
  assert.equal(parts.join(" ").replace(/\s+/g, " "), text.replace(/\s+/g, " "))
})

test("decide narrates new and edited pages only, and other voices on request", () => {
  const old = { hash: "a", voice: "chatterbox" }
  assert.equal(decide(undefined, "a", false, false), "narrate")
  assert.equal(decide(undefined, "a", true, false), "keep")
  assert.equal(decide(old, "a", true, false), "keep")
  assert.equal(decide(old, "b", true, false), "narrate")
  assert.equal(decide(old, "a", true, true), "narrate")
  assert.equal(decide({ hash: "a", voice: "en-in-storyteller-2" }, "a", true, true), "keep")
})
