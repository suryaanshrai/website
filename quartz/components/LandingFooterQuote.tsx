import fs from "fs"
import path from "path"
import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { parseQuotes, Quote } from "../util/quotes"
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
    ...(fs.existsSync(file) ? parseQuotes(fs.readFileSync(file, "utf8")) : []),
  ]

  return (
    <button type="button" class="landing-footer-quote" data-quotes={JSON.stringify(quotes)}>
      <span class="landing-quote-text">&ldquo;{FALLBACK.text}&rdquo;</span>
      <span class="landing-quote-source">{FALLBACK.source}</span>
      <span class="landing-quote-hint">Another one &rarr;</span>
    </button>
  )
}

LandingFooterQuote.afterDOMLoaded = script
LandingFooterQuote.css = `
.landing-footer-quote {
  display: block;
  width: 100%;
  max-width: 1560px;
  /* Tall enough for the longest quote (MAX_CHARS, or PHONE_CHARS below), so nothing jumps. */
  min-height: 11.5rem;
  margin: 0 auto;
  padding: 40px 40px 0;
  box-sizing: border-box;
  border: none;
  border-top: 1px solid var(--lightgray);
  background: none;
  text-align: left;
  cursor: pointer;

  .landing-quote-text, .landing-quote-source {
    display: block;
    transition: opacity var(--qz-feedback) ease;
  }

  &.is-changing .landing-quote-text, &.is-changing .landing-quote-source {
    opacity: 0;
  }

  .landing-quote-text {
    max-width: 62ch;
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
    display: inline-block;
    margin-top: 14px;
    color: var(--secondary);
    opacity: 0;
    transform: translateX(-6px);
    transition:
      opacity var(--qz-feedback) ease,
      transform var(--qz-feedback) var(--qz-ease);
  }

  &:hover .landing-quote-hint, &:focus-visible .landing-quote-hint {
    opacity: 1;
    transform: none;
  }

  @media (max-width: 600px) {
    min-height: 14.5rem;
  }

  &:focus-visible {
    outline: 2px solid var(--secondary);
    outline-offset: 4px;
  }
}
`

export default (() => LandingFooterQuote) satisfies QuartzComponentConstructor
