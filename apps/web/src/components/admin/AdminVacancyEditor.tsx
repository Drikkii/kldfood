import type { CareerVacancy, CareerVacancyInput } from "../../types/career";

type AdminStringListProps = {
  label: string;
  items: string[];
  disabled?: boolean;
  onChange: (items: string[]) => void;
};

function AdminStringList({ label, items, disabled, onChange }: AdminStringListProps) {
  const rows = items.length > 0 ? items : [""];

  function updateItem(index: number, value: string) {
    const next = [...rows];
    next[index] = value;
    onChange(next);
  }

  function removeItem(index: number) {
    const next = rows.filter((_, i) => i !== index);
    onChange(next.length > 0 ? next : [""]);
  }

  return (
    <div className="admin-field admin-field--grow admin-string-list">
      <span className="admin-field__label">{label}</span>
      <div className="admin-string-list__rows">
        {rows.map((item, index) => (
          <div key={index} className="admin-string-list__row">
            <input
              className="admin-field__input"
              value={item}
              disabled={disabled}
              placeholder={`Пункт ${index + 1}`}
              onChange={(event) => updateItem(index, event.target.value)}
            />
            <button
              type="button"
              className="admin-string-list__remove"
              disabled={disabled || rows.length <= 1}
              aria-label="Удалить пункт"
              onClick={() => removeItem(index)}
            >
              −
            </button>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="admin-string-list__add"
        disabled={disabled}
        onClick={() => onChange([...rows, ""])}
      >
        + Добавить пункт
      </button>
    </div>
  );
}

export function vacancyToPatch(vacancy: CareerVacancy): CareerVacancyInput {
  return {
    title: vacancy.title,
    salaryFrom: vacancy.salaryFrom,
    experience: vacancy.experience,
    employment: vacancy.employment,
    schedule: vacancy.schedule,
    requirements: vacancy.requirements.map((item) => item.trim()),
    conditions: vacancy.conditions.map((item) => item.trim()),
  };
}

type AdminVacancyEditorProps = {
  vacancy: CareerVacancy;
  position: number;
  total: number;
  busy: boolean;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onChange: (patch: Partial<CareerVacancy>) => void;
  onDelete: () => void;
};

export function AdminVacancyEditor({
  vacancy,
  position,
  total,
  busy,
  canMoveUp,
  canMoveDown,
  onMoveUp,
  onMoveDown,
  onChange,
  onDelete,
}: AdminVacancyEditorProps) {
  return (
    <article className="admin-slide-editor admin-vacancy-editor">
      <header className="admin-slide-editor__header">
        <div className="admin-slide-editor__header-main">
          <span className="admin-slide-editor__position">
            Вакансия {position} / {total}
          </span>
          <span className="admin-slide-editor__id">{vacancy.id}</span>
        </div>
        <div className="admin-slide-editor__header-actions">
          <div className="admin-slide-editor__reorder">
            <button
              type="button"
              className="admin-slide-editor__reorder-btn"
              disabled={busy || !canMoveUp}
              aria-label="Выше"
              onClick={onMoveUp}
            >
              ↑
            </button>
            <button
              type="button"
              className="admin-slide-editor__reorder-btn"
              disabled={busy || !canMoveDown}
              aria-label="Ниже"
              onClick={onMoveDown}
            >
              ↓
            </button>
          </div>
          <button
            type="button"
            className="admin-slide-editor__delete"
            disabled={busy}
            onClick={onDelete}
          >
            Удалить
          </button>
        </div>
      </header>

      <div className="admin-slide-editor__fields">
        <div className="admin-slide-editor__row">
          <label className="admin-field admin-field--grow">
            <span className="admin-field__label">Должность</span>
            <input
              className="admin-field__input"
              value={vacancy.title}
              disabled={busy}
              onChange={(event) => onChange({ title: event.target.value })}
            />
          </label>
          <label className="admin-field admin-field--compact">
            <span className="admin-field__label">Уровень з/п, от ₽</span>
            <input
              className="admin-field__input"
              type="number"
              min={0}
              step={1000}
              value={vacancy.salaryFrom}
              disabled={busy}
              onChange={(event) => onChange({ salaryFrom: Number(event.target.value) || 0 })}
            />
          </label>
        </div>

        <div className="admin-slide-editor__row">
          <label className="admin-field admin-field--grow">
            <span className="admin-field__label">Опыт работы</span>
            <input
              className="admin-field__input"
              value={vacancy.experience}
              disabled={busy}
              onChange={(event) => onChange({ experience: event.target.value })}
            />
          </label>
          <label className="admin-field admin-field--grow">
            <span className="admin-field__label">Занятость</span>
            <input
              className="admin-field__input"
              value={vacancy.employment}
              disabled={busy}
              onChange={(event) => onChange({ employment: event.target.value })}
            />
          </label>
          <label className="admin-field admin-field--compact">
            <span className="admin-field__label">График работы</span>
            <input
              className="admin-field__input"
              value={vacancy.schedule}
              disabled={busy}
              onChange={(event) => onChange({ schedule: event.target.value })}
            />
          </label>
        </div>

        <AdminStringList
          label="Требования"
          items={vacancy.requirements}
          disabled={busy}
          onChange={(requirements) => onChange({ requirements })}
        />

        <AdminStringList
          label="Наши условия"
          items={vacancy.conditions}
          disabled={busy}
          onChange={(conditions) => onChange({ conditions })}
        />
      </div>

      {busy ? <p className="admin-slide-editor__status">Сохранение…</p> : null}
    </article>
  );
}
