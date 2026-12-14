import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { CAREER_CITY } from "../data/career";
import { IconPaperclip } from "./IconPaperclip";
import { lockPageScroll } from "../utils/lock-page-scroll";

type CareerApplyModalProps = {
  open: boolean;
  onClose: () => void;
  defaultPosition?: string;
};

export function CareerApplyModal({ open, onClose, defaultPosition = "" }: CareerApplyModalProps) {
  const resumeInputId = useId();
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const [position, setPosition] = useState(defaultPosition);
  const [city, setCity] = useState(CAREER_CITY);
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPosition(defaultPosition);
    setCity(CAREER_CITY);
    setResumeName(null);
    setError(null);
    setSent(false);
    setSubmitting(false);
  }, [open, defaultPosition]);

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

  if (!open) return null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();
    const city = String(data.get("city") ?? "").trim();
    const desiredPosition = String(data.get("position") ?? "").trim();

    if (!name || !phone || !city || !desiredPosition) {
      setError("Заполните обязательные поля");
      return;
    }

    setSubmitting(true);
    const form = event.currentTarget;
    window.setTimeout(() => {
      setSubmitting(false);
      setSent(true);
      form.reset();
      setPosition(defaultPosition);
      setCity(CAREER_CITY);
      setResumeName(null);
    }, 400);
  }

  return createPortal(
    <div className="career-apply-modal" role="dialog" aria-modal="true" aria-labelledby="career-apply-modal-title">
      <button type="button" className="career-apply-modal__backdrop" aria-label="Закрыть" onClick={onClose} />

      <div className="career-apply-modal__panel">
        <button type="button" className="career-apply-modal__close" aria-label="Закрыть" onClick={onClose}>
          ×
        </button>

        {sent ? (
          <div className="career-apply-modal__success">
            <h2 id="career-apply-modal-title" className="career-apply-modal__title">
              Спасибо!
            </h2>
            <p className="career-apply-modal__lead">
              Мы получили вашу заявку и свяжемся с вами в ближайшее время.
            </p>
            <button type="button" className="career-apply-modal__submit" onClick={onClose}>
              Закрыть
            </button>
          </div>
        ) : (
          <form className="career-apply-modal__form" onSubmit={handleSubmit} noValidate>
            <h2 id="career-apply-modal-title" className="career-apply-modal__title">
              Заявка на вакансию
            </h2>

            <label className="career-apply-modal__field career-apply-modal__field--required">
              <span className="visually-hidden">Ваше имя</span>
              <input
                className="career-apply-modal__input"
                name="name"
                type="text"
                required
                autoComplete="name"
                placeholder="Ваше имя"
                disabled={submitting}
              />
            </label>

            <div className="career-apply-modal__row">
              <label className="career-apply-modal__field career-apply-modal__field--required">
                <span className="visually-hidden">Телефон</span>
                <input
                  className="career-apply-modal__input"
                  name="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="Телефон"
                  disabled={submitting}
                />
              </label>
              <label className="career-apply-modal__field">
                <span className="visually-hidden">E-mail</span>
                <input
                  className="career-apply-modal__input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="E-mail"
                  disabled={submitting}
                />
              </label>
            </div>

            <label className="career-apply-modal__field career-apply-modal__field--required">
              <span className="visually-hidden">Город</span>
              <input
                className="career-apply-modal__input"
                name="city"
                type="text"
                required
                value={city}
                onChange={(event) => setCity(event.target.value)}
                placeholder="Город"
                disabled={submitting}
              />
            </label>

            <label className="career-apply-modal__field career-apply-modal__field--required">
              <span className="visually-hidden">Желаемая должность</span>
              <input
                className="career-apply-modal__input"
                name="position"
                type="text"
                required
                value={position}
                onChange={(event) => setPosition(event.target.value)}
                placeholder="Желаемая должность"
                disabled={submitting}
              />
            </label>

            {error ? (
              <p className="career-apply-modal__error" role="alert">
                {error}
              </p>
            ) : null}

            <div className="career-apply-modal__actions">
              <button type="submit" className="career-apply-modal__submit" disabled={submitting}>
                {submitting ? "Отправка…" : "Отправить"}
              </button>

              <input
                ref={resumeInputRef}
                id={resumeInputId}
                className="career-apply-modal__file-input"
                name="resume"
                type="file"
                accept=".pdf,.doc,.docx"
                disabled={submitting}
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  setResumeName(file?.name ?? null);
                }}
              />
              <button
                type="button"
                className="career-apply-modal__attach"
                disabled={submitting}
                onClick={() => resumeInputRef.current?.click()}
              >
                <IconPaperclip />
                <span>{resumeName ? resumeName : "Прикрепить резюме"}</span>
              </button>
            </div>

            <p className="career-apply-modal__legal">
              Данные из формы обрабатываются для рассмотрения вашего обращения. Подробнее —{" "}
              <Link to="/privacy" onClick={onClose}>
                политика конфиденциальности
              </Link>
              .
            </p>
          </form>
        )}
      </div>
    </div>,
    document.body,
  );
}
