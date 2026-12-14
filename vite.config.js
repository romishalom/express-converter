import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";

export default defineConfig({
  base: "./",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        sidepanel: "sidepanel.html"
      }
    }
  },
  plugins: [
    viteStaticCopy({
      targets: [
        { src: "manifest.json", dest: "." },
        { src: "style.css", dest: "." },
        { src: "background.js", dest: "." },
        { src: "icons/*", dest: "icons" },
        {
          src: "node_modules/pdfjs-dist/build/pdf.worker.min.mjs",
          dest: "."
        }
      ]
    })
  ]
});