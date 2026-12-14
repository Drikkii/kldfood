import { useRef } from "react";
import { CategoryTileBackground } from "../CategoryTileBackground";
import type { CatalogImageSpec } from "../../data/catalog-image-specs";
import { catalogImageSpecFormats, catalogImageSpecLabel } from "../../data/catalog-image-specs";
import { categoryTileAccent } from "../../data/category-tiles";
import { publicAssetUrl } from "../../utils/public-asset-url";

type AdminImageUploadProps = {
  spec: CatalogImageSpec;
  imageUrl?: string | null;
  busy?: boolean;
  compact?: boolean;
  variant?: "default" | "category-tile";
  previewCaption?: string;
  previewCategoryId?: string;
  onPick: (file: File) => void;
};

export function AdminImageUpload({
  spec,
  imageUrl,
  busy = false,
  compact = false,
  variant = "default",
  previewCaption,
  previewCategoryId,
  onPick,
}: AdminImageUploadProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const resolved = publicAssetUrl(imageUrl ?? undefined);

  function openPicker() {
    inputRef.current?.click();
  }

  if (variant === "category-tile") {
    const accent = categoryTileAccent(previewCategoryId ?? "cat-shawarma");

    return (
      <div className="admin-image-upload admin-image-upload--category-tile">
        <div className="admin-image-upload__head">
          <span className="admin-image-upload__label">{spec.label}</span>
          <span className="admin-image-upload__size">{catalogImageSpecLabel(spec)}</span>
          <span className="admin-image-upload__formats">{catalogImageSpecFormats(spec)}</span>
          <span className="admin-image-upload__hint">{spec.note}</span>
        </div>

        <div className="admin-category-tile-preview">
          <button
            type="button"
            className="admin-category-tile-preview__tile category-tiles__item"
            style={{ backgroundColor: accent }}
            onClick={openPicker}
            disabled={busy}
            aria-label={resolved ? "Заменить фото категории" : "Загрузить фото категории"}
          >
            {resolved ? (
              <CategoryTileBackground
                categoryId={previewCategoryId ?? "cat-shawarma"}
                imageUrl={imageUrl}
              />
            ) : (
              <span className="admin-category-tile-preview__empty">Нет фото</span>
            )}
            {previewCaption ? (
              <span className="category-tiles__caption">{previewCaption}</span>
            ) : null}
          </button>

          <div className="admin-category-tile-preview__meta">
            <p className="admin-category-tile-preview__note">
              Превью плитки на сайте: в левом меню на ПК и в верхнем меню на мобильном
            </p>
            <button
              type="button"
              className="admin-image-upload__action admin-image-upload__action--inline"
              onClick={openPicker}
              disabled={busy}
            >
              {busy ? "Загрузка…" : resolved ? "Заменить фото" : "Загрузить фото"}
            </button>
          </div>
        </div>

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

  return (
    <div className={`admin-image-upload${compact ? " admin-image-upload--compact" : ""}`}>
      {!compact ? (
        <div className="admin-image-upload__head">
          <span className="admin-image-upload__label">{spec.label}</span>
          <span className="admin-image-upload__size">{catalogImageSpecLabel(spec)}</span>
          <span className="admin-image-upload__formats">{catalogImageSpecFormats(spec)}</span>
          <span className="admin-image-upload__hint">{spec.note}</span>
        </div>
      ) : null}
      <button
        type="button"
        className={`admin-image-upload__preview${resolved ? " admin-image-upload__preview--filled" : " admin-image-upload__preview--empty"}`}
        style={{
          aspectRatio: `${spec.width} / ${spec.height}`,
          ...(resolved ? { backgroundImage: `url(${resolved})` } : {}),
        }}
        onClick={() => inputRef.current?.click()}
        disabled={busy}
      >
        <span className="admin-image-upload__action">
          {resolved ? "Заменить фото" : "Загрузить фото"}
        </span>
      </button>
      {compact ? (
        <div className="admin-image-upload__spec-under">
          <span className="admin-image-upload__size">{catalogImageSpecLabel(spec)}</span>
          <span className="admin-image-upload__formats">{catalogImageSpecFormats(spec)}</span>
        </div>
      ) : null}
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
