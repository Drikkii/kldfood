import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminCreateVacancy,
  adminDeleteVacancy,
  adminFetchVacancies,
  adminReorderVacancies,
  adminUpdateVacancy,
} from "../../api/admin-client";
import { AdminConfirmDialog } from "../../components/admin/AdminConfirmDialog";
import { AdminSaveBar } from "../../components/admin/AdminSaveBar";
import {
  AdminVacancyEditor,
  vacancyToPatch,
} from "../../components/admin/AdminVacancyEditor";
import type { CareerVacancy } from "../../types/career";

export function AdminCareerPage() {
  const [vacancies, setVacancies] = useState<CareerVacancy[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const vacanciesRef = useRef<CareerVacancy[]>([]);
  const dirtyIds = useRef<Set<string>>(new Set());

  vacanciesRef.current = vacancies;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchVacancies();
      setVacancies(data.vacancies);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function handleChange(id: string, patch: Partial<CareerVacancy>) {
    setVacancies((prev) =>
      prev.map((vacancy) => (vacancy.id === id ? { ...vacancy, ...patch } : vacancy)),
    );
    dirtyIds.current.add(id);
    setDirty(true);
  }

  async function handleSaveAll() {
    if (dirtyIds.current.size === 0) return;
    setSaving(true);
    setSaveError(null);

    const ids = [...dirtyIds.current];
    try {
      const results = await Promise.all(
        ids.map((id) => {
          const current = vacanciesRef.current.find((vacancy) => vacancy.id === id);
          return current ? adminUpdateVacancy(id, vacancyToPatch(current)) : null;
        }),
      );
      setVacancies((prev) =>
        prev.map((item) => {
          const saved = results.find((r) => r && r.vacancy.id === item.id);
          return saved ? saved.vacancy : item;
        }),
      );
      for (const id of ids) dirtyIds.current.delete(id);
      setDirty(dirtyIds.current.size > 0);
      setMessage("Сохранено");
    } catch {
      setSaveError("Не удалось сохранить изменения");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreate() {
    setBusyId("__create");
    try {
      const { vacancy } = await adminCreateVacancy({});
      setVacancies((prev) => [
        ...prev,
        {
          ...vacancy,
          requirements: vacancy.requirements.length > 0 ? vacancy.requirements : [""],
          conditions: vacancy.conditions.length > 0 ? vacancy.conditions : [""],
        },
      ]);
      setMessage("Вакансия создана");
    } catch {
      setMessage("Не удалось создать вакансию");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTargetId) return;
    const id = deleteTargetId;

    setBusyId(id);
    try {
      await adminDeleteVacancy(id);
      setVacancies((prev) => prev.filter((vacancy) => vacancy.id !== id));
      setDeleteTargetId(null);
      setMessage("Вакансия удалена");
    } catch {
      setMessage("Не удалось удалить");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(id: string, delta: -1 | 1) {
    const index = vacancies.findIndex((vacancy) => vacancy.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= vacancies.length) return;

    const previous = vacancies;
    const next = [...vacancies];
    [next[index], next[target]] = [next[target], next[index]];
    setVacancies(next);
    setBusyId("__reorder");

    try {
      const { vacancies: saved } = await adminReorderVacancies(next.map((vacancy) => vacancy.id));
      setVacancies(saved);
      setMessage("Порядок сохранён");
    } catch {
      setVacancies(previous);
      setMessage("Не удалось изменить порядок");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Карьера</h1>
          <p className="admin-page__desc">
            Управление вакансиями на странице «Карьера». Изменения сохраняются кнопкой
            «Сохранить изменения» внизу справа. Кнопка «Откликнуться» на сайте подставляет
            должность из карточки вакансии.
          </p>
        </div>
        <button
          type="button"
          className="admin-page__primary"
          disabled={busyId === "__create"}
          onClick={() => void handleCreate()}
        >
          {busyId === "__create" ? "Создание…" : "+ Новая вакансия"}
        </button>
      </header>

      {message ? <p className="admin-page__toast">{message}</p> : null}
      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {!loading && vacancies.length === 0 ? (
        <div className="admin-page__empty">
          <p>Вакансий пока нет. Создайте первую.</p>
        </div>
      ) : null}

      <div className="admin-slide-list">
        {vacancies.map((vacancy, index) => (
          <AdminVacancyEditor
            key={vacancy.id}
            vacancy={vacancy}
            position={index + 1}
            total={vacancies.length}
            busy={busyId === vacancy.id}
            canMoveUp={index > 0}
            canMoveDown={index < vacancies.length - 1}
            onMoveUp={() => void handleMove(vacancy.id, -1)}
            onMoveDown={() => void handleMove(vacancy.id, 1)}
            onChange={(patch) => handleChange(vacancy.id, patch)}
            onDelete={() => setDeleteTargetId(vacancy.id)}
          />
        ))}
      </div>

      <AdminConfirmDialog
        open={deleteTargetId != null}
        title="Удалить вакансию?"
        message="Вакансия будет удалена без возможности восстановления."
        busy={deleteTargetId != null && busyId === deleteTargetId}
        onCancel={() => {
          if (busyId === deleteTargetId) return;
          setDeleteTargetId(null);
        }}
        onConfirm={() => void confirmDelete()}
      />

      <AdminSaveBar dirty={dirty} saving={saving} error={saveError} onSave={() => void handleSaveAll()} />
    </div>
  );
}
