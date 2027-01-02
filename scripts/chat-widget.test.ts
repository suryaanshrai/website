import test, { beforeEach } from "node:test"
import assert from "node:assert"
import { Fragment, h } from "preact"
import { render } from "preact-render-to-string"
import { Markdown } from "../chat-widget/src/markdown"
import { getState, resetChat, set } from "../chat-widget/src/store"
import { currentPage, send, sendResume } from "../chat-widget/src/stream"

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

test("an address with parentheses stays whole", () => {
  const html = draw("See [a](https://github.com/a/(b)/c), then [b](https://github.com/a(b).", true)
  assert.match(html, /<a href="https:\/\/github\.com\/a\/\(b\)\/c"[^>]*>a<\/a>, then/)
  assert.match(html, /<a href="https:\/\/github\.com\/a\(b"[^>]*>b<\/a>\./)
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
    set({ usePage: false })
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

test("a message the server cannot read is not called an outage", async () => {
  globalThis.fetch = async () => new Response("{}", { status: 422 })
  await send("hi")
  const bot = getState().messages[1]
  assert.ok(bot.error && /reword/.test(bot.text) && !/server/.test(bot.text))
})

test("a selection cut inside an emoji is still readable for the server", async () => {
  let sent = { selection: "" }
  globalThis.fetch = async (_url, init) => {
    sent = JSON.parse(String(init?.body))
    return new Response("{}", { status: 500 })
  }
  set({ selection: "good 👍".slice(0, -1) })
  await send("hi")
  assert.strictEqual(sent.selection, "good ")
})

test("too many resume requests are not blamed on the details", async () => {
  set({
    messages: [
      {
        id: "m1",
        role: "bot",
        text: "",
        steps: [],
        sources: {},
        citations: [],
        done: true,
        action: { type: "resume_confirm", fields: {} as never, state: "open" },
      },
    ],
  })
  globalThis.fetch = async () => new Response("{}", { status: 429 })
  await sendResume("m1", {} as never)
  const note = getState().messages[0].action?.note ?? ""
  assert.ok(note.includes("contact@suryaansh.dev") && !note.includes("details"))
})

test("a broken address does not stop the chat", () => {
  Object.assign(globalThis, {
    location: { pathname: "/blogs/100%" },
    document: { querySelector: () => null, title: "T" },
  })
  assert.deepStrictEqual(currentPage(), { slug: "blogs/100%", title: "T" })
  location.pathname = "/blogs/caf%C3%A9/"
  assert.strictEqual(currentPage().slug, "blogs/café")
})

test("a new chat uses the page again", () => {
  resetChat()
  assert.ok(getState().usePage)
})

test("session ids are long, random and accepted by the server", () => {
  const first = getState().sessionId
  resetChat()
  assert.match(first, /^web-[0-9a-f]{32}$/)
  assert.notStrictEqual(first, getState().sessionId)
})
