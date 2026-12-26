// Narrates pages with Gemini text to speech. The frontmatter value `generate-audio` names the kind
// of narration, and so its voice: tech, thoughts, story, story-indian, poem, poem-hindi or default
// (see VOICES). "true" means default. Missing, empty or false means no audio.
//
//   GEMINI_API_KEY=... npx tsx scripts/narrate.ts [--dry-run] [--revoice] [--only "Blogs/Never Quit.md"]
//
// Only new and edited pages are narrated, and none but poems shorter than MIN_CHARS. --revoice also replaces
// recordings made with another voice than their kind has now, a few per run; a changed kind alone
// does not. --only records that one page, whether it needs it or not. MAX_CHARS caps what one run
// may narrate, and so what it may cost: audio is 25 tokens a second at about 15 characters a
// second, so 20,000 characters is about 22 minutes, or $0.20 at the January 2027 flex price of $6
// per million tokens.
//
// Every take is written down by Whisper on this computer (check_narration.py) and compared with the
// text. One that differs is recorded once more; if that differs too, the page is left as it was and
// marked "rejected" in the manifest, so that no later run pays for it until its text changes.
import { execFileSync } from "node:child_process"
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import YAML from "yaml"

const MODEL = "gemini-3.8-flash-lite-tts"
const MAX_CHARS = Number(process.env.MAX_CHARS || 20_000)
const MIN_CHARS = 600 // about 40 seconds of audio; poems are short on purpose and have no minimum
const CHUNK_CHARS = 1500 // users report the voice drifting from about 1,900 characters
const WAITS = [30, 60, 120] // seconds before each retry; flex requests are turned away at busy times
const CONTENT = "content"
const AUDIO = "quartz/static/audios"
const MANIFEST = "scripts/narration.json"
export const PYTHON = process.platform === "win32" ? "python" : "python3"

/** The voice for each value of `generate-audio`; `style` steers how the voice reads. */
export const VOICES = {
  tech: { voice: "sadaltager", style: "clear, steady and knowledgeable" },
  thoughts: { voice: "en-au-podcaster-3", style: "warm, sincere and conversational" },
  story: {
    voice: "en-ca-storyteller-1",
    style: "natural, vivid and unhurried, like a storyteller",
  },
  "story-indian": {
    voice: "en-in-storyteller-7",
    style: "natural, vivid and unhurried, like a storyteller",
  },
  poem: { voice: "algenib", style: "soft, slow and reflective, with room for pauses" },
  "poem-hindi": {
    voice: "hi-in-techagent-12",
    style: "soft, slow and reflective, with room for pauses",
  },
  default: { voice: "achird", style: "warm and conversational" },
}
export type Kind = keyof typeof VOICES

export type Manifest = Record<string, { hash: string; voice: string; rejected?: string }>

function readPage(file: string): { data: Record<string, unknown>; content: string } {
  const raw = fs.readFileSync(file, "utf8")
  const m = raw.match(/^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/)
  return m
    ? { data: YAML.parse(m[1]) ?? {}, content: raw.slice(m[0].length) }
    : { data: {}, content: raw }
}

/** What a listener should hear: prose only, without markup, code, tables, images and addresses. */
export function speakable(markdown: string): string {
  return markdown
    .replace(/\r\n/g, "\n")
    .replace(/^(```|~~~)[\s\S]*?^\1.*$/gm, "")
    .replace(/%%[\s\S]*?%%|<!--[\s\S]*?-->/g, "")
    .replace(/<(style|script|iframe|svg)[\s\S]*?<\/\1>/gi, "")
    .replace(/<\/?[a-z][^>]*>/gi, " ")
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
    .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[(?:[^\]|]*\|)?([^\]]+)\]\]/g, "$1")
    .replace(/\[[^\]]*\bclick here\b[^\]]*\]\([^)]*\)/gi, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/-> *https?:\/\/\S+/g, "the link on this page")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/ *-+> */g, ": ")
    .replace(/ *={2,3} */g, " equals ")
    .replace(/^\s*\|.*\|\s*$/gm, "")
    .replace(/^\s*>\s?(\[![^\]]*\][+-]?)?/gm, "")
    .replace(/^\s*(#{1,6}|[-*+]|\d+\.)\s+/gm, "")
    .replace(/^\s*([-*_]\s*){3,}$/gm, "")
    .replace(/[*`~]+|(?<!\w)_+|_+(?!\w)/g, "")
    .replace(
      /\p{Extended_Pictographic}[\u{FE0F}\u{200D}\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]*/gu,
      "",
    )
    .replace(/[ \t]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/** Splits at paragraph ends, then at sentence ends when one paragraph is too long by itself. */
export function chunks(text: string, size = CHUNK_CHARS): string[] {
  const out: string[] = []
  const pieces = text
    .split(/(?<=\n\n)/)
    .flatMap((p) => (p.length > size ? p.split(/(?<=[.!?…।]["'”’)]?\s)/) : [p]))
  for (const piece of pieces) {
    if (out.length && out[out.length - 1].length + piece.length <= size)
      out[out.length - 1] += piece
    else out.push(piece)
  }
  return out.map((c) => c.trim()).filter(Boolean)
}

/** The kind of narration a `generate-audio` value asks for, or undefined for none. */
export function kindOf(value: unknown, page: string): Kind | undefined {
  const kind = String(value ?? "")
    .trim()
    .toLowerCase()
  if (kind === "" || kind === "false") return undefined // AudioPlayer.tsx has the same rule
  if (Object.hasOwn(VOICES, kind)) return kind as Kind
  if (kind !== "true")
    console.log(
      `::warning::${page}: unknown generate-audio "${kind}", using default. Allowed: ${Object.keys(VOICES).join(", ")}, true, false.`,
    )
  return "default"
}

/** "keep" also adopts a recording that predates the manifest, until its page is edited. */
export function decide(
  entry: Manifest[string] | undefined,
  hash: string,
  hasAudio: boolean,
  revoice: boolean,
  voice: string,
  length: number,
  poem = false,
): "narrate" | "keep" | "short" {
  if (length < MIN_CHARS && !poem) return "short"
  if (!hasAudio || (entry && entry.hash !== hash)) return "narrate"
  return revoice && entry?.voice !== voice ? "narrate" : "keep"
}

class QuotaError extends Error {}
export class MismatchError extends Error {}

export async function speak(
  text: string,
  { voice, style }: (typeof VOICES)[Kind],
): Promise<Buffer> {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
      method: "POST",
      headers: {
        "x-goog-api-key": process.env.GEMINI_API_KEY!,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        input: [
          {
            type: "user_input",
            content: [{ type: "text", text, annotations: [{ type: "speech_metadata", style }] }],
          },
        ],
        response_format: { type: "audio", mime_type: "audio/l16" },
        // A normal reading is about 2 tokens a character (Hindi 3): the cap stops a take that loops.
        generation_config: { speech_config: [{ voice }], max_output_tokens: 200 + text.length * 4 },
        service_tier: "flex", // half the price, for an answer that may take minutes
        store: false,
      }),
      signal: AbortSignal.timeout(300_000),
    }).catch((error) => new Response(String(error), { status: 503 })) // a lost connection, a timeout
    if (res.ok) {
      const body = await res.json()
      const audio = (body.steps ?? [])
        .filter((s: { type: string }) => s.type === "model_output")
        .flatMap((s: { content?: { type: string; data?: string }[] }) => s.content ?? [])
        .filter((c: { type: string }) => c.type === "audio")
        .at(-1)
      const pcm = Buffer.from(audio?.data ?? "", "base64")
      // A take that was cut short can still say "completed": this is 24 characters a second, 15 is normal.
      if (body.status === "completed" && pcm.length > text.length * 2000) return pcm
      if (attempt < WAITS.length) continue
      throw new Error(
        `bad take: ${body.status}, ${pcm.length / 48_000} s for ${text.length} characters`,
      )
    }
    const detail = (await res.text()).slice(0, 300)
    if (attempt < WAITS.length && (res.status === 429 || res.status >= 500)) {
      await new Promise((r) => setTimeout(r, WAITS[attempt] * 1000))
      continue
    }
    if (res.status === 429) throw new QuotaError(detail)
    throw new Error(`HTTP ${res.status}: ${detail}`)
  }
}

/** Where a take says something else than its text, or "" for a good one. */
function mismatch(text: string, pcm: Buffer, kind: Kind): string {
  const args = ["scripts/check_narration.py", text]
  if (kind === "story-indian") args.push("--quotes-hindi")
  return execFileSync(PYTHON, args, { input: pcm }).toString().trim()
}

export async function narrate(text: string, kind: Kind, target: string, check = mismatch) {
  const pause = Buffer.alloc(24_000) // half a second of 24 kHz 16-bit silence
  const parts: Buffer[] = []
  for (const chunk of chunks(text)) {
    let pcm = await speak(chunk, VOICES[kind])
    // Whisper models that are small enough to run here do not understand Hindi well.
    if (kind !== "poem-hindi" && check(chunk, pcm, kind)) {
      pcm = await speak(chunk, VOICES[kind])
      const wrong = check(chunk, pcm, kind)
      if (wrong) throw new MismatchError(`two takes differ from the text: ${wrong}`)
    }
    parts.push(pcm, pause)
  }
  fs.mkdirSync(path.dirname(target), { recursive: true })
  const partial = `${target}.part`
  execFileSync(
    "ffmpeg",
    // prettier-ignore
    ["-y", "-loglevel", "error", "-f", "s16le", "-ar", "24000", "-ac", "1", "-i", "pipe:0",
     "-b:a", "48k", "-f", "mp3", partial],
    { input: Buffer.concat(parts) },
  )
  fs.renameSync(partial, target)
}

async function main() {
  const dryRun = process.argv.includes("--dry-run")
  const revoice = process.argv.includes("--revoice")
  const at = process.argv.indexOf("--only")
  const only = at > 0 ? process.argv[at + 1] : undefined
  if (!dryRun && !process.env.GEMINI_API_KEY) {
    console.log("GEMINI_API_KEY is not set: skipping narration.")
    return
  }
  // Before anything is paid for: without the check, nothing is recorded.
  if (!dryRun)
    execFileSync(PYTHON, [
      "-c",
      "from faster_whisper import WhisperModel; WhisperModel('base.en', device='cpu', compute_type='int8')",
    ])
  const manifest: Manifest = fs.existsSync(MANIFEST)
    ? JSON.parse(fs.readFileSync(MANIFEST, "utf8"))
    : {}
  const save = () => {
    if (dryRun) return
    const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => (a < b ? -1 : 1)))
    fs.writeFileSync(MANIFEST, JSON.stringify(sorted, null, 2) + "\n")
  }

  let spent = 0
  const pages = (fs.readdirSync(CONTENT, { recursive: true }) as string[])
    .map((f) => f.replaceAll("\\", "/"))
    .filter((f) => f.endsWith(".md") && (at < 0 || f === only))
    .sort()
  if (at > 0 && !pages.length) throw new Error(`--only: no page ${only} in ${CONTENT}`)
  for (const page of pages) {
    const { data, content } = readPage(path.join(CONTENT, page))
    if (String(data.draft) === "true") continue
    const kind = kindOf(data["generate-audio"], page)
    if (!kind) continue
    const { voice } = VOICES[kind]
    const title = String(data.title || path.basename(page, ".md")).trim()
    const text = `${title.replace(/[.!?]*$/, "")}.\n\n${speakable(content)}`
    const hash = crypto.createHash("sha256").update(text).digest("hex").slice(0, 16)
    // Same name as AudioPlayer.tsx asks for: "?" is dropped.
    const target = path.join(AUDIO, page.replace(/\?/g, "").replace(/\.md$/, ".mp3"))

    if (!only && manifest[page]?.rejected === hash) {
      console.log(
        `::warning::${page}: its recording did not match the text. Edit the text, or try again with --only "${page}".`,
      )
      continue
    }
    const verdict = only
      ? "narrate"
      : decide(
          manifest[page],
          hash,
          fs.existsSync(target),
          revoice,
          voice,
          text.length,
          kind.startsWith("poem"),
        )
    if (verdict === "short") {
      console.log(`skipped, under ${MIN_CHARS} characters: ${page} (${text.length} characters)`)
      continue
    }
    if (verdict === "keep") {
      manifest[page] ??= { hash, voice: "chatterbox" }
      continue
    }
    if (spent + text.length > MAX_CHARS) {
      console.log(`left for the next run (MAX_CHARS): ${page} (${text.length} characters)`)
      continue
    }
    spent += text.length
    console.log(
      `${dryRun ? "would narrate" : "narrating"}: ${page} (${kind}, ${text.length} characters)`,
    )
    if (dryRun) continue
    try {
      await narrate(text, kind, target)
      manifest[page] = { hash, voice }
      save()
    } catch (error) {
      // The site must still deploy: the page keeps its old recording, or shows no player.
      console.log(`::warning::Narration failed for ${page}: ${(error as Error).message}`)
      if (error instanceof MismatchError) {
        manifest[page] = { hash: "", voice: "", ...manifest[page], rejected: hash }
        save()
      }
      if (error instanceof QuotaError) break
    }
  }
  save()
  console.log(
    `${spent} characters ${dryRun ? "to narrate" : "sent"}, about ${Math.round(spent / 900)} minutes of audio.`,
  )
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) void main()
