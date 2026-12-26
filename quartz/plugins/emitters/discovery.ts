import { Element, Root } from "hast"
import fs from "fs/promises"
import { render } from "preact-render-to-string"
import { visit } from "unist-util-visit"
import { clone } from "../../util/clone"
import { escapeHTML } from "../../util/escape"
import { htmlToJsx } from "../../util/jsx"
import { FilePath, FullSlug, joinSegments, transformLink } from "../../util/path"
import {
  PERSON,
  encodeParens,
  isIndexable,
  isNote,
  lastModified,
  markdownUrl,
  newestFirst,
  pageDescription,
  pageUrl,
  plainTitle,
  publishedSlugs,
  unlinkUnpublished,
  writtenDates,
} from "../../util/seo"
import { QuartzEmitterPlugin } from "../types"
import { ProcessedContent, QuartzPluginData } from "../vfile"
import { write } from "./helpers"

const FEED_ITEMS = 20

// The documented crawlers of the search engines and AI tools. All of them may read the site by
// default; naming them makes the answer explicit. Remove a line and give that name its own
// "Disallow: /" group to opt out (GPTBot, ClaudeBot, Google-Extended and Applebot-Extended are
// the ones used for training models).
const CRAWLERS = [
  "Googlebot",
  "Google-Extended",
  "Bingbot",
  "Applebot",
  "Applebot-Extended",
  "DuckDuckBot",
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "Claude-SearchBot",
  "Claude-User",
  "ClaudeBot",
  "PerplexityBot",
  "Perplexity-User",
]

export function robotsTxt(baseUrl: string): string {
  return [
    "User-agent: *",
    "Allow: /",
    "",
    ...CRAWLERS.map((name) => `User-agent: ${name}`),
    "Allow: /",
    "",
    `Sitemap: https://${joinSegments(baseUrl, "sitemap.xml")}`,
    "",
  ].join("\n")
}

export function sitemapXml(pages: QuartzPluginData[], baseUrl: string): string {
  const urls = pages
    .filter((p) => isIndexable(p, pages))
    .map((p) => {
      const day = lastModified(p, pages)
      return `  <url><loc>${escapeHTML(pageUrl(baseUrl, p.slug!))}</loc>${day ? `<lastmod>${day}</lastmod>` : ""}</url>`
    })
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`
}

/** The note's HTML with every address made absolute, since a feed reader is not on this site. */
function feedHtml(tree: Root, data: QuartzPluginData, published: Set<string>, baseUrl: string) {
  const root = clone(tree) as Root
  unlinkUnpublished(root, published)
  const page = pageUrl(baseUrl, data.slug!)
  visit(root, "element", (node: Element, i, parent) => {
    // The "copy link" mark after a heading.
    if (node.properties?.role === "anchor") {
      parent!.children.splice(i!, 1)
      return i
    }
    for (const name of ["href", "src"]) {
      const value = node.properties?.[name]
      if (typeof value === "string" && URL.canParse(value, page)) {
        node.properties[name] = new URL(value, page).href
      }
    }
  })
  // "]]>" would end the CDATA section, and XML has no place for control characters.
  return render(htmlToJsx(data.filePath as FilePath, root)!)
    .replaceAll("]]>", "]]]]><![CDATA[>")
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
}

export function rssXml(content: ProcessedContent[], baseUrl: string): string {
  const pages = content.map(([, file]) => file.data)
  const published = publishedSlugs(pages)
  const items = content
    .filter(
      ([, { data }]) => isNote(data) && isIndexable(data, pages) && writtenDates(data).published,
    )
    .sort(([, a], [, b]) => newestFirst(a.data, b.data))
    .slice(0, FEED_ITEMS)
    .map(([tree, { data }]) => {
      const url = escapeHTML(pageUrl(baseUrl, data.slug!))
      return `    <item>
      <title>${escapeHTML(plainTitle(data))}</title>
      <link>${url}</link>
      <guid>${url}</guid>
      <pubDate>${new Date(writtenDates(data).published!).toUTCString()}</pubDate>
      <description>${escapeHTML(pageDescription(data, pages))}</description>
      <content:encoded><![CDATA[${feedHtml(tree, data, published, baseUrl)}]]></content:encoded>
    </item>`
    })
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:content="http://purl.org/rss/1.0/modules/content/">
  <channel>
    <title>${PERSON.name}</title>
    <link>https://${baseUrl}/</link>
    <atom:link href="https://${baseUrl}/index.xml" rel="self" type="application/rss+xml" />
    <description>Writing, projects and poetry by ${PERSON.name}</description>
${items.join("\n")}
  </channel>
</rss>
`
}

export function llmsTxt(pages: QuartzPluginData[], baseUrl: string): string {
  const notes = pages.filter((p) => isNote(p) && isIndexable(p, pages)).sort(newestFirst)
  const list = (title: string, keep: (p: QuartzPluginData) => boolean) => {
    const lines = notes.filter(keep).map((p) => {
      const name = plainTitle(p).replace(/[[\]]/g, "")
      return `- [${name}](${markdownUrl(baseUrl, p.slug!)}): ${pageDescription(p, pages)}`
    })
    return lines.length > 0 ? [`## ${title}`, "", ...lines, ""] : []
  }
  const under = (section: string) => (p: QuartzPluginData) => p.slug!.startsWith(`${section}/`)
  const isTech = (p: QuartzPluginData) => p.frontmatter?.tags?.includes("tech") ?? false
  return [
    `# ${PERSON.name}`,
    "",
    `> ${PERSON.jobTitle} at ${PERSON.employer}, ${PERSON.city}, India, working on ${PERSON.work}. This is his personal site: side projects, engineering write-ups, essays, poetry, and notes on books, games and films.`,
    "",
    `- Website: https://${baseUrl}/`,
    `- Email: ${PERSON.email}`,
    ...PERSON.profiles.map((url) => `- Profile: ${url}`),
    `- Résumé, on request: ${PERSON.resume}`,
    "",
    "Links below go to Markdown copies. Remove `.md` for the page itself, which is the address to cite.",
    "",
    ...list("Projects", under("projects")),
    ...list("Engineering writing", (p) => under("blogs")(p) && isTech(p)),
    ...list("Other writing", (p) => under("blogs")(p) && !isTech(p)),
    ...list("Poetry", under("poetry")),
    // The llms.txt proposal: a section called "Optional" can be skipped for a shorter context.
    ...list("Optional", under("entertainment")),
  ].join("\n")
}

/** Obsidian's own syntax, turned into Markdown any reader knows. Code is left as it is. */
export function noteMarkdown(
  source: string,
  data: QuartzPluginData,
  pages: QuartzPluginData[],
  allSlugs: FullSlug[],
  baseUrl: string,
): string {
  const published = publishedSlugs(pages)
  const page = pageUrl(baseUrl, data.slug!)
  const resolve = (target: string) =>
    new URL(transformLink(data.slug!, target, { strategy: "shortest", allSlugs }), page)
  const isPublished = (url: URL) => {
    const slug = decodeURIComponent(url.pathname).replace(/^\//, "")
    return published.has(slug) || published.has(`${slug}index`) || published.has(`${slug}/index`)
  }

  const body = source
    .replace(/^\uFEFF?---\r?\n[\s\S]*?\r?\n---\r?\n?/, "")
    .replaceAll("\r\n", "\n")
    .replace(
      /(```[\s\S]*?```|`[^`\n]*`)|%%[\s\S]*?%%|(!?)\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g,
      (_, code, embed, target, alias) => {
        if (code) return code
        if (!target) return "" // an Obsidian comment
        const url = resolve(target.trim())
        const isFile = /\.\w{2,5}$/.test(target)
        const text = alias?.trim() || (isFile ? "" : target.trim())
        if (embed && isFile) return `![${text}](${encodeParens(url.href)})`
        return isPublished(url) ? `[${text}](${encodeParens(url.href)})` : text
      },
    )
    .trim()

  const { published: day } = writtenDates(data)
  return [
    `# ${plainTitle(data)}`,
    "",
    `By ${PERSON.name}${day ? `, ${day}` : ""}. Source: ${page}`,
    "",
    body,
    "",
  ].join("\n")
}

/** robots.txt, sitemap.xml, the RSS feed, llms.txt and a Markdown copy of every indexed note. */
export const Discovery: QuartzEmitterPlugin = () => ({
  name: "Discovery",
  async *emit(ctx, content) {
    const { baseUrl } = ctx.cfg.configuration
    if (!baseUrl) return
    const pages = content.map(([, file]) => file.data)
    const root = (name: string, ext: `.${string}`, text: string) =>
      write({ ctx, slug: name as FullSlug, ext, content: text })

    yield root("robots", ".txt", robotsTxt(baseUrl))
    yield root("sitemap", ".xml", sitemapXml(pages, baseUrl))
    yield root("index", ".xml", rssXml(content, baseUrl))
    yield root("llms", ".txt", llmsTxt(pages, baseUrl))
    for (const page of pages) {
      if (!isNote(page) || !isIndexable(page, pages)) continue
      const source = await fs.readFile(page.filePath!, "utf8")
      const text = noteMarkdown(source, page, pages, ctx.allSlugs, baseUrl)
      yield write({ ctx, slug: page.slug!, ext: ".md", content: text })
    }
  },
})
