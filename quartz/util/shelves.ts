export const KINDS = ["book", "game", "movie", "series", "anime"] as const
export type Kind = (typeof KINDS)[number] | "watch"

/** What an Entertainment page is about, or null when it is not a title (shelf and author indexes). */
export function shelfKind(slug: string, tags: string[]): Kind | null {
  const [root, shelf] = slug.toLowerCase().split("/")
  if (root !== "entertainment" || slug.endsWith("/index")) return null
  if (slug.split("/").length < 3) return null
  if (shelf === "books") return "book"
  if (shelf === "games") return "game"
  if (shelf !== "watched") return null
  // Most specific first: an anime is often tagged as a series too, and film series carry both tags.
  // An untagged page still counts under "anything".
  return (["anime", "movie", "series"] as const).find((k) => tags.includes(k)) ?? "watch"
}
