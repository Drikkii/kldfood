import { cpSync, existsSync } from "node:fs";
import https from "node:https";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const webDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(webDir, "../..");

/** GitHub Pages: VITE_BASE_PATH=/kldfood/ · Beget (свой домен): / */
const base = process.env.VITE_BASE_PATH ?? "/";

/**
 * Куда dev-сервер шлёт /api. По умолчанию — локальный Node (:3001).
 * API_PROXY_TARGET=https://firefood39.ru — боевой PHP-API на хостинге;
 * API_PROXY_IP=203.0.113.10 — ходить на этот IP в обход DNS (пока домен не переключился).
 */
function apiProxy() {
  const target = process.env.API_PROXY_TARGET ?? "http://127.0.0.1:3001";
  const ip = process.env.API_PROXY_IP;
  const agent = ip
    ? new https.Agent({
        keepAlive: true, // не открывать TLS заново на каждый запрос (+0,25 с из Батуми)
        lookup: (_host, opts, cb) =>
          (opts as { all?: boolean }).all ? cb(null, [{ address: ip, family: 4 }] as never, 4) : cb(null, ip, 4),
      })
    : undefined;
  return { target, changeOrigin: true, secure: !ip, ...(agent ? { agent } : {}) };
}

/** Сборка по умолчанию: корень репо /dist (для gh-pages и Beget) */
const outDir = process.env.VITE_OUT_DIR ?? join(repoRoot, "dist");

export default defineConfig({
  publicDir: join(webDir, "public"),
  base,
  plugins: [
    react(),
    {
      name: "spa-fallback-404",
      closeBundle() {
        const index = join(outDir, "index.html");
        if (existsSync(index)) {
          cpSync(index, join(outDir, "404.html"));
        }
      },
    },
  ],
  resolve: {
    alias: {
      "@": join(webDir, "src"),
    },
  },
  server: {
    host: true,
    port: 5173,
    strictPort: false,
    proxy: {
      "/api": apiProxy(),
      // С боевым API фото и PDF из админки лежат на сервере — берём их оттуда же.
      // Есть такой файл локально — отдаём с диска (быстро), нет (загружен через админку) — с сервера.
      ...(process.env.API_PROXY_TARGET
        ? Object.fromEntries(
            ["/images", "/docs"].map((prefix) => [
              prefix,
              {
                ...apiProxy(),
                bypass: (req: { url?: string }) => {
                  const file = decodeURIComponent((req.url ?? "").split("?")[0]);
                  return existsSync(join(webDir, "public", file)) ? req.url : undefined;
                },
              },
            ]),
          )
        : {}),
    },
  },
  build: {
    outDir,
    emptyOutDir: true,
  },
  preview: {
    host: true,
    port: 4173,
    strictPort: false,
  },
});
