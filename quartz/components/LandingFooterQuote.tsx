import fs from "fs"
import path from "path"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { FullSlug, resolveRelative } from "../util/path"
import { fitsLanding, parseQuotes, Quote } from "../util/quotes"
// @ts-ignore
import script from "./scripts/landingQuote.inline"

const FALLBACK: Quote = {
  text: "The quieter you become, the more you can hear.",
  source: "Ram Dass",
}

/** The landing page's closing line, drawn from the site's own Quotes page. */
const LandingFooterQuote: QuartzComponent = ({ fileData, ctx }: QuartzComponentProps) => {
  if (fileData.slug !== "index") return null

  const file = path.join(ctx.argv.directory, "Quotes.md")
  const quotes = [
    FALLBACK,
    ...(fs.existsSync(file) ? parseQuotes(fs.readFileSync(file, "utf8")).filter(fitsLanding) : []),
  ]

  return (
    <div class="landing-footer-quote" data-quotes={JSON.stringify(quotes)}>
      <button type="button" class="landing-quote-button">
        <span class="landing-quote-text">&ldquo;{FALLBACK.text}&rdquo;</span>
        <span class="landing-quote-source">{FALLBACK.source}</span>
        <span class="landing-quote-hint">Another one &rarr;</span>
      </button>
      <a
        href={resolveRelative(fileData.slug, "quotes" as FullSlug)}
        class="landing-section-link"
        data-magnet
      >
        ALL QUOTES &rarr;
      </a>
    </div>
  )
}

LandingFooterQuote.afterDOMLoaded = script
LandingFooterQuote.css = `
.landing-footer-quote {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
  max-width: 1560px;
  margin: 0 auto;
  padding: 40px 40px 0;
  box-sizing: border-box;
  border-top: 1px solid var(--lightgray);

  .landing-quote-button {
    /* A plain button centres its text; the quote starts level with the link. */
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    flex: 1;
    /* Tall enough for most quotes (MAX_CHARS, or PHONE_CHARS below); the script does the rest. */
    min-height: 9rem;
    padding: 0;
    border: none;
    background: none;
    text-align: left;
    cursor: pointer;
  }

  .landing-section-link {
    flex: none;
  }

  .landing-quote-text, .landing-quote-source {
    display: block;
    transition: opacity var(--qz-feedback) ease;
  }

  &.is-changing .landing-quote-text, &.is-changing .landing-quote-source {
    opacity: 0;
  }

  .landing-quote-text {
    max-width: 62ch;
    white-space: pre-line;
    font-family: var(--titleFont);
    font-size: 1.4rem;
    line-height: 1.3;
    color: var(--dark);
    margin: 0 0 8px;
  }

  .landing-quote-source, .landing-quote-hint {
    font-family: var(--codeFont);
    font-size: 0.68rem;
    letter-spacing: 0.2em;
    text-transform: uppercase;
    color: var(--darkgray);
  }

  .landing-quote-hint {
    margin-top: 14px;
    color: var(--secondary);
    opacity: 0;
    transform: translateX(-6px);
    transition:
      opacity var(--qz-feedback) ease,
      transform var(--qz-feedback) var(--qz-ease);
  }

  .landing-quote-button:hover .landing-quote-hint,
  .landing-quote-button:focus-visible .landing-quote-hint {
    opacity: 1;
    transform: none;
  }

  @media (max-width: 600px) {
    flex-direction: column-reverse;
    align-items: flex-end;

    .landing-quote-button {
      width: 100%;
      min-height: 12rem;
    }
  }

  .landing-quote-button:focus-visible {
    outline: 2px solid var(--secondary);
    outline-offset: 4px;
  }
}
`

export default (() => LandingFooterQuote) satisfies QuartzComponentConstructor
