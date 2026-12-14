import { useId, useRef, useState, useEffect, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { CareerApplyModal } from "../components/CareerApplyModal";
import { IconPaperclip } from "../components/IconPaperclip";
import {
  DONER_ICON_URL,
  SHAWERMA_ICON_URL,
} from "../data/brand-assets";
import {
  CAREER_BENEFITS,
  CAREER_CITY,
  CAREER_VACANCIES,
} from "../data/career";
import type { CareerVacancy } from "../types/career";
import { loadVacancies } from "../utils/load-vacancies";

const PHONE_DISPLAY = "+7 (4012) 555-00-00";
const PHONE_HREF = "tel:+74012555000";
const RECRUITMENT_IMAGE = `${import.meta.env.BASE_URL}images/brand/brand-recruitment.webp`;

function formatSalary(value: number) {
  return new Intl.NumberFormat("ru-RU").format(value);
}

function BenefitIcon({ id }: { id: string }) {
  if (id === "pay") {
    return (
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <rect x="6" y="12" width="36" height="24" rx="4" fill="none" stroke="currentColor" strokeWidth="2.5" />
        <circle cx="24" cy="24" r="6" fill="none" stroke="currentColor" strokeWidth="2.5" />
      </svg>
    );
  }
  if (id === "growth") {
    return (
      <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
        <path
          d="M8 36h32M12 30l8-10 6 6 10-14"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true">
      <path
        d="M14 10h20v28H14zM18 16h12M18 22h12M18 28h8"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

const VACANCY_TABLE_HEADERS = [
  "Должность",
  "Уровень з/п",
  "Опыт работы",
  "Занятость",
  "График работы",
] as const;

function VacancyCard({
  vacancy,
  open,
  onToggle,
  onApply,
}: {
  vacancy: CareerVacancy;
  open: boolean;
  onToggle: () => void;
  onApply: () => void;
}) {
  const panelId = useId();

  return (
    <article className={`career-vacancy${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="career-vacancy__row"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={panelId}
      >
        <span className="career-vacancy__title">{vacancy.title}</span>
        <span className="career-vacancy__salary">от {formatSalary(vacancy.salaryFrom)} ₽</span>
        <span className="career-vacancy__cell" data-label="Опыт работы">
          {vacancy.experience}
        </span>
        <span className="career-vacancy__cell" data-label="Занятость">
          {vacancy.employment}
        </span>
        <span className="career-vacancy__cell" data-label="График работы">
          {vacancy.schedule}
        </span>
        <span className="career-vacancy__chevron" aria-hidden="true">
          +
        </span>
      </button>

      <div id={panelId} className="career-vacancy__collapse" aria-hidden={!open}>
        <div className="career-vacancy__body">
          <div className="career-vacancy__cols">
            <div>
              <h3 className="career-vacancy__subtitle">Требования</h3>
              <ul>
                {vacancy.requirements.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
            <div>
              <h3 className="career-vacancy__subtitle">Наши условия</h3>
              <ul>
                {vacancy.conditions.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>
          </div>
          <button type="button" className="career-vacancy__apply" onClick={onApply}>
            Откликнуться
          </button>
        </div>
      </div>
    </article>
  );
}

export function CareerPage() {
  const vacanciesRef = useRef<HTMLElement>(null);
  const resumeInputRef = useRef<HTMLInputElement>(null);
  const resumeInputId = useId();
  const [vacancies, setVacancies] = useState<CareerVacancy[]>(CAREER_VACANCIES);
  const [openVacancyId, setOpenVacancyId] = useState<string | null>(CAREER_VACANCIES[0]?.id ?? null);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applyPosition, setApplyPosition] = useState("");
  const [position, setPosition] = useState("");
  const [resumeName, setResumeName] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadVacancies().then((items) => {
      setVacancies(items);
      setOpenVacancyId((current) => {
        if (current && items.some((item) => item.id === current)) return current;
        return items[0]?.id ?? null;
      });
    });
  }, []);

  function scrollToVacancies() {
    vacanciesRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function openApplyModal(position: string) {
    setApplyPosition(position);
    setApplyModalOpen(true);
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const data = new FormData(event.currentTarget);
    const name = String(data.get("name") ?? "").trim();
    const phone = String(data.get("phone") ?? "").trim();

    if (!name || !phone) {
      setError("Укажите имя и телефон");
      return;
    }

    setSent(true);
    event.currentTarget.reset();
    setPosition("");
    setResumeName(null);
  }

  return (
    <div className="career-page">
      <nav className="career-page__crumbs" aria-label="Навигация">
        <Link to="/">Главная</Link>
        <span aria-hidden="true">/</span>
        <span>Карьера</span>
      </nav>

      <header className="career-page__hero">
        <div className="career-page__hero-card">
          <div className="career-page__hero-media">
            <img
              src={RECRUITMENT_IMAGE}
              alt=""
              className="career-page__hero-img"
              loading="eager"
              fetchPriority="high"
            />
            <div className="career-page__hero-media-shade" aria-hidden="true" />
          </div>

          <div className="career-page__hero-content">
            <p className="career-page__eyebrow">{CAREER_CITY}</p>
            <h1 className="career-page__title">Работа у нас</h1>
            <p className="career-page__lead">
              Присоединяйтесь к команде{" "}
              <span className="career-page__brand-mark">
                <span>FIRE</span> <span>FOOD</span>
              </span>{" "}
              — готовим шаурму и денер с огнём в Калининграде.
            </p>
            <div className="career-page__hero-actions">
              <button type="button" className="career-page__hero-cta" onClick={scrollToVacancies}>
                Смотреть вакансии
              </button>
              <a className="career-page__hero-phone" href={PHONE_HREF}>
                {PHONE_DISPLAY}
              </a>
            </div>
          </div>
        </div>
      </header>

      <section className="career-page__benefits" aria-label="Преимущества">
        {CAREER_BENEFITS.map((benefit, index) => (
          <article key={benefit.id} className="career-benefit">
            <span className="career-benefit__index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="career-benefit__icon">
              <BenefitIcon id={benefit.id} />
            </span>
            <h2 className="career-benefit__title">{benefit.title}</h2>
            <p className="career-benefit__text">{benefit.description}</p>
          </article>
        ))}
      </section>

      <section ref={vacanciesRef} className="career-page__vacancies">
        <div className="career-page__section-head">
          <h2 className="career-page__section-title">Открытые вакансии</h2>
          <span className="career-page__section-badge">{vacancies.length} позиции</span>
        </div>
        <div className="career-vacancy-table" role="table" aria-label="Список вакансий">
          <div className="career-vacancy-table__head" role="row">
            {VACANCY_TABLE_HEADERS.map((label) => (
              <span key={label} className="career-vacancy-table__th" role="columnheader">
                {label}
              </span>
            ))}
            <span className="career-vacancy-table__th career-vacancy-table__th--action" aria-hidden="true" />
          </div>
          <div className="career-page__vacancy-list" role="rowgroup">
            {vacancies.map((vacancy) => (
              <VacancyCard
                key={vacancy.id}
                vacancy={vacancy}
                open={openVacancyId === vacancy.id}
                onToggle={() =>
                  setOpenVacancyId((current) => (current === vacancy.id ? null : vacancy.id))
                }
                onApply={() => openApplyModal(vacancy.title)}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="career-page__apply">
        <div className="career-page__apply-head">
          <p className="career-page__apply-eyebrow">Связаться с нами</p>
          <h2 className="career-page__section-title">Не нашли нужную вакансию?</h2>
          <p className="career-page__apply-lead">
            Оставьте заявку — перезвоним или напишите нам:{" "}
            <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
          </p>
        </div>

        <div className="career-page__apply-grid">
          <form className="career-form" onSubmit={handleSubmit} noValidate>
            <label className="career-form__field">
              <span className="career-form__label">ФИО *</span>
              <input className="career-form__input" name="name" type="text" required autoComplete="name" />
            </label>
            <label className="career-form__field">
              <span className="career-form__label">Телефон *</span>
              <input
                className="career-form__input"
                name="phone"
                type="tel"
                required
                autoComplete="tel"
                placeholder="+7"
              />
            </label>
            <label className="career-form__field">
              <span className="career-form__label">E-mail</span>
              <input className="career-form__input" name="email" type="email" autoComplete="email" />
            </label>
            <label className="career-form__field">
              <span className="career-form__label">Желаемая должность</span>
              <input
                className="career-form__input"
                name="position"
                type="text"
                value={position}
                onChange={(event) => setPosition(event.target.value)}
                placeholder="Например: повар"
              />
            </label>
            <label className="career-form__field career-form__field--wide">
              <span className="career-form__label">Комментарий</span>
              <textarea className="career-form__input career-form__textarea" name="message" rows={3} />
            </label>
            <div className="career-form__field career-form__field--wide career-form__field--attach">
              <input
                ref={resumeInputRef}
                id={resumeInputId}
                className="career-form__file-input"
                name="resume"
                type="file"
                accept=".pdf,.doc,.docx"
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  setResumeName(file?.name ?? null);
                }}
              />
              <button
                type="button"
                className="career-form__attach"
                onClick={() => resumeInputRef.current?.click()}
              >
                <IconPaperclip />
                <span>{resumeName ?? "Прикрепить резюме"}</span>
              </button>
            </div>

            {error ? (
              <p className="career-form__error" role="alert">
                {error}
              </p>
            ) : null}
            {sent ? (
              <p className="career-form__success" role="status">
                Спасибо! Мы получили заявку и свяжемся с вами.
              </p>
            ) : null}

            <button type="submit" className="career-form__submit">
              Отправить
            </button>

            <p className="career-form__legal">
              Данные из формы обрабатываются для рассмотрения вашего обращения. Подробнее —{" "}
              <Link to="/privacy">политика конфиденциальности</Link>.
            </p>
          </form>

          <div className="career-page__decor" aria-hidden="true">
            <img src={DONER_ICON_URL} alt="" className="career-page__decor-img career-page__decor-img--doner" />
            <img
              src={SHAWERMA_ICON_URL}
              alt=""
              className="career-page__decor-img career-page__decor-img--shawarma"
            />
          </div>
        </div>
      </section>

      <CareerApplyModal
        open={applyModalOpen}
        onClose={() => setApplyModalOpen(false)}
        defaultPosition={applyPosition}
      />
    </div>
  );
}
