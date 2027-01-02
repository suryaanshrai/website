# Chat widget

The chat window of suryaansh.dev (Pratibimb): React in a shadow root, so the styles of the site and of the
widget never touch each other. It talks to the bot server over HTTP and SSE; `src/stream.ts` holds every call.

- `src/widget.tsx`: entry point, mounts the chat on `<div id="surya-chat">`
- `src/App.tsx`: the window. `EmailCard`, `MatchCard`, `MatchForm`, `Register` and `ResumeCard` are its parts
- `src/store.ts`: the state, outside React and copied to sessionStorage, so a chat survives page changes and reloads
- `src/markdown.tsx`: turns answers into React nodes, never into HTML
- `src/components/ui`: shadcn components (`npx shadcn@latest add <name>`)

The launcher button and "Ask Patts about this" belong to the page, not to this folder:
`quartz/components/ChatWidget.tsx` and `quartz/components/scripts/chatWidget.inline.ts`.

```bash
npm run dev        # the widget on an empty page, with a bot server on localhost:7860
npm run lint
npm run build      # type check, then ../quartz/static/chat/widget.js
```

Commit `widget.js` together with its sources. The tests are in `scripts/chat-widget.test.ts`; `npm test` in the
folder above runs them.
