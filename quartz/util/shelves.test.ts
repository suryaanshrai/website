import test from "node:test"
import assert from "node:assert"
import { shelfKind } from "./shelves"

test("shelfKind sorts titles by shelf, then by tag", () => {
  assert.equal(shelfKind("entertainment/books/agatha-christie/the-abc-murders", []), "book")
  assert.equal(shelfKind("entertainment/games/tekken-7", ["games"]), "game")
  assert.equal(shelfKind("entertainment/watched/pantheon", ["anime", "series"]), "anime")
  assert.equal(shelfKind("entertainment/watched/x-men-series", ["movie", "series"]), "movie")
  assert.equal(shelfKind("entertainment/watched/black-clover", []), "watch")
  assert.equal(shelfKind("entertainment/books/harry-potter/index", []), null)
  assert.equal(shelfKind("entertainment/watched", []), null)
  assert.equal(shelfKind("blogs/on-stories", ["books"]), null)
})
