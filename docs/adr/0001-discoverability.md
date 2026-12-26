# ADR-0001: One module decides what search engines and AI tools get

**Status:** Accepted for branch `feat/discoverability`
**Date:** 2026-12-26
**Deciders:** Suryaansh Rai (on merge)

## Context

The site is static: Quartz builds it, GitHub Pages serves it. There is no server, so no redirects,
no response headers and no answer that depends on who asks.

The notes come from an Obsidian vault and are copied over `content/` at every deploy. Anything the
site needs beyond a note must therefore be worked out in code. Many notes have no title or
description, and more than half of the pages have almost no text.

Before this change each output decided for itself. The sitemap and the feed listed tag pages and
empty notes, dated with the day of the build. Pages had no canonical address, no structured data
and often no description.

## Decision

`quartz/util/seo.ts` decides, for each page: may it be indexed, and what are its address, title,
description, dates and structured data. Everything else only prints those answers:

```
note ─ transformers ─ fillDefaults ──► file data
                                          │
                        quartz/util/seo.ts (the decisions)
                          │                         │
                  components/Head.tsx      emitters/discovery.ts
                  title, description,      robots.txt, sitemap.xml,
                  canonical, robots,       index.xml, llms.txt,
                  JSON-LD, Open Graph      <note>.md
```

`content-index` still builds the search index. Its sitemap and feed are switched off.

## Options considered

| Option                                                             | For                                                     | Against                                                               |
| ------------------------------------------------------------------ | ------------------------------------------------------- | --------------------------------------------------------------------- |
| A. Keep the plugin's sitemap and feed, patch it with patch-package | Smallest diff                                           | The patch edits bundled output and breaks at each plugin update       |
| B. A script that rewrites `public/` after the build                | No Quartz knowledge needed                              | A second place that decides; `quartz build --serve` would not show it |
| **C. One module, one emitter** (chosen)                            | Outputs cannot disagree; testable; works with `--serve` | About 450 lines to look after                                         |
| D. Ask the author to fill in every note                            | Best text                                               | Not in our hands; an empty field would still need a fallback          |

## Consequences

- A note that is published, dated and longer than 50 words turns up everywhere by itself. Poems are
  exempt from the length rule.
- A description written in the note always wins over the derived one.
- `PERSON` in `seo.ts` repeats what the home page says (job, employer, city). A new job means
  changing `Landing.tsx` and `PERSON`; `quartz/discovery.test.ts` fails if only one is changed.
- Dates come only from the note's front matter. Git dates were rejected: one bulk edit gave every
  post the same day. A post that is revised needs a `modified:` date to say so.
- GitHub Pages cannot send a canonical header for the Markdown copies. If a search engine ever
  shows a `.md` address instead of the page, add `Disallow: /*.md$` for that engine in `robotsTxt`.

## Evidence for each output (checked December 2026)

| Output                                                   | What the documentation says                                                                                                                                                                               |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Titles, descriptions, canonical, sitemap with true dates | Documented and used by Google and Bing                                                                                                                                                                    |
| Structured data                                          | Google uses Article, Breadcrumb, ProfilePage and WebSite data; it says none is needed for its AI features                                                                                                 |
| robots.txt groups                                        | OpenAI, Anthropic and Perplexity document these names. No file means the same thing, so this only makes it explicit                                                                                       |
| llms.txt and Markdown copies                             | A proposal. [Google Search says it does not use them](https://developers.google.com/search/docs/appearance/ai-features). Kept because they are generated for free and give an AI tool a short, clean text |

Sources: [Google on AI features](https://developers.google.com/search/docs/appearance/ai-features),
[sitemaps](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap),
[Article](https://developers.google.com/search/docs/appearance/structured-data/article),
[ProfilePage](https://developers.google.com/search/docs/appearance/structured-data/profile-page),
[site names](https://developers.google.com/search/docs/appearance/site-names),
[Bing guidelines](https://www.bing.com/webmasters/help/webmaster-guidelines-30fba23a),
[OpenAI](https://developers.openai.com/api/docs/bots),
[Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler),
[Perplexity](https://docs.perplexity.ai/guides/bots), [llms.txt](https://llmstxt.org/).
