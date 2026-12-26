import type { Element, ElementContent, Root } from "hast"
import path from "path"
import { visit } from "unist-util-visit"
import { contactLinks } from "../contactLinks"
import type { QuartzPluginData } from "../plugins/vfile"
import { escapeHTML, unescapeHTML } from "./escape"
import { FullSlug, isFolderPath, joinSegments, simplifySlug } from "./path"

/**
 * What the site tells search engines and AI tools, decided in one place: which pages are worth
 * indexing, and each page's address, title, description and structured data. The page head and the
 * discovery files (sitemap, feed, llms.txt, Markdown copies) all read it, so they cannot disagree.
 * See docs/adr/0001-discoverability.md.
 */

const PROFILES = ["github", "linkedin", "topmate"]

/** Only what the home page already says in public. Keep it in step with Landing.tsx. */
export const PERSON = {
  name: "Suryaansh Rai",
  jobTitle: "Backend Engineer",
  employer: "Wobot",
  employerUrl: "https://wobot.ai",
  city: "Gurugram",
  work: "the backend of a no-code video analytics pipeline builder",
  email: contactLinks.find((l) => l.icon === "email")!.href.replace("mailto:", ""),
  resume: contactLinks.find((l) => l.icon === "resume")!.href,
  profiles: contactLinks.filter((l) => PROFILES.includes(l.icon)).map((l) => l.href),
}

const MIN_WORDS = 50
const MAX_DESCRIPTION = 160
const hasWords = (s: string | undefined): s is string => /[\p{L}\p{N}]{2}/u.test(s ?? "")

const sectionOf = (slug: string) => slug.split("/")[0]

/** The one address a page should be known by, exactly as GitHub Pages serves it. */
export function pageUrl(baseUrl: string, slug: string): string {
  return `https://${joinSegments(baseUrl, encodeURI(simplifySlug(slug as FullSlug)))}`
}

/** Address of a note's Markdown copy. */
export function markdownUrl(baseUrl: string, slug: string): string {
  return `https://${joinSegments(baseUrl, encodeParens(encodeURI(slug)))}.md`
}

/** A closing parenthesis would end a Markdown link early. */
export const encodeParens = (url: string) => url.replaceAll("(", "%28").replaceAll(")", "%29")

/** Every address that leads to a page: the notes themselves and their aliases. */
export const publishedSlugs = (allFiles: QuartzPluginData[]) =>
  new Set<string>(
    allFiles.flatMap((f) => [f.slug!, ...((f.aliases as string[] | undefined) ?? [])]),
  )

/**
 * Tag pages repeat the folder pages, and many Entertainment notes are a title with nothing under
 * it. People can still open both; search engines are asked to skip them.
 */
export function isIndexable(data: QuartzPluginData, allFiles: QuartzPluginData[]): boolean {
  const slug = data.slug ?? ""
  if (slug === "404" || data.unlisted === true || data.encrypted === true) return false
  if (["index", "contact", "about-me"].includes(slug)) return true
  if (isFolderPath(slug)) return childNotes(slug, allFiles).length > 0
  if (!data.filePath) return false // a generated tag page
  // A poem is short on purpose.
  return sectionOf(slug) === "poetry" || wordCount(data) >= MIN_WORDS
}

function wordCount(data: QuartzPluginData): number {
  return (data.text ?? "").split(/\s+/).filter(Boolean).length
}

/** The indexable notes anywhere below a folder page, or on the whole site for the home page. */
function childNotes(folderSlug: string, allFiles: QuartzPluginData[]): QuartzPluginData[] {
  const prefix = folderSlug.slice(0, -"index".length)
  return allFiles.filter((f) => f.slug?.startsWith(prefix) && isNote(f) && isIndexable(f, allFiles))
}

/** A piece of writing, as opposed to a list of them or a contact page. */
export function isNote(data: QuartzPluginData): boolean {
  const slug = data.slug ?? ""
  return slug.includes("/") && !isFolderPath(slug) && sectionOf(slug) !== "tags"
}

/** The note's title in words: a title made only of emoji falls back to the file's name. */
export function plainTitle(data: QuartzPluginData): string {
  const title = (data.frontmatter?.title ?? "").trim()
  if (hasWords(title) || !data.filePath) return title || "Untitled"
  return path.basename(data.filePath, ".md")
}

export function pageTitle(data: QuartzPluginData): string {
  return data.slug === "index"
    ? `${PERSON.name} | ${PERSON.jobTitle}, ${PERSON.city}`
    : `${plainTitle(data)} | ${PERSON.name}`
}

export function pageDescription(data: QuartzPluginData, allFiles: QuartzPluginData[]): string {
  const own = data.frontmatter?.socialDescription ?? data.frontmatter?.description
  if (hasWords(own)) return own.trim()
  const slug = data.slug ?? ""
  if (sectionOf(slug) === "tags") {
    return slug === "tags/index"
      ? `Every tag used on the notes of ${PERSON.name}.`
      : `Notes by ${PERSON.name} tagged “${plainTitle(data)}”.`
  }
  if (isFolderPath(slug)) {
    const notes = childNotes(slug, allFiles).sort(newestFirst).map(plainTitle)
    if (notes.length > 1) {
      return clip(
        `${plainTitle(data)}: ${notes.length} notes by ${PERSON.name}, including ${notes.slice(0, 3).join("; ")}.`,
      )
    }
  }
  const opening = unescapeHTML(data.description ?? "").trim()
  return hasWords(opening) ? opening : `${plainTitle(data)}, on the site of ${PERSON.name}.`
}

/** Cuts at the end of a sentence when enough is left, otherwise at a word. */
function clip(text: string): string {
  if (text.length <= MAX_DESCRIPTION) return text
  const cut = text.slice(0, MAX_DESCRIPTION - 1)
  const sentence = Math.max(...[". ", "! ", "? "].map((end) => cut.lastIndexOf(end)))
  if (sentence >= MAX_DESCRIPTION / 2) return cut.slice(0, sentence + 1)
  return `${cut.slice(0, cut.lastIndexOf(" ")).replace(/[\s,;:–—-]+$/, "")}…`
}

const textOf = (node: Root | ElementContent): string => {
  if (node.type === "text") return node.value
  if (!("children" in node)) return ""
  if (node.type === "element" && node.tagName === "br") return " "
  return node.children.map((c) => textOf(c as ElementContent)).join("")
}

/** A description from the note's own first paragraphs, leaving out headings, callouts and images. */
export function openingText(tree: Root): string {
  let text = ""
  for (const node of tree.children) {
    if (node.type !== "element" || node.tagName !== "p") continue
    const paragraph = textOf(node)
      .replace(/[\s\u200b]+/g, " ")
      .trim()
    if (!hasWords(paragraph) || /^https?:\S+$/.test(paragraph)) continue
    text += (text && " ") + paragraph
    if (text.length >= 70) break
  }
  return clip(text)
}

/** Fills in what the note leaves empty, before anything else reads it. */
export function fillDefaults(tree: Root, data: QuartzPluginData): void {
  const frontmatter = data.frontmatter
  if (!frontmatter) return
  if (!hasWords(frontmatter.description)) {
    const opening = openingText(tree)
    if (opening) data.description = escapeHTML(opening)
  }
  const letters = textOf(tree).match(/\p{L}/gu) ?? []
  const hindi = letters.filter((c) => /\p{Script=Devanagari}/u.test(c)).length
  if (hindi > letters.length / 2) frontmatter.lang ??= "hi"
  // The generated preview cards have no Devanagari font: a Hindi title came out as empty boxes.
  if (/\p{Script=Devanagari}/u.test(`${frontmatter.title} ${data.description}`)) {
    frontmatter.socialImage ??= "og-image.png"
  }
}

const isoDay = (d: Date) =>
  [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => `${n}`.padStart(2, "0")).join("-")

/** The dates the author wrote. Git and file dates only say when a note was last copied here. */
export function writtenDates(data: QuartzPluginData): { published?: string; modified?: string } {
  const { created, published, modified } = data.frontmatter ?? {}
  if (!data.dates || !(created || published || modified)) return {}
  return {
    published: isoDay(published ? data.dates.published : data.dates.created),
    modified: isoDay(data.dates.modified),
  }
}

/** A list page changes when a note under it does. */
export function lastModified(
  data: QuartzPluginData,
  allFiles: QuartzPluginData[],
): string | undefined {
  const slug = data.slug ?? ""
  const notes = isFolderPath(slug) || slug === "index" ? childNotes(slug, allFiles) : [data]
  return notes
    .map((n) => writtenDates(n).modified)
    .sort()
    .findLast(Boolean)
}

export const newestFirst = (a: QuartzPluginData, b: QuartzPluginData) =>
  (writtenDates(b).published ?? "").localeCompare(writtenDates(a).published ?? "") ||
  plainTitle(a).localeCompare(plainTitle(b))

function repositoryOf(data: QuartzPluginData): string | undefined {
  let repo: string | undefined
  if (data.htmlAst) {
    visit(data.htmlAst as Root, "element", (node: Element) => {
      const href = String(node.properties?.href ?? "")
      repo ??= href.match(/^https:\/\/github\.com\/suryaanshrai\/[\w.-]+/)?.[0]
    })
  }
  return repo
}

/** schema.org data for one page, or null when the page is not for search engines. */
export function structuredData(
  data: QuartzPluginData,
  allFiles: QuartzPluginData[],
  baseUrl: string,
): object | null {
  if (!isIndexable(data, allFiles)) return null
  const slug = data.slug!
  const home = pageUrl(baseUrl, "index")
  const url = pageUrl(baseUrl, slug)
  const personId = `${home}#person`

  if (slug === "index") {
    return graph([
      {
        "@type": "WebSite",
        "@id": `${home}#website`,
        url: home,
        name: PERSON.name,
        alternateName: [baseUrl],
        inLanguage: "en",
        publisher: { "@id": personId },
      },
      {
        "@type": "ProfilePage",
        "@id": `${home}#profile`,
        url: home,
        isPartOf: { "@id": `${home}#website` },
        mainEntity: {
          "@type": "Person",
          "@id": personId,
          name: PERSON.name,
          url: home,
          email: PERSON.email,
          jobTitle: PERSON.jobTitle,
          description: `${PERSON.jobTitle} at ${PERSON.employer}, working on ${PERSON.work}.`,
          worksFor: {
            "@type": "Organization",
            name: PERSON.employer,
            url: PERSON.employerUrl,
          },
          address: {
            "@type": "PostalAddress",
            addressLocality: PERSON.city,
            addressCountry: "IN",
          },
          sameAs: PERSON.profiles,
        },
      },
    ])
  }

  const items: object[] = [breadcrumbs(data, allFiles, baseUrl)]
  if (isNote(data)) {
    const section = sectionOf(slug)
    const { published, modified } = writtenDates(data)
    const repository = section === "projects" ? repositoryOf(data) : undefined
    const image = data.frontmatter?.socialImage
      ? `https://${baseUrl}/static/${data.frontmatter.socialImage}`
      : `https://${joinSegments(baseUrl, encodeURI(slug))}-og-image.webp`
    items.unshift({
      "@type": section === "poetry" ? "CreativeWork" : "BlogPosting",
      ...(section === "poetry" && { genre: "Poetry" }),
      "@id": `${url}#article`,
      headline: plainTitle(data),
      description: pageDescription(data, allFiles),
      url,
      mainEntityOfPage: url,
      image,
      inLanguage: data.frontmatter?.lang ?? "en",
      ...(published && { datePublished: published }),
      ...(modified && { dateModified: modified }),
      author: { "@type": "Person", "@id": personId, name: PERSON.name, url: home },
      ...(repository && {
        about: {
          "@type": "SoftwareSourceCode",
          name: plainTitle(data),
          codeRepository: repository,
          author: { "@id": personId },
        },
      }),
    })
  }
  return graph(items)
}

const graph = (items: object[]) => ({ "@context": "https://schema.org", "@graph": items })

function breadcrumbs(data: QuartzPluginData, allFiles: QuartzPluginData[], baseUrl: string) {
  const parts = simplifySlug(data.slug!).split("/").filter(Boolean)
  const parents = parts.slice(0, -1).map((part, i) => {
    const slug = `${parts.slice(0, i + 1).join("/")}/index`
    const page = allFiles.find((f) => f.slug === slug)
    return { name: page ? plainTitle(page) : part, slug }
  })
  const trail = [
    { name: "Home", slug: "index" },
    ...parents,
    { name: plainTitle(data), slug: data.slug! },
  ]
  return {
    "@type": "BreadcrumbList",
    itemListElement: trail.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: t.name,
      item: pageUrl(baseUrl, t.slug),
    })),
  }
}

/** Turns links to notes that are not published into plain text, so no page links to a 404. */
export function unlinkUnpublished(root: Root, published: Set<string>): void {
  visit(root, "element", (node: Element) => {
    const target = node.properties?.["data-slug"]
    if (node.tagName !== "a" || typeof target !== "string") return
    if (published.has(target) || published.has(`${target}/index`)) return
    // "static/x.pdf" is a file, not a note.
    if (/\.\w{2,5}$/.test(target)) return
    node.tagName = "span"
    node.properties = {}
  })
}
