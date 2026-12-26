import { QuartzComponent, QuartzComponentConstructor, QuartzComponentProps } from "./types"
import { contactLinks } from "../contactLinks"
import { FullSlug, resolveRelative } from "../util/path"
import { PERSON, isNote } from "../util/seo"
// @ts-ignore
import styles from "./styles/authorNote.scss"

const github = contactLinks.find((l) => l.icon === "github")!.href

/** Who wrote this, for a reader who arrived from a search and has never seen the home page. */
const AuthorNote: QuartzComponent = ({ fileData }: QuartzComponentProps) => {
  const slug = fileData.slug!
  if (!isNote(fileData) || !/^(blogs|projects)\//.test(slug)) return null

  return (
    <aside class="author-note" aria-label="About the author">
      <p>
        Written by{" "}
        <a href={resolveRelative(slug, "index" as FullSlug)} rel="author">
          {PERSON.name}
        </a>
        , {PERSON.jobTitle} at {PERSON.employer}, {PERSON.city}.
      </p>
      <ul>
        <li>
          <a href={resolveRelative(slug, "projects/index" as FullSlug)}>Projects</a>
        </li>
        <li>
          <a href={github}>GitHub</a>
        </li>
        <li>
          <a href={PERSON.resume}>Résumé</a>
        </li>
        <li>
          <a href={resolveRelative(slug, "contact" as FullSlug)}>Contact</a>
        </li>
      </ul>
    </aside>
  )
}

AuthorNote.css = styles

export default (() => AuthorNote) satisfies QuartzComponentConstructor
