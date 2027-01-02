import test, { beforeEach } from "node:test"
import assert from "node:assert"
import { Fragment, h } from "preact"
import { render } from "preact-render-to-string"
import { Markdown } from "../chat-widget/src/markdown"
import { getState, resetChat, set } from "../chat-widget/src/store"
import { send } from "../chat-widget/src/stream"

// tsx compiles the widget's JSX to React.createElement, as its own tsconfig does not apply here.
Object.assign(globalThis, { React: { createElement: h, Fragment } })

const draw = (text: string, links: boolean) =>
  render(h(Markdown as never, { text, links, cite: () => null } as never))

test("model output cannot add markup, images or odd links", () => {
  const html = draw(
    "<img src=x onerror=alert(1)> <script>alert(1)</script> ![p](https://evil.example/p.png) [x](javascript:alert(1))",
    true,
  )
  assert.doesNotMatch(html, /<(img|script)/)
  assert.doesNotMatch(html, /href="javascript/)
})

test("links work only once the server has checked them", () => {
  const text = "See [the post](https://suryaansh.dev/blogs/never-quit)."
  assert.match(draw(text, true), /<a href="https:\/\/suryaansh\.dev\/blogs\/never-quit"/)
  assert.doesNotMatch(draw(text, false), /<a |https:/)
  assert.match(draw(text, false), /See the post\./)
})

const reply = (...events: object[]) => {
  globalThis.fetch = async () =>
    new Response(events.map((e) => `data: ${JSON.stringify(e)}\n\n`).join(""))
}

beforeEach(() => {
  resetChat()
  set({ usePage: false })
})

test("a finished answer replaces the streamed text", async () => {
  reply(
    { type: "token", content: "raw" },
    { type: "done", answer: "checked", citations: [], behavior: "answer" },
  )
  await send("hi")
  const bot = getState().messages[1]
  assert.deepStrictEqual([bot.text, bot.error, getState().busy], ["checked", undefined, false])
})

test("a stream that breaks off is shown as an error", async () => {
  for (const events of [[], [{ type: "token", content: "He built" }]]) {
    resetChat()
    reply(...events)
    await send("hi")
    const bot = getState().messages[1]
    assert.ok(bot.error && bot.done && bot.text.includes("contact@suryaansh.dev"))
  }
})

test("an error of the bot keeps its own text", async () => {
  reply({ type: "error", content: "Something went wrong on my side." })
  await send("hi")
  assert.strictEqual(getState().messages[1].text, "Something went wrong on my side.")
})

test("session ids are long, random and accepted by the server", () => {
  const first = getState().sessionId
  resetChat()
  assert.match(first, /^web-[0-9a-f]{32}$/)
  assert.notStrictEqual(first, getState().sessionId)
})
