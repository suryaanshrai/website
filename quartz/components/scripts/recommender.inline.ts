interface Item {
  kind: string
  title: string
  href: string
  note: string
}

document.addEventListener("nav", () => {
  const root = document.querySelector<HTMLElement>(".recommender")
  if (!root) return
  const items: Item[] = JSON.parse(root.dataset.items ?? "[]")
  const kinds = [...root.querySelectorAll<HTMLButtonElement>("[data-kind]")]
  const go = root.querySelector<HTMLButtonElement>(".recommender-go")!
  const result = root.querySelector<HTMLElement>(".recommender-result")!
  let kind = "anything"
  let last: Item | undefined

  const pick = () => {
    const pool = items.filter((i) => kind === "anything" || i.kind === kind)
    const fresh = pool.length > 1 ? pool.filter((i) => i !== last) : pool
    const item = fresh[Math.floor(Math.random() * fresh.length)]
    if (!item) return
    last = item
    const link = document.createElement("a")
    link.href = item.href
    link.className = "internal recommender-card"
    for (const [cls, text] of [
      ["recommender-kind", item.kind],
      ["recommender-title", item.title],
      ["recommender-note", item.note],
    ]) {
      if (!text) continue
      const span = document.createElement("span")
      span.className = cls
      span.textContent = text
      link.append(span)
    }
    result.replaceChildren(link)
    go.textContent = "Another one"
  }
  const choose = (e: Event) => {
    kind = (e.currentTarget as HTMLElement).dataset.kind!
    kinds.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.kind === kind)))
    pick()
  }

  kinds.forEach((b) => b.addEventListener("click", choose))
  go.addEventListener("click", pick)
  window.addCleanup(() => {
    kinds.forEach((b) => b.removeEventListener("click", choose))
    go.removeEventListener("click", pick)
  })
})
