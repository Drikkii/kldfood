type AdminSaveBarProps = {
  dirty: boolean;
  saving: boolean;
  error?: string | null;
  onSave: () => void;
};

/** Плавающая кнопка сохранения — всегда закреплена в правом нижнем углу экрана. */
export function AdminSaveBar({ dirty, saving, error, onSave }: AdminSaveBarProps) {
  return (
    <div className="admin-save-bar">
      {error ? <span className="admin-save-bar__error">{error}</span> : null}
      <button
        type="button"
        className="admin-save-bar__button"
        disabled={saving || !dirty}
        onClick={onSave}
      >
        {saving ? "Сохранение…" : "Сохранить изменения"}
      </button>
    </div>
  );
}
