import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { vacanciesDataPath } from "../paths.js";

function readStore() {
  const raw = readFileSync(vacanciesDataPath, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  writeFileSync(vacanciesDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function normalizeAdminStringList(value) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item ?? "").trim());
}

function sanitizeVacancyForPublic(vacancy) {
  return {
    ...vacancy,
    requirements: vacancy.requirements.map((item) => String(item).trim()).filter(Boolean),
    conditions: vacancy.conditions.map((item) => String(item).trim()).filter(Boolean),
  };
}

function sortVacancies(vacancies) {
  return [...vacancies].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
}

export function listVacancies() {
  const { vacancies } = readStore();
  return sortVacancies(vacancies);
}

export function listPublicVacancies() {
  return listVacancies().map(sanitizeVacancyForPublic);
}

export function getVacancy(id) {
  return listVacancies().find((vacancy) => vacancy.id === id) ?? null;
}

export function createVacancy(input = {}) {
  const store = readStore();
  const maxSort = store.vacancies.reduce((max, item) => Math.max(max, item.sort ?? 0), -1);
  const vacancy = {
    id: `vacancy-${randomUUID().slice(0, 8)}`,
    title: String(input.title ?? "Новая вакансия").trim() || "Новая вакансия",
    salaryFrom: Math.max(0, Number(input.salaryFrom) || 0),
    experience: String(input.experience ?? "от 1 года").trim(),
    employment: String(input.employment ?? "Полный день").trim(),
    schedule: String(input.schedule ?? "5/2").trim(),
    requirements: normalizeAdminStringList(input.requirements),
    conditions: normalizeAdminStringList(input.conditions),
    sort: maxSort + 1,
  };
  store.vacancies.push(vacancy);
  writeStore(store);
  return vacancy;
}

export function updateVacancy(id, patch) {
  const store = readStore();
  const index = store.vacancies.findIndex((item) => item.id === id);
  if (index < 0) return null;

  const current = store.vacancies[index];
  const next = {
    ...current,
    ...(patch.title !== undefined
      ? { title: String(patch.title).trim() || current.title }
      : {}),
    ...(patch.salaryFrom !== undefined
      ? { salaryFrom: Math.max(0, Number(patch.salaryFrom) || 0) }
      : {}),
    ...(patch.experience !== undefined ? { experience: String(patch.experience).trim() } : {}),
    ...(patch.employment !== undefined ? { employment: String(patch.employment).trim() } : {}),
    ...(patch.schedule !== undefined ? { schedule: String(patch.schedule).trim() } : {}),
    ...(patch.requirements !== undefined
      ? { requirements: normalizeAdminStringList(patch.requirements) }
      : {}),
    ...(patch.conditions !== undefined
      ? { conditions: normalizeAdminStringList(patch.conditions) }
      : {}),
    ...(patch.sort !== undefined ? { sort: Number(patch.sort) } : {}),
  };

  store.vacancies[index] = next;
  writeStore(store);
  return next;
}

export function deleteVacancy(id) {
  const store = readStore();
  const index = store.vacancies.findIndex((item) => item.id === id);
  if (index < 0) return null;
  const [removed] = store.vacancies.splice(index, 1);
  writeStore(store);
  return removed;
}

/**
 * @param {string[]} orderedIds
 * @returns {object[] | null}
 */
export function reorderVacancies(orderedIds) {
  if (!Array.isArray(orderedIds) || orderedIds.length === 0) return null;

  const store = readStore();
  const byId = new Map(store.vacancies.map((item) => [item.id, item]));
  if (orderedIds.length !== byId.size) return null;

  const seen = new Set();
  const reordered = [];

  for (const id of orderedIds) {
    if (typeof id !== "string" || seen.has(id) || !byId.has(id)) return null;
    seen.add(id);
    reordered.push(byId.get(id));
  }

  reordered.forEach((vacancy, index) => {
    vacancy.sort = index;
  });

  store.vacancies = reordered;
  writeStore(store);
  return listVacancies();
}
