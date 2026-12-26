import { FullSlug, getFileExtension, joinSegments, pathToRoot } from "../util/path"
import { CSSResourceToStyleElement, JSResourceToScriptElement } from "../util/resources"
import { googleFontHref, googleFontSubsetHref } from "../util/theme"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import {
  PERSON,
  isIndexable,
  isNote,
  markdownUrl,
  pageDescription,
  pageTitle,
  pageUrl,
  plainTitle,
  structuredData,
  writtenDates,
} from "../util/seo"

export default (() => {
  const Head: QuartzComponent = ({
    cfg,
    fileData,
    externalResources,
    ctx,
    allFiles,
  }: QuartzComponentProps) => {
    const title = plainTitle(fileData)
    const description = pageDescription(fileData, allFiles)
    const indexable = isIndexable(fileData, allFiles)
    const article = isNote(fileData)
    const { published, modified } = writtenDates(fileData)
    const schema = cfg.baseUrl ? structuredData(fileData, allFiles, cfg.baseUrl) : null

    const { css, js, additionalHead } = externalResources

    const url = new URL(`https://${cfg.baseUrl ?? "example.com"}`)
    const path = url.pathname as FullSlug
    const baseDir = fileData.slug === "404" ? path : pathToRoot(fileData.slug!)
    const iconPath = joinSegments(baseDir, "static/icon.png")

    // Url of current page
    const canonical = pageUrl(cfg.baseUrl ?? "example.com", fileData.slug!)

    const usesCustomOgImage = ctx.cfg.plugins.emitters.some((e) => e.name === "CustomOgImages")
    const ogImageDefaultPath = `https://${cfg.baseUrl}/static/og-image.png`

    const coreStylesheet = css[0]?.content
    const coreScript = js.find(
      (r) => r.loadTime === "beforeDOMReady" && r.contentType === "external",
    )

    return (
      <head>
        <title>{pageTitle(fileData)}</title>
        <meta charSet="utf-8" />
        {coreStylesheet && <link rel="preload" href={coreStylesheet} as="style" />}
        {coreScript && coreScript.contentType === "external" && (
          <link rel="preload" href={coreScript.src} as="script" />
        )}
        {cfg.theme.cdnCaching && cfg.theme.fontOrigin === "googleFonts" && (
          <>
            <link rel="preconnect" href="https://fonts.googleapis.com" />
            <link rel="preconnect" href="https://fonts.gstatic.com" />
            <link rel="stylesheet" href={googleFontHref(cfg.theme)} />
            {cfg.theme.typography.title && (
              <link rel="stylesheet" href={googleFontSubsetHref(cfg.theme, cfg.pageTitle)} />
            )}
          </>
        )}
        <link rel="preconnect" href="https://cdnjs.cloudflare.com" crossOrigin="anonymous" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        {/* ThemeToggle rewrites this (and the theme-color pair) to a pinned
            scheme when the reader overrides the OS. */}
        <meta name="color-scheme" content="light dark" />
        {/* Without these the mobile browser chrome stays its default black while
            the page is aged paper, which is the seam visible above the header on
            a phone. Values track the theme's `light` ground in each mode. */}
        <meta
          name="theme-color"
          media="(prefers-color-scheme: light)"
          content={cfg.theme.colors.lightMode.light}
        />
        <meta
          name="theme-color"
          media="(prefers-color-scheme: dark)"
          content={cfg.theme.colors.darkMode.light}
        />

        <meta property="og:site_name" content={cfg.pageTitle}></meta>
        <meta property="og:title" content={title} />
        <meta property="og:type" content={article ? "article" : "website"} />
        {article && published && <meta property="article:published_time" content={published} />}
        {article && modified && <meta property="article:modified_time" content={modified} />}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta property="og:description" content={description} />
        <meta property="og:image:alt" content={description} />

        {!usesCustomOgImage && (
          <>
            <meta property="og:image" content={ogImageDefaultPath} />
            <meta property="og:image:url" content={ogImageDefaultPath} />
            <meta name="twitter:image" content={ogImageDefaultPath} />
            <meta
              property="og:image:type"
              content={`image/${getFileExtension(ogImageDefaultPath) ?? "png"}`}
            />
          </>
        )}

        {cfg.baseUrl && (
          <>
            <meta property="twitter:domain" content={cfg.baseUrl}></meta>
            <meta property="og:url" content={canonical}></meta>
            <meta property="twitter:url" content={canonical}></meta>
            {indexable && <link rel="canonical" href={canonical} />}
            {indexable && article && (
              <link
                rel="alternate"
                type="text/markdown"
                href={markdownUrl(cfg.baseUrl, fileData.slug!)}
              />
            )}
            <link
              rel="alternate"
              type="application/rss+xml"
              title={PERSON.name}
              href={`https://${cfg.baseUrl}/index.xml`}
            />
          </>
        )}

        <link rel="icon" href={iconPath} />
        <meta name="description" content={description} />
        <meta name="author" content={PERSON.name} />
        <meta name="robots" content={indexable ? "max-image-preview:large" : "noindex"} />
        {schema && (
          <script
            type="application/ld+json"
            // "<" is escaped so that a note's text can never close the script.
            dangerouslySetInnerHTML={{ __html: JSON.stringify(schema).replace(/</g, "\\u003c") }}
          />
        )}
        <meta name="generator" content="Quartz" />

        {css.map((resource) => CSSResourceToStyleElement(resource, true))}
        {js
          .filter((resource) => resource.loadTime === "beforeDOMReady")
          .map((res) => JSResourceToScriptElement(res, true))}
        {additionalHead.map((resource) => {
          if (typeof resource === "function") {
            return resource(fileData)
          } else {
            return resource
          }
        })}
      </head>
    )
  }

  return Head
}) satisfies QuartzComponentConstructor
