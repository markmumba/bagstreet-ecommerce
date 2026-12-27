import { defineConfig, loadEnv, type HtmlTagDescriptor, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";
import { tanstackRouter } from "@tanstack/router-plugin/vite";

// Requests every page makes, and the ones only the home page adds. They must match the app's own
// requests exactly (useStorefrontHome({ limit: 48 }), useStorefrontHero) or the data loads twice.
const EVERY_PAGE_DATA = ["/api/storefront/home?limit=48"];
const HOME_DATA = ["/api/settings/storefront-hero"];
const HOME_ROUTE = "src/routes/index.tsx";

/**
 * Starts data requests from the HTML instead of after the JavaScript has loaded and run. Also writes
 * home.html: index.html plus what only the home page needs. Caddy serves it for "/".
 */
function earlyRequests(apiUrl: string): Plugin {
  const preloadData = (path: string): HtmlTagDescriptor => ({
    tag: "link",
    attrs: { rel: "preload", as: "fetch", crossorigin: "anonymous", href: `${apiUrl}${path}` },
    injectTo: "head-prepend",
  });

  return {
    name: "early-requests",
    apply: "build",
    enforce: "post",
    transformIndexHtml: () => EVERY_PAGE_DATA.map(preloadData),
    generateBundle: {
      order: "post",
      handler(_, bundle) {
        const index = bundle["index.html"];
        if (index?.type !== "asset") this.error("index.html was not built");

        // The home page's own code and everything it imports.
        const chunks = Object.values(bundle).filter((item) => item.type === "chunk");
        const home = chunks.find((c) => c.facadeModuleId?.includes(`${HOME_ROUTE}?tsr-split=component`));
        if (!home) this.error(`No chunk found for ${HOME_ROUTE}`);
        const entry = chunks.find((c) => c.isEntry);
        const files = [home.fileName, ...home.imports].filter((file) => file !== entry?.fileName);

        const tags = [
          ...HOME_DATA.map(
            (path) => `<link rel="preload" as="fetch" crossorigin="anonymous" href="${apiUrl}${path}">`,
          ),
          ...files.map((file) => `<link rel="modulepreload" crossorigin href="/${file}">`),
        ];
        const html = String(index.source).replace("</head>", `  ${tags.join("\n    ")}\n  </head>`);
        this.emitFile({ type: "asset", fileName: "home.html", source: html });
      },
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [
    earlyRequests(loadEnv(mode, __dirname).VITE_SERVER_URL || "http://localhost:3000"),
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    react(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
}));
