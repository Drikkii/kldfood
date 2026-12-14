import { useEffect, useState, type FormEvent } from "react";
import { submitReview } from "../api/client";
import { lockPageScroll } from "../utils/lock-page-scroll";

type ReviewFormModalProps = {
  open: boolean;
  onClose: () => void;
};

export function ReviewFormModal({ open, onClose }: ReviewFormModalProps) {
  const [author, setAuthor] = useState("");
  const [text, setText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !submitting) onClose();
    };
    const unlock = lockPageScroll();
    window.addEventListener("keydown", onKey);
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
    };
  }, [open, submitting, onClose]);

  useEffect(() => {
    if (open) return;
    setAuthor("");
    setText("");
    setError(null);
    setSent(false);
    setSubmitting(false);
  }, [open]);

  if (!open) return null;

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    const trimmedAuthor = author.trim();
    const trimmedText = text.trim();
    if (!trimmedAuthor || !trimmedText) {
      setError("Заполните имя и текст отзыва");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await submitReview({ author: trimmedAuthor, text: trimmedText });
      setSent(true);
    } catch {
      setError("Не удалось отправить отзыв. Попробуйте позже.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="review-form" role="dialog" aria-modal="true" aria-labelledby="review-form-title">
      <button type="button" className="review-form__backdrop" aria-label="Закрыть" onClick={onClose} />
      <div className="review-form__panel">
        <button type="button" className="review-form__close" aria-label="Закрыть" onClick={onClose}>
          ×
        </button>

        {sent ? (
          <>
            <h2 id="review-form-title" className="review-form__title">
              Спасибо!
            </h2>
            <p className="review-form__lead">
              Ваш отзыв отправлен на модерацию и появится на сайте после проверки.
            </p>
            <button type="button" className="review-form__submit" onClick={onClose}>
              Закрыть
            </button>
          </>
        ) : (
          <form onSubmit={handleSubmit} noValidate>
            <h2 id="review-form-title" className="review-form__title">
              Оставить отзыв
            </h2>
            <label className="review-form__field">
              <span>Имя</span>
              <input
                className="review-form__input"
                value={author}
                maxLength={60}
                disabled={submitting}
                onChange={(event) => setAuthor(event.target.value)}
                placeholder="Как вас зовут?"
              />
            </label>
            <label className="review-form__field">
              <span>Отзыв</span>
              <textarea
                className="review-form__textarea"
                rows={5}
                maxLength={800}
                value={text}
                disabled={submitting}
                onChange={(event) => setText(event.target.value)}
                placeholder="Расскажите, как вам у нас"
              />
            </label>
            {error ? <p className="review-form__error">{error}</p> : null}
            <button type="submit" className="review-form__submit" disabled={submitting}>
              {submitting ? "Отправка…" : "Отправить"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
