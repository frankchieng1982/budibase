import { svelte } from "@sveltejs/vite-plugin-svelte"
import replace from "@rollup/plugin-replace"
import { defineConfig, loadEnv } from "vite"
import { viteStaticCopy } from "vite-plugin-static-copy"
import path from "path"
import { fileURLToPath } from "url"
import typescript from "@rollup/plugin-typescript"

const ignoredWarnings = [
  "unused-export-let",
  "css-unused-selector",
  "module-script-reactive-declaration",
  "a11y-no-onchange",
  "a11y-click-events-have-key-events",
  "element_invalid_self_closing_tag",
]

const copyFonts = dest =>
  viteStaticCopy({
    targets: [
      {
        src: "./assets/source-sans-3",
        dest,
      },
      {
        src: "./assets/phosphor-icons",
        dest,
      },
      {
        src: "./assets/inter",
        dest,
      },
      {
        src: "./assets/rest-template-icons",
        dest,
      },
      {
        src: "../../node_modules/remixicon/fonts/*",
        dest,
      },
    ],
  })

export default defineConfig(({ mode }) => {
  const isProduction = mode === "production"
  const isTest = mode === "test"
  const env = loadEnv(mode, process.cwd())
  const __dirname = path.dirname(fileURLToPath(import.meta.url))

  const devOnlyPlugins = [
    copyFonts("builder/fonts"),
  ]

  const nonTestPlugins = [
    copyFonts("fonts"),
  ]

  return {
    test: {
      setupFiles: ["./vitest.setup.js"],
      globals: true,
      environment: "jsdom",
    },
    server: {
      fs: {
        strict: false,
      },
      hmr: {
        protocol: env.VITE_HMR_PROTOCOL || "ws",
        clientPort: env.VITE_HMR_CLIENT_PORT || 3000,
        path: env.VITE_HMR_PATH || "/",
      },
      port: 3000,
    },
    base: "/builder/",
    build: {
      minify: isProduction,
      outDir: "../server/builder",
      sourcemap: !isProduction,
    },
    plugins: [
      typescript({ outDir: "../server/builder/dist" }),
      svelte({
        configFile: path.resolve(__dirname, "svelte.config.mjs"),
        emitCss: true,
        onwarn: (warning, handler) => {
          if (!ignoredWarnings.includes(warning.code)) {
            handler(warning)
          }
        },
      }),
      replace({
        preventAssignment: true,
        "process.env.NODE_ENV": JSON.stringify(
          isProduction ? "production" : "development"
        ),
        "process.env.POSTHOG_TOKEN": JSON.stringify(process.env.POSTHOG_TOKEN),
      }),
      ...(isTest ? [] : nonTestPlugins),
      ...(isProduction || isTest ? [] : devOnlyPlugins),
    ],
    optimizeDeps: {
      // Let vite-plugin-svelte manage Svelte library prebundling
      exclude: ["@roxi/routify", "fsevents"],
    },
    resolve: {
      conditions:
        mode === "test"
          ? ["browser"]
          : !isProduction
            ? ["svelte", "development", "browser", "default"]
            : ["svelte", "production", "browser", "default"],

      dedupe: ["@roxi/routify", "svelte"],
      alias: {
        "@budibase/types": path.resolve(__dirname, "../types/src"),
        "@budibase/shared-core": path.resolve(__dirname, "../shared-core/src"),
        "@budibase/bbui": path.resolve(__dirname, "../bbui/src"),
        "@": path.resolve(__dirname, "src"),
        assets: path.resolve(__dirname, "assets"),
      },
    },
  }
})
