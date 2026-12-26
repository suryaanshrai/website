// The visitor's email to Suryaansh, as a mailto: link and as a draft file. Pure functions.
export const CONTACT_EMAIL = "contact@suryaansh.dev"
export const SUBJECT_CHARS = 200 // both limits are also in the bot (app/bot/tools.py)
export const BODY_CHARS = 4000
export const MAILTO_CHARS = 2000 // some mail apps and browsers cut or refuse longer links

const crlf = (text: string) => text.replace(/\r\n|\r|\n/g, "\r\n")
const oneLine = (text: string) => text.replace(/\s+/g, " ").trim()

export function mailto(subject: string, body: string): string {
  // encodeURIComponent throws on half an emoji
  const encode = (text: string) => encodeURIComponent(text.replace(/\p{Surrogate}/gu, "\ufffd"))
  return `mailto:${CONTACT_EMAIL}?subject=${encode(oneLine(subject))}&body=${encode(crlf(body))}`
}

const base64 = (text: string) => btoa(Array.from(new TextEncoder().encode(text), (b) => String.fromCharCode(b)).join(""))

/** RFC 2047: words of at most 75 characters, none of which may split a character. */
function encodeHeader(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text) && !text.includes("=?")) return text
  const words = [""]
  for (const char of text) {
    const longer = words[words.length - 1] + char
    if (new TextEncoder().encode(longer).length <= 39) words[words.length - 1] = longer
    else words.push(char)
  }
  return words.map((word) => `=?UTF-8?B?${base64(word)}?=`).join("\r\n ")
}

/** A message file. X-Unsent makes Outlook open it as a draft; the mail app fills in the sender. */
export function eml(subject: string, body: string): string {
  return [
    `To: ${CONTACT_EMAIL}`,
    `Subject: ${encodeHeader(oneLine(subject))}`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    ...(base64(crlf(body)).match(/.{1,76}/g) ?? []),
    "",
  ].join("\r\n")
}
