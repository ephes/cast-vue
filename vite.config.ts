import { resolve } from "path";
import { defineConfig, type Plugin } from "vite";
import Vue from "@vitejs/plugin-vue";
import type { UserConfig as VitestUserConfigInterface } from "vitest/config"

const vitestConfig: VitestUserConfigInterface = {
  test: {
    globals: true,
    environment: "jsdom",
    css: { include: [/\.css\?raw$/] },
  },
}

// The Vite server port. Set CAST_VUE_VITE_PORT to run beside other Vite
// servers, for example 5175 in django-cast's example project.
const devPort = Number(process.env.CAST_VUE_VITE_PORT || 5173)

// Django pages load the development assets from Vite, so asset URLs inside
// the development CSS (the fonts) must name the Vite server instead of
// Django's origin. The origin follows the port Vite actually listens on,
// which is the next free one when the configured port is taken.
function devAssetOrigin(): Plugin {
  return {
    name: "cast-vue-dev-asset-origin",
    configureServer(server) {
      server.httpServer?.once("listening", () => {
        const address = server.httpServer?.address()
        if (address && typeof address === "object") {
          (server.config.server as { origin?: string }).origin = `http://localhost:${address.port}`
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [Vue(), devAssetOrigin()],
  test: vitestConfig.test,
  root: resolve("./cast_vue/static/src/"),
  base: "/static/",
  experimental: {
    // Fonts referenced from the stylesheet are emitted next to it. A relative
    // URL keeps them reachable under any STATIC_URL and the "cast_vue/" prefix.
    renderBuiltUrl(_filename, { hostType }) {
      if (hostType === "css") return { relative: true };
    },
  },
  server: {
    host: "0.0.0.0",
    port: devPort,
    open: false,
    watch: {
      usePolling: true,
      disableGlobbing: false,
    },
  },
  resolve: {
    extensions: [".js", ".json", ".ts"],
    alias: {
      "@": resolve("./cast_vue/static/src/js/cast_vue"),
    },
  },
  build: {
    outDir: resolve("./cast_vue/static/cast_vue"),
    assetsDir: "",
    manifest: "manifest.json",
    emptyOutDir: true,
    target: "es2015",
    rollupOptions: {
      input: {
        main: resolve("./cast_vue/static/src/js/cast_vue/main.ts"),
      },
      output: {
        chunkFileNames: undefined,
      },
    },
  },
})
