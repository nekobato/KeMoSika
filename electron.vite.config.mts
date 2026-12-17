import { resolve } from "path";
import { build } from "vite";
import { defineConfig, externalizeDepsPlugin } from "electron-vite";
import vue from "@vitejs/plugin-vue";
import svgLoader from "vite-svg-loader";

const aliases = {
  "@": resolve(__dirname, "./src/renderer/src"),
  "@shared": resolve(__dirname, "./src/shared")
};

/** Produce a standalone viewer in both dev and production, outside the Electron renderer. */
const browserDisplay = {
  name: "kemosika-browser-display",
  async buildStart() {
    await build({
      configFile: false,
      root: resolve("src/renderer"),
      base: "/kemo/",
      publicDir: false,
      plugins: [vue()],
      resolve: { alias: aliases },
      build: {
        outDir: resolve("out/kemo"),
        emptyOutDir: false,
        rolldownOptions: {
          input: resolve("src/renderer/kemo.html"),
          output: {
            entryFileNames: "assets/view.js",
            assetFileNames: "assets/view.[ext]"
          }
        }
      }
    });
  }
};

export default defineConfig({
  main: {
    plugins: [externalizeDepsPlugin(), browserDisplay],
    build: {
      lib: {
        entry: resolve("src/main/index.ts"),
        formats: ["es"]
      }
    },
    resolve: {
      alias: {
        "@shared": resolve(__dirname, "./src/shared")
      }
    }
  },
  preload: {
    plugins: [externalizeDepsPlugin({ exclude: ["@sentry/electron"] })]
  },
  renderer: {
    plugins: [vue(), svgLoader()],
    resolve: {
      alias: aliases
    },
    css: {
      preprocessorOptions: {
        scss: {
          api: "modern-compiler"
        }
      }
    }
  }
});
