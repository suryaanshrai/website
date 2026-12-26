import assert from "node:assert"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import test, { after, before, describe } from "node:test"
import type { Element, Root } from "hast"
import { fromHtml } from "hast-util-from-html"
import { visit } from "unist-util-visit"

// A real build with the real configuration, over a few made-up notes. The owner's own notes are
// left out on purpose: a sentence he edits must never be able to stop a deploy.
const words = (n: number) => "Plain words that fill the note. ".repeat(Math.ceil(n / 6))
const NOTES: Record<string, string> = {
  "index.md": `---\ntitle: Home\ndescription: The home page.\n---\nWelcome.`,
  "Contact.md": `---\ntitle: Contact\ndescription: Ways to write.\n---\nMail.`,
  "About me.md": `---\ntitle: About me\ndraft: "true"\n---\nNot ready. [[Post one]]`,
  "Blogs/index.md": `---\ntitle: 👨‍💻Blogs\ndescription:\n---\n✍️ ➡️ ✨`,
  "Blogs/Post one.md": `---
aliases: [Old name]
title: 'Tom & Jerry </script><b>"quoted"</b>'
description:
date: 2025-03-09
tags: [tech]
---
# A heading that is not the description

The opening line of the post, which says what the whole post is about. ${words(60)}

See [[About me|the draft]], [[Cube|the cube]], [[Blogs/index|all posts]] and \`[[not a link]]\`.

%%a private comment%%

![[photo.png]]
`,
  "Blogs/photo.png": "",
  "Blogs/Secret.md": `---\ntitle: Locked\npassword: swordfish\ndate: 2025-04-01\n---\nThe hidden words. ${words(60)}`,
  "Blogs/Post two.md": `---\ntitle:\ndescription: Written by hand.\ndate: 2025-05-01\n---\n${words(60)}`,
  "Projects/index.md": `---\ntitle: ⚙️Projects\n---\n`,
  "Projects/(Odd) Cube.md": `---\ntitle: ❌ ⭕ ❌\ndate: 2024-01-02\n---\nThe code is [here](https://github.com/suryaanshrai/cube_solver/blob/master/a.py). ${words(60)}`,
  "Projects/Cube.md": `---\ntitle:\ndate: 2024-01-01\n---\nA cube, after [[Old name|the first post]]. ${words(60)}`,
  "Poetry/कविता.md": `---\ntitle: कविता\ndate: 2024-02-02\n---\nथोड़ा सुधरा हूं\n\nथोड़ा बिगड़ा हूं`,
  "Entertainment/Games/Empty.md": `---\ntitle:\ndate: 2025-06-01\n---\n`,
}

let dir: string
let out: string
const read = (file: string) => fs.readFileSync(path.join(out, file), "utf8")

interface Page {
  title: string
  meta: Record<string, string>
  links: Record<string, string>
  hrefs: string[]
  lang: string
  schema: any[]
  text: string
}

function page(file: string): Page {
  const tree = fromHtml(read(file)) as Root
  const result: Page = { title: "", meta: {}, links: {}, hrefs: [], lang: "", schema: [], text: "" }
  const textOf = (node: any): string =>
    node.value ?? (node.children ?? []).map((c: any) => textOf(c)).join("")
  visit(tree, "element", (node: Element) => {
    const p = node.properties as Record<string, any>
    const rel = [p.rel ?? []].flat().join(" ")
    if (node.tagName === "html") result.lang = p.lang
    if (node.tagName === "title") result.title ||= textOf(node)
    if (node.tagName === "meta") result.meta[p.property ?? p.name] = p.content
    if (node.tagName === "link") result.links[p.type ? `${rel} ${p.type}` : rel] = p.href
    if (node.tagName === "a" && p.href !== undefined) result.hrefs.push(p.href)
    if (node.tagName === "main") result.text = textOf(node)
    if (p.type === "application/ld+json") {
      const data = JSON.parse(textOf(node))
      assert.equal(data["@context"], "https://schema.org")
      result.schema.push(...data["@graph"])
    }
  })
  return result
}
const ofType = (p: Page, type: string) => p.schema.find((s) => s["@type"] === type)

/** Every page except the redirects left behind by aliases. */
const allPages = () =>
  fs
    .globSync("**/*.html", { cwd: out })
    .filter((f) => !read(f).includes('http-equiv="refresh"'))
    .map((f) => page(f))

/** Enough of an XML parser to notice an unescaped character or an unclosed tag. */
function assertXml(xml: string) {
  const open: string[] = []
  const body = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, "").replace(/<\?xml[^>]*\?>/, "")
  for (const [, closing, name, , self] of body.matchAll(/<(\/?)([\w:]+)([^<>]*?)(\/?)>/g)) {
    if (closing) assert.equal(open.pop(), name)
    else if (!self) open.push(name!)
  }
  assert.deepEqual(open, [])
  const text = body.replace(/<\/?[\w:]+[^<>]*>/g, "")
  assert.doesNotMatch(text, /[<>]|&(?!(amp|lt|gt|quot|#\d+);)/)
}

describe("what search engines and AI tools get", () => {
  before(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "discovery-"))
    out = path.join(dir, "public")
    for (const [name, text] of Object.entries(NOTES)) {
      const file = path.join(dir, "content", name)
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file, text)
    }
    const cli = path.resolve("quartz/bootstrap-cli.mjs")
    execFileSync(process.execPath, [cli, "build", "-d", path.join(dir, "content"), "-o", out], {
      stdio: ["ignore", "ignore", "inherit"],
    })
  })
  after(() => fs.rmSync(dir, { recursive: true, force: true }))

  test("every page has its own title and description, with the author's name", () => {
    const pages = allPages()
    assert.ok(pages.length >= 12)
    for (const p of pages) {
      assert.match(p.title, /Suryaansh Rai/)
      assert.match(p.meta.description!, /[\p{L}]{2}/u)
      assert.doesNotMatch(p.meta.description!, /No description/)
    }
    assert.equal(new Set(pages.map((p) => p.title)).size, pages.length)
    assert.equal(new Set(pages.map((p) => p.meta.description)).size, pages.length)
  })

  test("a missing description comes from the first paragraph; a written one is kept", () => {
    const one = page("blogs/post-one.html").meta
    assert.match(one.description!, /^The opening line of the post, which says/)
    assert.ok(one.description!.length <= 160)
    assert.equal(one["og:description"], one.description)
    assert.equal(page("blogs/post-two.html").meta.description, "Written by hand.")
    assert.match(page("blogs/index.html").meta.description!, /^Blogs: 2 notes by .*Post two/)
  })

  test("a title made of emoji is shown as written and named in words for search", () => {
    const p = page("projects/(odd)-cube.html")
    assert.equal(p.title, "(Odd) Cube | Suryaansh Rai")
    assert.match(p.text, /❌ ⭕ ❌/)
  })

  test("pages worth finding have a canonical address; the rest ask not to be indexed", () => {
    const canonical = (f: string) => page(f).links.canonical
    assert.equal(canonical("index.html"), "https://suryaansh.dev/")
    assert.equal(canonical("blogs/index.html"), "https://suryaansh.dev/blogs/")
    assert.equal(canonical("blogs/post-one.html"), "https://suryaansh.dev/blogs/post-one")
    assert.doesNotMatch(page("index.html").meta.robots!, /noindex/)
    // A poem is short on purpose and stays.
    assert.doesNotMatch(page("poetry/कविता.html").meta.robots!, /noindex/)
    for (const file of ["404.html", "tags/tech.html", "entertainment/games/empty.html"]) {
      const p = page(file)
      assert.equal(p.meta.robots, "noindex", file)
      assert.equal(p.links.canonical, undefined, file)
      assert.deepEqual(p.schema, [], file)
    }
  })

  test("structured data has what Google's documentation asks for", () => {
    const home = page("index.html")
    const person = ofType(home, "ProfilePage").mainEntity
    assert.equal(person.name, "Suryaansh Rai")
    assert.ok(person.sameAs.length >= 2)
    // Everything claimed must be readable on the page as well.
    for (const claim of [person.jobTitle, person.worksFor.name, person.address.addressLocality]) {
      assert.ok(home.text.toLowerCase().includes(claim.toLowerCase()), claim)
    }
    assert.equal(ofType(home, "WebSite").url, "https://suryaansh.dev/")

    const post = page("blogs/post-one.html")
    const article = ofType(post, "BlogPosting")
    assert.equal(article.headline, `Tom & Jerry </script><b>"quoted"</b>`)
    assert.equal(article.datePublished, "2025-03-09")
    assert.equal(article.author["@id"], person["@id"])
    assert.equal(article.url, post.links.canonical)
    assert.equal(post.meta["og:type"], "article")

    const trail = ofType(post, "BreadcrumbList").itemListElement
    assert.deepEqual(trail.map((t: any) => [t.position, t.name, t.item]).slice(0, 2), [
      [1, "Home", "https://suryaansh.dev/"],
      [2, "Blogs", "https://suryaansh.dev/blogs/"],
    ])
    assert.equal(
      ofType(page("projects/(odd)-cube.html"), "BlogPosting").about.codeRepository,
      "https://github.com/suryaanshrai/cube_solver",
    )
    assert.equal(ofType(page("poetry/कविता.html"), "CreativeWork").inLanguage, "hi")
  })

  test("a Hindi page says so, and its preview picture is not one of empty boxes", () => {
    const p = page("poetry/कविता.html")
    assert.equal(p.lang, "hi")
    assert.equal(p.meta["og:image"], "https://suryaansh.dev/static/og-image.png")
    assert.equal(page("blogs/post-one.html").lang, "en")
  })

  test("no page links to an unpublished note", () => {
    for (const file of ["index.html", "404.html", "blogs/post-one.html"]) {
      assert.deepEqual(
        page(file).hrefs.filter((h) => h.includes("about-me")),
        [],
        file,
      )
    }
    const post = page("blogs/post-one.html")
    assert.match(post.text, /See the draft, the cube/)
    assert.ok(post.hrefs.some((h) => h.endsWith("projects/cube")))
    // A former name of a note redirects, so a link to it is left alone.
    assert.ok(page("projects/cube.html").hrefs.some((h) => h.includes("old-name")))
  })

  test("a post says who wrote it and leads to the projects, the résumé and the contact page", () => {
    const { hrefs, text } = page("blogs/post-one.html")
    assert.match(text, /Written by Suryaansh Rai/)
    for (const end of ["/projects/", "https://resume.suryaansh.dev/", "/contact"]) {
      assert.ok(
        hrefs.some((h) => h.endsWith(end)),
        end,
      )
    }
    assert.doesNotMatch(page("poetry/कविता.html").text, /Written by/)
  })

  test("a locked note is not given away by any of the files", () => {
    assert.ok(!fs.existsSync(path.join(out, "blogs/secret.md")))
    assert.equal(page("blogs/secret.html").meta.robots, "noindex")
    for (const file of ["index.xml", "llms.txt", "sitemap.xml", "blogs/secret.html"]) {
      assert.doesNotMatch(read(file), /hidden words|swordfish/, file)
    }
    assert.doesNotMatch(read("index.xml") + read("llms.txt") + read("sitemap.xml"), /secret|Locked/)
  })

  test("robots.txt lets everyone in and names the sitemap", () => {
    const robots = read("robots.txt")
    assert.match(robots, /^User-agent: \*\nAllow: \/\n/)
    assert.doesNotMatch(robots, /Disallow/)
    for (const bot of [
      "Googlebot",
      "Bingbot",
      "OAI-SearchBot",
      "Claude-SearchBot",
      "PerplexityBot",
    ])
      assert.match(robots, new RegExp(`^User-agent: ${bot}$`, "m"))
    assert.match(robots, /^Sitemap: https:\/\/suryaansh\.dev\/sitemap\.xml$/m)
  })

  test("the sitemap lists exactly the pages that may be indexed, with the dates he wrote", () => {
    const xml = read("sitemap.xml")
    assertXml(xml)
    const listed = [...xml.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort()
    const canonicals = allPages()
      .map((p) => p.links.canonical)
      .filter(Boolean)
      .sort()
    assert.deepEqual(listed, canonicals)
    assert.match(xml, /blogs\/post-one<\/loc><lastmod>2025-03-09</)
    assert.match(xml, /blogs\/<\/loc><lastmod>2025-05-01</)
    // Without a date from the author there is none, rather than the day of the build.
    assert.match(xml, /poetry\/%E0[^<]*<\/loc><lastmod>2024-02-02</)
    assert.doesNotMatch(xml, new RegExp(`<lastmod>${new Date().getFullYear()}-`))
  })

  test("the feed holds whole posts, newest first, and no lists or empty notes", () => {
    const xml = read("index.xml")
    assertXml(xml)
    const titles = [...xml.matchAll(/<item>\s*<title>(.*?)<\/title>/g)].map((m) => m[1])
    assert.equal(titles[0], "Post two")
    assert.equal(titles.length, 5)
    assert.ok(titles[1]!.startsWith("Tom &amp; Jerry &lt;/script&gt;"))
    const post = xml.split("<item>")[2]!
    assert.match(post, /<content:encoded><!\[CDATA\[[\s\S]*Plain words that fill the note/)
    assert.match(post, /href="https:\/\/suryaansh\.dev\/projects\/cube"/)
    assert.doesNotMatch(post, /(href|src)="(?!https?:)/)
    assert.doesNotMatch(post, /private comment/)
  })

  test("llms.txt follows its format, and every copy it links to exists", () => {
    const text = read("llms.txt")
    assert.match(text, /^# Suryaansh Rai\n\n> .+\n/)
    assert.doesNotMatch(text, /Empty|About me/)
    const links = [...text.matchAll(/^- \[.+?\]\((\S+?)\): .+$/gm)].map((m) => m[1]!)
    assert.equal(links.length, 5)
    for (const link of links) {
      const file = decodeURIComponent(new URL(link).pathname)
      assert.ok(fs.existsSync(path.join(out, file)), link)
    }
    assert.ok(links.includes(page("blogs/post-one.html").links["alternate text/markdown"]!))
  })

  test("a Markdown copy is plain Markdown with full addresses", () => {
    const text = read("blogs/post-one.md")
    assert.match(text, /^# Tom & Jerry .*\n\nBy Suryaansh Rai, 2025-03-09\. Source: https:\/\/sury/)
    assert.match(text, /See the draft, \[the cube\]\(https:\/\/suryaansh\.dev\/projects\/cube\)/)
    assert.match(text, /\[all posts\]\(https:\/\/suryaansh\.dev\/blogs\/\)/)
    assert.match(text, /`\[\[not a link\]\]`/)
    assert.match(text, /!\[\]\(https:\/\/suryaansh\.dev\/blogs\/photo\.png\)/)
    assert.doesNotMatch(text, /private comment|^date:/m)
    assert.ok(!fs.existsSync(path.join(out, "about-me.md")))
  })
})
