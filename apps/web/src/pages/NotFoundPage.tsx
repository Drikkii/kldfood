import { Link } from "react-router-dom";

const MASCOT_IMAGE = `${import.meta.env.BASE_URL}favicon/android-chrome-512x512.png`;

export function NotFoundPage() {
  return (
    <div className="not-found-page">
      <img src={MASCOT_IMAGE} alt="" className="not-found-page__mascot" />
      <p className="not-found-page__eyebrow">Ошибка 404</p>
      <h1 className="not-found-page__title">Ой, не найдено</h1>
      <p className="not-found-page__text">
        Такой страницы нет — возможно, ссылка устарела или адрес введён с ошибкой.
      </p>
      <Link to="/" className="not-found-page__cta">
        Вернуться к меню
      </Link>
    </div>
  );
}
