import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// `npm run build` emits one file, ../quartz/static/chat/widget.js (CSS is inlined
// into it and injected into the widget's shadow root), which Quartz serves at
// /static/chat/widget.js.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
  define: { "process.env.NODE_ENV": JSON.stringify("production") }, // lib mode does not set it
  build: {
    outDir: "../quartz/static/chat",
    emptyOutDir: true,
    lib: { entry: resolve(import.meta.dirname, "src/widget.tsx"), formats: ["es"], fileName: () => "widget.js" },
  },
})
