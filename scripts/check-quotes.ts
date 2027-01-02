// Lists the lines of content/Quotes.md that break its format. In the deploy workflow they show as
// warnings on the run's page. It never fails: the landing page leaves those quotes out.
import fs from "node:fs"
import { parseQuotes, quoteMistakes } from "../quartz/util/quotes"

const file = process.argv[2] ?? "content/Quotes.md"
if (fs.existsSync(file)) {
  const note = fs.readFileSync(file, "utf8")
  for (const { line, message } of quoteMistakes(note)) {
    const text = `line ${line}: ${message}`
    console.log(
      process.env.GITHUB_ACTIONS
        ? `::warning file=${file},line=${line},title=Quote format::${text.replaceAll("%", "%25")}`
        : text,
    )
  }
  console.log(`${parseQuotes(note).length} quotes read from ${file}`)
}
