import {createRequire} from "node:module";
import express from "express";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { visualizer } from "rollup-plugin-visualizer";
import { resolve } from "node:path";
import { generateV39UpdateHistory, listV39HistorySources } from "../scripts/generate-v39-update-history.mjs";

// The battle renderer builds these URLs at runtime. Serve them before the
// development proxy so the field also loads when only Vite is running.
function v39BattleFieldAssetsPlugin() {
  return {
    name: "v39-battle-field-assets",
    configureServer(server) {
      const base = server.config.base;
      server.middlewares.use(base + "assets/images/background", express.static(resolve("assets/images/background")));
      const config = express.static(resolve("config"));
      server.middlewares.use(base + "config", (req, res, next) => {
        if (req.url.split("?")[0] === "/v39-gacha-field.json") return config(req, res, next);
        next();
      });
    }
  };
}

// Generate before import resolution, and keep the generated JSON current in watch/dev modes.
function v39UpdateHistoryPlugin() {
  const source = resolve("docs/ALL_TASKS_UNIFIED.md");
  const output = resolve("config/v39-update-history.json");
  const generate = () => generateV39UpdateHistory({source, output});
  generate();
  return {
    name: "v39-update-history",
    buildStart() {
      for (const file of listV39HistorySources(source)) this.addWatchFile(file);
      generate();
    },
    configureServer(server) {
      server.watcher.add(listV39HistorySources(source));
    },
    handleHotUpdate({file,server}) {
      const sources = listV39HistorySources(source);
      if (sources.includes(resolve(file))) {
        server.watcher.add(sources);
        generate();
      }
    }
  };
}

export default defineConfig(({ mode }) => {
  createRequire(import.meta.url)("../scripts/v39-audio-catalog.cjs").syncAudioCatalog();
  const isTestOnMode = mode === "teston" || process.env.TEST_ON === "1";
  const isWatchMode = mode === "watch";
  const base = String(process.env.VITE_BASE_PATH || "/").trim() || "/";
  return {
    root: "frontend",
    base,
    define: {
      __V39_TEST_ON__: JSON.stringify(isTestOnMode)
    },
    plugins: [v39UpdateHistoryPlugin(), v39BattleFieldAssetsPlugin(), vue()],
    server: {
      host: true,
      port: 5173,
      proxy: {
        "/socket.io": {
          target: "http://localhost:3000",
          ws: true
        },
        "/health": "http://localhost:3000",
        "/api/local": "http://localhost:3000",
        "/assets": "http://localhost:3000",
        "/config": "http://localhost:3000",
        "/data": "http://localhost:3000"
      }
    },
    build: {
      outDir: "../web-vue-dist",
      emptyOutDir: !isWatchMode,
      rollupOptions: {
        input: resolve("frontend/index.html"),
        output: {
          entryFileNames: "assets/[name]-[hash].js",
          chunkFileNames: "assets/[name]-[hash].js",
          assetFileNames: "assets/[name]-[hash][extname]",
          manualChunks(id) {
            if (!id.includes("node_modules")) return null;
            if (id.includes("phaser")) return "vendor-phaser";
            if (id.includes("socket.io-client") || id.includes("engine.io-client")) return "vendor-socket";
            return "vendor-misc";
          }
        },
        plugins: [
          isTestOnMode
            ? visualizer({
                filename: "stats.html",
                template: "treemap",
                gzipSize: true,
                brotliSize: true,
                open: false
              })
            : null
        ].filter(Boolean)
      }
    }
  };
});
