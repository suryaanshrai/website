import test from "node:test"
import assert from "node:assert"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import {
  chunks,
  decide,
  kindOf,
  MismatchError,
  narrate,
  PYTHON,
  speak,
  speakable,
  VOICES,
} from "./narrate"

test("speakable says arrows and equal signs in words", () => {
  assert.equal(speakable("Pick one -> **a == b**"), "Pick one: a equals b")
  assert.equal(
    speakable("It is at -> https://a.b/c for you"),
    "It is at the link on this page for you",
  )
})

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
      "[सुनें\n(Click here to listen)](https://a.b)",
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

test("kindOf names the kind, falls back to default and warns on unknown values", (t) => {
  const log = t.mock.method(console, "log", () => {})
  for (const kind of Object.keys(VOICES)) assert.equal(kindOf(kind, "a.md"), kind)
  for (const value of ["true", true]) assert.equal(kindOf(value, "a.md"), "default")
  for (const value of [undefined, null, "", "false", false])
    assert.equal(kindOf(value, "a.md"), undefined)
  assert.equal(log.mock.callCount(), 0)

  for (const value of ["poetry", "constructor"]) assert.equal(kindOf(value, "a.md"), "default")
  assert.equal(log.mock.callCount(), 2)
  assert.match(
    String(log.mock.calls[0].arguments[0]),
    /a\.md.*poetry.*tech, thoughts, story, story-indian, poem, poem-hindi, default/,
  )
})

test("decide narrates new and edited pages only, and other voices on request", () => {
  const old = { hash: "a", voice: "chatterbox" }
  const { voice } = VOICES.tech
  assert.equal(decide(undefined, "a", false, false, voice, 2000), "narrate")
  assert.equal(decide(undefined, "a", true, false, voice, 2000), "keep")
  assert.equal(decide(old, "a", true, false, voice, 2000), "keep")
  assert.equal(decide(old, "b", true, false, voice, 2000), "narrate")
  assert.equal(decide(old, "a", true, true, voice, 2000), "narrate")
})

test("decide re-records a changed kind only with --revoice", () => {
  const tech = { hash: "a", voice: VOICES.tech.voice }
  assert.equal(decide(tech, "a", true, true, VOICES.tech.voice, 2000), "keep")
  assert.equal(decide(tech, "a", true, false, VOICES.poem.voice, 2000), "keep")
  assert.equal(decide(tech, "a", true, true, VOICES.poem.voice, 2000), "narrate")
})

test("decide leaves very short pages alone, recorded or not", () => {
  const old = { hash: "a", voice: "chatterbox" }
  assert.equal(decide(undefined, "a", false, false, "x", 350), "short")
  assert.equal(decide(old, "b", true, true, "x", 350), "short")
  assert.equal(decide(undefined, "a", false, false, "x", 1000), "narrate")
  assert.equal(decide(undefined, "a", false, false, "x", 350, true), "narrate") // a poem
})

test("speak retries a busy server, a lost connection and a take that is cut short", async (t) => {
  const take =
    (seconds: number, status = "completed") =>
    () =>
      Response.json({
        status,
        steps: [
          {
            type: "model_output",
            content: [{ type: "audio", data: Buffer.alloc(seconds * 48_000).toString("base64") }],
          },
        ],
      })
  const replies = [
    () => new Response("busy", { status: 503 }),
    () => Promise.reject(new Error("socket closed")),
    take(2),
    take(10),
  ]
  t.mock.method(globalThis, "setTimeout", (run: () => void) => void run())
  const calls = t.mock.method(globalThis, "fetch", async () => replies.shift()!())
  assert.equal((await speak("a".repeat(150), VOICES.tech)).length, 480_000)
  assert.equal(calls.mock.callCount(), 4)

  replies.push(...Array(4).fill(take(20, "incomplete")))
  await assert.rejects(speak("a".repeat(150), VOICES.tech), /bad take: incomplete/)
})

test("narrate records a take that differs once more, and gives up on the second", async (t) => {
  const audio = Buffer.alloc(480_000).toString("base64")
  const calls = t.mock.method(globalThis, "fetch", async () =>
    Response.json({
      status: "completed",
      steps: [{ type: "model_output", content: [{ type: "audio", data: audio }] }],
    }),
  )
  const target = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "narrate-")), "a.mp3")
  await assert.rejects(
    narrate("Some text.", "tech", target, () => "extra words"),
    MismatchError,
  )
  assert.equal(calls.mock.callCount(), 2)
  assert.ok(!fs.existsSync(target))
})

test("the transcript check finds repeated, invented and missing passages, not misheard words", () => {
  const word = (i: number) => `w${i}`
  const text = Array.from({ length: 60 }, (_, i) => word(i))
  const made = Array.from({ length: 20 }, (_, i) => `made${i}`)
  const cases = [
    text,
    text.map((w, i) => (i % 9 ? w : `${w}x`)),
    [...text.slice(0, 40), ...text.slice(20)],
    [...text.slice(0, 30), ...made, ...text.slice(30)],
    [...text.slice(0, 30), ...text.slice(45)],
  ]
  const code =
    "import sys, json; sys.path.insert(0, 'scripts'); from check_narration import differences as d;" +
    "t, *c = json.loads(sys.argv[1]); print(json.dumps([len(d(t, h)) for h in c]))"
  const input = JSON.stringify([text, ...cases].map((c) => c.join(" ")))
  const found = execFileSync(PYTHON, ["-B", "-c", code, input]).toString()
  assert.deepEqual(JSON.parse(found), [0, 0, 1, 1, 1])
})
