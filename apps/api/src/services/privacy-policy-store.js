/**
 * Политика конфиденциальности: текст (документы из блоков) + PDF для скачивания.
 * Текст правится в админке, PDF загружается туда же; файл PDF — статика сайта (docs/).
 */

import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { docsDir, privacyPolicyDataPath } from "../paths.js";

const UPLOADED_PDF_PATTERN = /^privacy-policy-\d+\.pdf$/;
const MAX_TEXT = 20_000;

function readStore() {
  return JSON.parse(readFileSync(privacyPolicyDataPath, "utf8"));
}

function writeStore(data) {
  writeFileSync(privacyPolicyDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

export function getPrivacyPolicy() {
  return readStore();
}

function cleanText(value) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT);
}

/** Приводит блоки из админки к допустимому виду; пустые выбрасываем. */
function sanitizeBlocks(blocks) {
  if (!Array.isArray(blocks)) return [];
  return blocks
    .map((block) => {
      if (block?.type === "h2" || block?.type === "p") {
        const text = cleanText(block.text);
        return text ? { type: block.type, text } : null;
      }
      if (block?.type === "list") {
        const items = (Array.isArray(block.items) ? block.items : []).map(cleanText).filter(Boolean);
        return items.length ? { type: "list", items } : null;
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * @param {{ edition?: string, documents?: Array<{ title?: string, subtitle?: string[], blocks?: object[] }> }} input
 * @returns {{ ok: true, policy: object } | { ok: false, error: string }}
 */
export function updatePrivacyPolicyText(input) {
  const documents = (Array.isArray(input?.documents) ? input.documents : [])
    .map((doc) => ({
      title: cleanText(doc?.title),
      subtitle: (Array.isArray(doc?.subtitle) ? doc.subtitle : []).map(cleanText).filter(Boolean),
      blocks: sanitizeBlocks(doc?.blocks),
    }))
    .filter((doc) => doc.title || doc.blocks.length);

  if (documents.length === 0) {
    return { ok: false, error: "policy_empty" };
  }

  const current = readStore();
  const policy = {
    ...current,
    edition: input?.edition !== undefined ? cleanText(input.edition) : current.edition,
    documents,
    updatedAt: new Date().toISOString(),
  };
  writeStore(policy);
  return { ok: true, policy };
}

/**
 * Сохраняет новый PDF под новым именем (сбрасывает кеш браузеров), прежний
 * загруженный через админку файл удаляет. Исходный docs/privacy-policy.pdf не трогаем.
 * @param {Buffer} buffer
 * @param {string} [originalName]
 */
export function savePrivacyPolicyPdf(buffer, originalName) {
  if (!buffer || buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
    return { ok: false, error: "invalid_pdf" };
  }

  mkdirSync(docsDir, { recursive: true });
  const fileName = `privacy-policy-${Date.now()}.pdf`;
  writeFileSync(join(docsDir, fileName), buffer);

  const current = readStore();
  const previous = basename(String(current.pdfUrl ?? ""));
  if (UPLOADED_PDF_PATTERN.test(previous) && previous !== fileName) {
    const previousPath = join(docsDir, previous);
    if (existsSync(previousPath)) unlinkSync(previousPath);
  }

  const downloadName = cleanText(originalName).toLowerCase().endsWith(".pdf")
    ? cleanText(originalName)
    : current.pdfFileName;

  const policy = {
    ...current,
    pdfUrl: `docs/${fileName}`,
    pdfFileName: downloadName || "privacy-policy.pdf",
    updatedAt: new Date().toISOString(),
  };
  writeStore(policy);
  return { ok: true, policy };
}
