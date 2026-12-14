function PlateIcon() {
  return (
    <svg viewBox="0 0 48 48" width="34" height="34" aria-hidden="true">
      <path
        d="M6 32c0-8 8-14 18-14s18 6 18 14"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <ellipse cx="24" cy="32" rx="18" ry="3" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <path
        d="M18 12c-1-2 1-3 0-5M24 11c-1-2 1-3 0-5M30 12c-1-2 1-3 0-5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function MenuDisclaimer() {
  return (
    <section className="menu-disclaimer" aria-label="Важная информация о блюдах">
      <span className="menu-disclaimer__icon">
        <PlateIcon />
      </span>
      <div className="menu-disclaimer__text">
        <p>Фото продукции может отличаться от изображения на сайте.</p>
        <p>
          Внимание! Уважаемые клиенты, при исключении одного или нескольких ингредиентов из блюда вес
          готовой продукции может отличаться от указанного на сайте.
        </p>
        <p>Ассортимент блюд в каждой точке FIRE FOOD может не совпадать с ассортиментом, представленным на сайте.</p>
        <p>Актуальную информацию уточняйте у операторов или на кассе.</p>
        <p className="menu-disclaimer__strong">
          Все блюда FIRE FOOD рекомендуется употребить сразу. Срок хранения ограничен.
        </p>
      </div>
    </section>
  );
}
