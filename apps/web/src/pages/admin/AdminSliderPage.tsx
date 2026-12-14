import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminCreateHeroSlide,
  adminDeleteHeroSlide,
  adminFetchHeroSlides,
  adminReorderHeroSlides,
  adminUpdateHeroSlide,
} from "../../api/admin-client";
import { AdminConfirmDialog } from "../../components/admin/AdminConfirmDialog";
import { AdminSaveBar } from "../../components/admin/AdminSaveBar";
import { AdminSlideEditor } from "../../components/admin/AdminSlideEditor";
import { HERO_SLIDE_IMAGE_SPECS, heroImageSpecLabel } from "../../data/hero-slide-specs";
import type { HeroSlide } from "../../types/hero-slide";

export function AdminSliderPage() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const pendingPatches = useRef<Map<string, Partial<HeroSlide>>>(new Map());
  const [dirty, setDirty] = useState(false);

  const loadSlides = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchHeroSlides();
      setSlides(data.slides);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSlides();
  }, [loadSlides]);

  function stageChange(id: string, patch: Partial<HeroSlide>) {
    setSlides((prev) => prev.map((slide) => (slide.id === id ? { ...slide, ...patch } : slide)));

    const existing = pendingPatches.current.get(id) ?? {};
    pendingPatches.current.set(id, { ...existing, ...patch });
    setDirty(true);
  }

  async function handleSaveAll() {
    if (pendingPatches.current.size === 0) return;
    setSaving(true);
    setSaveError(null);

    const entries = [...pendingPatches.current.entries()];
    try {
      const results = await Promise.all(
        entries.map(([id, patch]) => adminUpdateHeroSlide(id, patch)),
      );
      setSlides((prev) =>
        prev.map((slide) => {
          const saved = results.find((r) => r.slide.id === slide.id);
          return saved ? saved.slide : slide;
        }),
      );
      for (const [id] of entries) pendingPatches.current.delete(id);
      setDirty(pendingPatches.current.size > 0);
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
      const { slide } = await adminCreateHeroSlide({});
      setSlides((prev) => [...prev, slide]);
      setMessage("Слайд создан");
    } catch {
      setMessage("Не удалось создать слайд");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTargetId) return;
    const id = deleteTargetId;

    setBusyId(id);
    try {
      await adminDeleteHeroSlide(id);
      setSlides((prev) => prev.filter((slide) => slide.id !== id));
      setDeleteTargetId(null);
      setMessage("Слайд удалён");
    } catch {
      setMessage("Не удалось удалить");
    } finally {
      setBusyId(null);
    }
  }

  async function handleMove(id: string, delta: -1 | 1) {
    const index = slides.findIndex((slide) => slide.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= slides.length) return;

    const previous = slides;
    const next = [...slides];
    [next[index], next[target]] = [next[target], next[index]];
    setSlides(next);
    setBusyId("__reorder");

    try {
      const { slides: saved } = await adminReorderHeroSlides(next.map((slide) => slide.id));
      setSlides(saved);
      setMessage("Порядок сохранён");
    } catch {
      setSlides(previous);
      setMessage("Не удалось изменить порядок");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Слайдер</h1>
          <p className="admin-page__desc">
            Баннеры на главной. Меняйте порядок кнопками ↑ ↓ — так же отображается на сайте.
            Загружайте <strong>два отдельных фото</strong> на каждый слайд — для ПК и для телефона.
            Изображения автоматически конвертируются в WebP. Текстовые поля сохраняются кнопкой
            «Сохранить изменения» внизу справа.
          </p>
          <ul className="admin-page__spec-list">
            <li>
              <strong>{HERO_SLIDE_IMAGE_SPECS.desktop.label}:</strong>{" "}
              {heroImageSpecLabel(HERO_SLIDE_IMAGE_SPECS.desktop)}
            </li>
            <li>
              <strong>{HERO_SLIDE_IMAGE_SPECS.mobile.label}:</strong>{" "}
              {heroImageSpecLabel(HERO_SLIDE_IMAGE_SPECS.mobile)}
            </li>
          </ul>
        </div>
        <button
          type="button"
          className="admin-page__primary"
          onClick={() => void handleCreate()}
          disabled={busyId === "__create"}
        >
          + Добавить слайд
        </button>
      </header>

      {message ? <p className="admin-page__toast">{message}</p> : null}

      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {!loading && slides.length === 0 ? (
        <div className="admin-page__empty">
          <p>Слайдов пока нет.</p>
          <button type="button" className="admin-page__primary" onClick={() => void handleCreate()}>
            Создать первый слайд
          </button>
        </div>
      ) : null}

      <div className="admin-slide-list">
        {slides.map((slide, index) => (
          <AdminSlideEditor
            key={slide.id}
            slide={slide}
            position={index + 1}
            total={slides.length}
            busy={busyId === slide.id || busyId === "__reorder"}
            canMoveUp={index > 0}
            canMoveDown={index < slides.length - 1}
            onMoveUp={() => void handleMove(slide.id, -1)}
            onMoveDown={() => void handleMove(slide.id, 1)}
            onChange={(patch) => stageChange(slide.id, patch)}
            onDelete={() => setDeleteTargetId(slide.id)}
            onImageUploaded={(updated) =>
              setSlides((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
            }
          />
        ))}
      </div>

      <AdminConfirmDialog
        open={deleteTargetId != null}
        title="Удалить слайд?"
        message="Слайд будет удалён вместе с загруженными фото. Это действие нельзя отменить."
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
