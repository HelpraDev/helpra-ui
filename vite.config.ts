import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const rootDir = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    lib: {
      entry: {
        index: path.resolve(rootDir, "src/index.ts"),
        "primitives/index": path.resolve(rootDir, "src/primitives/index.ts"),
        "workspace/index": path.resolve(rootDir, "src/workspace/index.ts"),
        "patterns/index": path.resolve(rootDir, "src/patterns/index.ts"),
        "tokens/index": path.resolve(rootDir, "src/tokens/index.ts")
      },
      formats: ["es"]
    },
    rollupOptions: {
      external: [
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
        "lucide-react"
      ],
      output: {
        entryFileNames: "[name].js",
        chunkFileNames: "chunks/[name]-[hash].js"
      }
    }
  }
});
