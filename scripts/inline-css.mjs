import { readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Встраивает собранный Vite CSS-бандл прямо в <head> вместо блокирующего
 * <link rel="stylesheet"> — убирает отдельный сетевой запрос за CSS на
 * старте (тот самый "запрос, блокирующий отрисовку страницы", ~410 мс).
 * Компромисс: CSS перестаёт кешироваться отдельным файлом на год — но
 * реальный кеш на хостинге (Beget, nginx перед Apache) и так капается на
 * 7 дней независимо от .htaccess, так что потеря небольшая, а выигрыш в
 * первой отрисовке есть при каждом заходе.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const distDir = join(root, "dist");
const indexPath = join(distDir, "index.html");

let html = readFileSync(indexPath, "utf8");

const linkRe = /<link rel="stylesheet" crossorigin href="(\/assets\/[^"]+\.css)">/;
const match = html.match(linkRe);

if (!match) {
  console.log("inline-css: не найден <link rel=stylesheet> — пропуск");
  process.exit(0);
}

const cssRelUrl = match[1];
const cssPath = join(distDir, cssRelUrl.replace(/^\//, ""));
const css = readFileSync(cssPath, "utf8");

html = html.replace(linkRe, `<style>${css}</style>`);
writeFileSync(indexPath, html);
unlinkSync(cssPath);

console.log(`inline-css: встроено ${(css.length / 1024).toFixed(1)} KiB из ${cssRelUrl}`);
