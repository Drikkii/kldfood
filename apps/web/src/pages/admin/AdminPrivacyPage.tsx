import { useCallback, useEffect, useRef, useState } from "react";
import {
  adminFetchPrivacyPolicy,
  adminUpdatePrivacyPolicy,
  adminUploadPrivacyPolicyPdf,
} from "../../api/admin-client";
import { AdminConfirmDialog } from "../../components/admin/AdminConfirmDialog";
import { AdminSaveBar } from "../../components/admin/AdminSaveBar";
import type { PrivacyPolicy } from "../../data/privacy-policy";
import { policyBlocksToText, policyTextToBlocks } from "../../utils/privacy-policy-markup";
import { publicAssetUrl } from "../../utils/public-asset-url";

/** Документ в форме редактора: текст в простой разметке вместо блоков. */
type DocumentDraft = {
  key: string;
  title: string;
  subtitle: string;
  body: string;
};

let draftKeySeq = 0;
const nextDraftKey = () => `doc-${(draftKeySeq += 1)}`;

function toDrafts(policy: PrivacyPolicy): DocumentDraft[] {
  return policy.documents.map((doc) => ({
    key: nextDraftKey(),
    title: doc.title,
    subtitle: doc.subtitle.join("\n"),
    body: policyBlocksToText(doc.blocks),
  }));
}

const PDF_ERRORS: Record<string, string> = {
  invalid_pdf: "Это не PDF-файл",
  pdf_too_large: "Файл больше 15 МБ",
};

export function AdminPrivacyPage() {
  const [policy, setPolicy] = useState<PrivacyPolicy | null>(null);
  const [edition, setEdition] = useState("");
  const [drafts, setDrafts] = useState<DocumentDraft[]>([]);
  const [dirty, setDirty] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteKey, setDeleteKey] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const applyPolicy = useCallback((next: PrivacyPolicy) => {
    setPolicy(next);
    setEdition(next.edition ?? "");
    setDrafts(toDrafts(next));
    setDirty(false);
  }, []);

  useEffect(() => {
    adminFetchPrivacyPolicy()
      .then(({ policy: loaded }) => applyPolicy(loaded))
      .catch(() => setMessage("Не удалось загрузить политику"))
      .finally(() => setLoading(false));
  }, [applyPolicy]);

  function updateDraft(key: string, patch: Partial<DocumentDraft>) {
    setDrafts((prev) => prev.map((d) => (d.key === key ? { ...d, ...patch } : d)));
    setDirty(true);
  }

  function moveDraft(index: number, delta: -1 | 1) {
    setDrafts((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setDirty(true);
  }

  function addDraft() {
    setDrafts((prev) => [...prev, { key: nextDraftKey(), title: "Новый раздел", subtitle: "", body: "" }]);
    setDirty(true);
  }

  async function handleSave() {
    setSaving(true);
    setSaveError(null);
    try {
      const { policy: saved } = await adminUpdatePrivacyPolicy({
        edition,
        documents: drafts.map((d) => ({
          title: d.title.trim(),
          subtitle: d.subtitle.split("\n").map((line) => line.trim()).filter(Boolean),
          blocks: policyTextToBlocks(d.body),
        })),
      });
      applyPolicy(saved);
      setMessage("Политика сохранена — изменения уже на сайте");
    } catch (error) {
      setSaveError(
        error instanceof Error && error.message === "policy_empty"
          ? "Нельзя сохранить пустую политику"
          : "Не удалось сохранить",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handlePdfPick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    try {
      const { policy: saved } = await adminUploadPrivacyPolicyPdf(file);
      // Текст в редакторе не трогаем — несохранённые правки остаются.
      setPolicy(saved);
      setMessage("PDF обновлён — на сайте открывается и скачивается новый файл");
    } catch (error) {
      setMessage(PDF_ERRORS[error instanceof Error ? error.message : ""] ?? "Не удалось загрузить PDF");
    } finally {
      setUploading(false);
      if (fileInput.current) fileInput.current.value = "";
    }
  }

  const pdfUrl = publicAssetUrl(policy?.pdfUrl);
  const deleteTarget = drafts.find((d) => d.key === deleteKey);

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Политика конфиденциальности</h1>
          <p className="admin-page__desc">
            Текст страницы <a href="/privacy" target="_blank" rel="noreferrer">/privacy</a> и PDF для
            скачивания. Изменения появляются на сайте сразу после сохранения.
          </p>
        </div>
      </header>

      {message ? <p className="admin-page__toast">{message}</p> : null}
      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {policy ? (
        <>
          <section className="admin-privacy__pdf">
            <h2 className="admin-iiko-section__title">PDF-файл</h2>
            <p className="admin-field__hint">
              Текущий: {pdfUrl ? <a href={pdfUrl} target="_blank" rel="noreferrer">{policy.pdfFileName}</a> : "нет"}
              . Новый файл заменит его на сайте. Текст страницы при этом не меняется — если в новом PDF
              другая редакция, поправьте текст ниже.
            </p>
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              hidden
              onChange={(event) => void handlePdfPick(event.target.files?.[0])}
            />
            <button
              type="button"
              className="admin-page__primary admin-page__primary--small"
              disabled={uploading}
              onClick={() => fileInput.current?.click()}
            >
              {uploading ? "Загрузка…" : "Загрузить новый PDF"}
            </button>
          </section>

          <section className="admin-iiko-section">
            <h2 className="admin-iiko-section__title">Текст</h2>
            <p className="admin-field__hint">
              <code>## Заголовок</code> — заголовок раздела, <code>- текст</code> — пункт списка, пустая
              строка — новый абзац.
            </p>
            <label className="admin-field admin-field--wide">
              <span className="admin-field__label">Редакция (показывается над PDF и в конце страницы)</span>
              <input
                className="admin-field__input"
                value={edition}
                onChange={(event) => {
                  setEdition(event.target.value);
                  setDirty(true);
                }}
              />
            </label>

            {drafts.map((draft, index) => (
              <article className="admin-privacy__doc" key={draft.key}>
                <header className="admin-menu-product__head">
                  <span className="admin-menu-product__position">
                    Документ {index + 1} из {drafts.length}
                  </span>
                  <div className="admin-slide-editor__header-actions">
                    {drafts.length > 1 ? (
                      <div className="admin-slide-editor__reorder">
                        <button
                          type="button"
                          className="admin-slide-editor__reorder-btn"
                          aria-label="Переместить выше"
                          disabled={index === 0}
                          onClick={() => moveDraft(index, -1)}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="admin-slide-editor__reorder-btn"
                          aria-label="Переместить ниже"
                          disabled={index === drafts.length - 1}
                          onClick={() => moveDraft(index, 1)}
                        >
                          ↓
                        </button>
                      </div>
                    ) : null}
                    {drafts.length > 1 ? (
                      <button
                        type="button"
                        className="admin-slide-editor__delete"
                        onClick={() => setDeleteKey(draft.key)}
                      >
                        Удалить документ
                      </button>
                    ) : null}
                  </div>
                </header>
                <label className="admin-field admin-field--wide">
                  <span className="admin-field__label">Название</span>
                  <input
                    className="admin-field__input"
                    value={draft.title}
                    onChange={(event) => updateDraft(draft.key, { title: event.target.value })}
                  />
                </label>
                <label className="admin-field admin-field--wide">
                  <span className="admin-field__label">Подзаголовок (каждая строка — отдельно)</span>
                  <textarea
                    className="admin-field__textarea"
                    rows={2}
                    value={draft.subtitle}
                    onChange={(event) => updateDraft(draft.key, { subtitle: event.target.value })}
                  />
                </label>
                <label className="admin-field admin-field--wide">
                  <span className="admin-field__label">Текст</span>
                  <textarea
                    className="admin-field__textarea admin-privacy__body"
                    rows={18}
                    value={draft.body}
                    onChange={(event) => updateDraft(draft.key, { body: event.target.value })}
                  />
                </label>
              </article>
            ))}

            <button type="button" className="admin-page__primary admin-page__primary--small" onClick={addDraft}>
              + Документ
            </button>
          </section>
        </>
      ) : null}

      <AdminConfirmDialog
        open={Boolean(deleteTarget)}
        title="Удалить документ?"
        message={`«${deleteTarget?.title ?? ""}» пропадёт со страницы после сохранения.`}
        onConfirm={() => {
          setDrafts((prev) => prev.filter((d) => d.key !== deleteKey));
          setDeleteKey(null);
          setDirty(true);
        }}
        onCancel={() => setDeleteKey(null)}
      />

      <AdminSaveBar dirty={dirty} saving={saving} error={saveError} onSave={() => void handleSave()} />
    </div>
  );
}
