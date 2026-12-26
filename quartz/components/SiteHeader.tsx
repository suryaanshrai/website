import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { FullSlug, isFolderPath, resolveRelative, simplifySlug } from "../util/path"
// @ts-ignore
import script from "./scripts/siteHeader.inline"
// @ts-ignore
import styles from "./styles/siteHeader.scss"

interface NavItem {
  label: string
  slug: FullSlug
}

const NAV_ITEMS: NavItem[] = [
  { label: "Blogs", slug: "blogs/index" as FullSlug },
  { label: "Projects", slug: "projects/index" as FullSlug },
  { label: "Poetry", slug: "poetry/index" as FullSlug },
  { label: "Education", slug: "education/index" as FullSlug },
  { label: "Entertainment", slug: "entertainment/index" as FullSlug },
  { label: "About", slug: "about-me" as FullSlug },
  { label: "Contact", slug: "contact" as FullSlug },
]

/** The sections that are published: a menu entry for a draft (About) would lead to a 404. */
export function navItems(allFiles: QuartzComponentProps["allFiles"]): NavItem[] {
  return NAV_ITEMS.filter((item) => allFiles.some((f) => f.slug === item.slug))
}

export function isActive(current: string, target: FullSlug): boolean {
  return current === target || (isFolderPath(target) && current.startsWith(simplifySlug(target)))
}

const SiteHeader: QuartzComponent = ({ fileData, allFiles }: QuartzComponentProps) => {
  const currentSlug = fileData.slug ?? ("index" as FullSlug)
  const home = resolveRelative(currentSlug, "index" as FullSlug)

  return (
    <>
      <a href={home} class="site-header-brand" data-magnet aria-label="Home">
        <span class="site-header-name">suryaansh</span>
        <span class="site-header-tld">.DEV</span>
      </a>
      <nav class="site-header-nav" aria-label="Primary">
        {navItems(allFiles).map((item) => {
          const active = isActive(currentSlug, item.slug)
          return (
            <a
              href={resolveRelative(currentSlug, item.slug)}
              class={`site-header-link ${active ? "active" : ""}`}
              aria-current={active ? "page" : undefined}
              data-magnet
            >
              {item.label}
            </a>
          )
        })}
      </nav>
      <span class="site-header-clock" id="site-header-clock">
        --:--:-- IST
      </span>
      <button
        type="button"
        class="site-header-nav-toggle"
        id="site-header-nav-toggle"
        aria-label="Open menu"
        aria-expanded="false"
        aria-controls="site-mobile-nav"
      >
        <span />
        <span />
        <span />
      </button>
    </>
  )
}

SiteHeader.css = styles
SiteHeader.afterDOMLoaded = script

export default (() => SiteHeader) satisfies QuartzComponentConstructor
