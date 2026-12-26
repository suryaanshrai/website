import { QuartzComponent, QuartzComponentConstructor } from "./types"
// @ts-ignore
import script from "./scripts/chatWidget.inline"
// @ts-ignore
import styles from "./styles/chatWidget.scss"

interface Options {
  /** Base URL of the surya-bot server. */
  apiUrl: string
}

// Only the launcher is server-rendered, and it stays hidden until the server says it can answer.
// The chat itself is a separate React bundle (website/chat-widget ->
// /static/chat/widget.js) that the inline script loads on first use and mounts
// in a shadow root on #surya-chat.
export default ((opts: Options) => {
  const ChatWidget: QuartzComponent = () => (
    <>
      <button
        type="button"
        id="surya-chat-launcher"
        class="surya-chat-launcher"
        aria-label="Chat with Pratibimb"
        aria-expanded="false"
        hidden
        data-magnet
      >
        <img src="/static/mascot/idle.webp" alt="" width="56" height="56" />
        <span class="surya-chat-hint" aria-hidden="true">
          Ask Patts about Suryaansh
        </span>
      </button>
      <div
        id="surya-chat"
        data-api={opts.apiUrl}
        data-src="/static/chat/widget.js"
        data-mascot="/static/mascot/idle.webp"
      />
    </>
  )

  ChatWidget.afterDOMLoaded = script
  ChatWidget.css = styles
  return ChatWidget
}) satisfies QuartzComponentConstructor<Options>
