import { Link } from "react-router-dom";
import { useRef, useState } from "react";
import {
  HERO_SLIDE_IMAGE_SPECS,
  heroImageSpecFormats,
  heroImageSpecLabel,
  type HeroImageSpec,
} from "../../data/hero-slide-specs";
import type { HeroImageVariant, HeroSlide } from "../../types/hero-slide";
import { adminUploadHeroSlideImage } from "../../api/admin-client";
import { heroSlidePromoPath } from "../../utils/hero-slide-link";
import { publicAssetUrl } from "../../utils/public-asset-url";

type AdminSlideEditorProps = {
  slide: HeroSlide;
  position: number;
  total: number;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onChange: (patch: Partial<HeroSlide>) => void;
  onDelete: () => void;
  onImageUploaded: (slide: HeroSlide) => void;
};

type ImageSlotProps = {
  spec: HeroImageSpec;
  imageUrl?: string | null;
  busy: boolean;
  onPick: (file: File) => void;
};

function ImageSlot({ spec, imageUrl, busy, onPick }: ImageSlotProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const resolved = publicAssetUrl(imageUrl ?? undefined);

  return (
    <div className="admin-slide-editor__image-slot">
      <div className="admin-slide-editor__image-head">
        <span className="admin-slide-editor__image-label">{spec.label}</span>
        <span className="admin-slide-editor__image-size">{heroImageSpecLabel(spec)}</span>
        <span className="admin-slide-editor__image-formats">{heroImageSpecFormats(spec)}</span>
        <span className="admin-slide-editor__image-hint">{spec.note}</span>
      </div>
      <button
        type="button"
        className={`admin-slide-editor__image-preview${resolved ? " admin-slide-editor__image-preview--filled" : " admin-slide-editor__image-preview--empty"}`}
        style={
          resolved
            ? { backgroundImage: `url(${resolved})` }
            : undefined
        }
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        <span className="admin-slide-editor__image-action">
          {resolved ? "Заменить фото" : "Загрузить фото"}
        </span>
      </button>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="visually-hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
    </div>
  );
}

export function AdminSlideEditor({
  slide,
  position,
  total,
  busy,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onChange,
  onDelete,
  onImageUploaded,
}: AdminSlideEditorProps) {
  const [uploading, setUploading] = useState<HeroImageVariant | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function uploadImage(variant: HeroImageVariant, file: File) {
    setError(null);
    setUploading(variant);
    try {
      const { slide: updated } = await adminUploadHeroSlideImage(slide.id, variant, file);
      onImageUploaded(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "upload_failed");
    } finally {
      setUploading(null);
    }
  }

  const slotBusy = busy || uploading != null;

  return (
    <article className="admin-slide-editor">
      <header className="admin-slide-editor__header">
        <div className="admin-slide-editor__header-main">
          <span className="admin-slide-editor__position">
            Слайд {position} из {total}
          </span>
          <h3 className="admin-slide-editor__id">{slide.id}</h3>
        </div>
        <div className="admin-slide-editor__header-actions">
          <div className="admin-slide-editor__reorder">
            <button
              type="button"
              className="admin-slide-editor__reorder-btn"
              aria-label="Переместить выше"
              disabled={slotBusy || !canMoveUp}
              onClick={onMoveUp}
            >
              ↑
            </button>
            <button
              type="button"
              className="admin-slide-editor__reorder-btn"
              aria-label="Переместить ниже"
              disabled={slotBusy || !canMoveDown}
              onClick={onMoveDown}
            >
              ↓
            </button>
          </div>
          <button
            type="button"
            className="admin-slide-editor__delete"
            onClick={onDelete}
            disabled={slotBusy}
          >
            Удалить
          </button>
        </div>
      </header>

      <div className="admin-slide-editor__fields">
        <label className="admin-field">
          <span className="admin-field__label">Заголовок</span>
          <input
            className="admin-field__input"
            value={slide.title}
            disabled={slotBusy}
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </label>

        <label className="admin-field">
          <span className="admin-field__label">Текст на слайде (короткий)</span>
          <textarea
            className="admin-field__textarea"
            rows={2}
            value={slide.subtitle ?? ""}
            disabled={slotBusy}
            onChange={(event) => onChange({ subtitle: event.target.value })}
          />
        </label>

        <label className="admin-field admin-field--checkbox">
          <input
            type="checkbox"
            checked={Boolean(slide.hasPage)}
            disabled={slotBusy}
            onChange={(event) =>
              onChange({
                hasPage: event.target.checked,
                ...(event.target.checked ? { link: "" } : {}),
              })
            }
          />
          <span>Создать страницу (клик по слайду откроет описание)</span>
        </label>

        {slide.hasPage ? (
          <>
            <label className="admin-field">
              <span className="admin-field__label">Текст страницы</span>
              <textarea
                className="admin-field__textarea admin-field__textarea--tall"
                rows={8}
                value={slide.pageContent ?? ""}
                disabled={slotBusy}
                placeholder="Подробное описание: условия, сроки, что входит…"
                onChange={(event) => onChange({ pageContent: event.target.value })}
              />
            </label>
            <p className="admin-slide-editor__page-link">
              Страница:{" "}
              <Link to={heroSlidePromoPath(slide.id)} target="_blank" rel="noreferrer">
                {heroSlidePromoPath(slide.id)}
              </Link>
            </p>
          </>
        ) : (
          <div className="admin-slide-editor__row">
            <label className="admin-field admin-field--compact">
              <span className="admin-field__label">Цвет фона (если нет фото)</span>
              <input
                className="admin-field__input admin-field__input--color"
                type="color"
                value={slide.accent}
                disabled={slotBusy}
                onChange={(event) => onChange({ accent: event.target.value })}
              />
            </label>

            <label className="admin-field admin-field--grow">
              <span className="admin-field__label">Ссылка (необязательно)</span>
              <input
                className="admin-field__input"
                value={slide.link ?? ""}
                placeholder="/"
                disabled={slotBusy}
                onChange={(event) => onChange({ link: event.target.value })}
              />
            </label>
          </div>
        )}

        {slide.hasPage ? (
          <div className="admin-slide-editor__row">
            <label className="admin-field admin-field--compact">
              <span className="admin-field__label">Цвет фона (если нет фото)</span>
              <input
                className="admin-field__input admin-field__input--color"
                type="color"
                value={slide.accent}
                disabled={slotBusy}
                onChange={(event) => onChange({ accent: event.target.value })}
              />
            </label>
          </div>
        ) : null}
      </div>

      <div className="admin-slide-editor__images">
        <ImageSlot
          spec={HERO_SLIDE_IMAGE_SPECS.desktop}
          imageUrl={slide.imageDesktopUrl}
          busy={uploading === "desktop"}
          onPick={(file) => void uploadImage("desktop", file)}
        />
        <ImageSlot
          spec={HERO_SLIDE_IMAGE_SPECS.mobile}
          imageUrl={slide.imageMobileUrl}
          busy={uploading === "mobile"}
          onPick={(file) => void uploadImage("mobile", file)}
        />
      </div>

      {uploading ? <p className="admin-slide-editor__status">Конвертация в WebP…</p> : null}
      {error ? <p className="admin-slide-editor__error">{error}</p> : null}
    </article>
  );
}
