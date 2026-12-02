import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { manifest, renderBar } from "./manifest.js";

const root = fileURLToPath(new URL(".", import.meta.url));

function barArtifact() {
  return {
    name: "cfsm-bar-artifact",
    generateBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((item) => item.type === "chunk");
      const entry = chunks.find((item) => item.isEntry);
      if (chunks.length !== 1 || !entry) {
        this.error("Build the Metrix.Bar dashboard as one Worker chunk.");
      }
      const source = renderBar(manifest, entry.code);
      delete bundle[entry.fileName];
      this.emitFile({
        type: "asset",
        fileName: "cf-server-monitor.bar",
        source,
      });
    },
  };
}

export default defineConfig({
  root,
  plugins: [barArtifact()],
  define: {
    "process.env.NODE_ENV": JSON.stringify("production"),
  },
  build: {
    target: "es2022",
    minify: false,
    sourcemap: false,
    outDir: "dist",
    emptyOutDir: true,
    lib: {
      entry: "src/index.js",
      formats: ["es"],
      fileName: "worker",
    },
  },
});