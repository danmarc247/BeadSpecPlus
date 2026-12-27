import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { serveSample } from "./vite.sample.serve.ts";

const playwright = process.env.BEADSPEC_PLAYWRIGHT === "1";
const port = Number(process.env.DEMO_PORT ?? 5199);

/** index.html is the real app, which only works inside Tauri. Send visitors to the demo. */
const openDemoPage: Plugin = {
  name: "open-demo-page",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      const [path, query] = (req.originalUrl ?? "").split("?");
      // A fulfilled Playwright route closes immediately, triggering reconnects
      // and invalidating cached lists. Keep the fixture open until the tab leaves.
      if (playwright && path === "/api/events" && req.method === "GET") {
        res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store" });
        res.write("event: ready\ndata: {}\n\n");
        return;
      }
      if (path !== "/") return next();
      res.writeHead(302, { Location: `/demo.html${query ? `?${query}` : ""}` }).end();
    });
  },
};

// The app in a normal browser with a fake backend (src/demo). Development only:
// `vite build` uses vite.config.ts, which does not know about demo.html.
export default defineConfig({
  plugins: [react(), openDemoPage, serveSample()],
  clearScreen: false,
  cacheDir: "node_modules/.vite-demo",
  // Find every dependency at startup, so the page does not reload while a test runs.
  optimizeDeps: { entries: ["demo.html", "src/main.tsx", "src/quick-capture.tsx"] },
  server: {
    port,
    strictPort: true,
    host: "127.0.0.1",
    // A concurrent docs build writes HTML files that otherwise reload every test tab.
    watch: playwright ? null : { ignored: ["**/src-tauri/**", "**/build/**"] },
  },
});
