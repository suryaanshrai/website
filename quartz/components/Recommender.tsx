import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { FullSlug, resolveRelative } from "../util/path"
import { KINDS, shelfKind } from "../util/shelves"
// @ts-ignore
import script from "./scripts/recommender.inline"
// @ts-ignore
import styles from "./styles/recommender.scss"

/** "Pick something for me" on the Entertainment page, drawn from the pages of its three shelves. */
const Recommender: QuartzComponent = ({ fileData, allFiles }: QuartzComponentProps) => {
  if (fileData.slug !== "entertainment/index" && fileData.slug !== "entertainment") return null

  const items = allFiles.flatMap((f) => {
    const kind = shelfKind(f.slug ?? "", f.frontmatter?.tags ?? [])
    if (!kind) return []
    const note = (f.description ?? "").trim()
    return [
      {
        kind,
        title: f.frontmatter?.title ?? "",
        href: resolveRelative(fileData.slug!, f.slug as FullSlug),
        note: note.length > 160 ? `${note.slice(0, 157).trimEnd()}…` : note,
      },
    ]
  })
  const kinds = KINDS.filter((k) => items.some((i) => i.kind === k))

  return (
    <section
      class="recommender"
      data-items={JSON.stringify(items)}
      aria-label="Pick something for me"
    >
      <h2>
        Can't decide? <span class="recommender-italic">Let the shelf choose.</span>
      </h2>
      <div class="recommender-kinds" role="group" aria-label="What are you in the mood for?">
        {["anything", ...kinds].map((k, i) => (
          <button type="button" data-kind={k} aria-pressed={i === 0 ? "true" : "false"}>
            {k}
          </button>
        ))}
      </div>
      <button type="button" class="recommender-go">
        Pick one for me
      </button>
      <div class="recommender-result" aria-live="polite" />
    </section>
  )
}

Recommender.css = styles
Recommender.afterDOMLoaded = script

export default (() => Recommender) satisfies QuartzComponentConstructor
