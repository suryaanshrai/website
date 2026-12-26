// `npm run dev` only: mounts the widget on a bare page, pointed at a local bot server.
import { set } from "./store"
import { mount } from "./widget"

const host = document.getElementById("root")!
host.dataset.api = "http://localhost:7860"
host.dataset.mascot = "/idle.webp"
mount(host)
set({ open: true })
