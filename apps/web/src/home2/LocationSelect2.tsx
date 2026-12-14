import { useEffect, useMemo, useRef, useState } from "react";
import type { Fulfillment, Location } from "../types/catalog";

type LocationSelectProps = {
  locations: Location[];
  fulfillment: Fulfillment;
  location: Location | null;
  onChange: (loc: Location | null) => void;
  className?: string;
  selectClassName?: string;
  disabled?: boolean;
};

/**
 * Кастомный дропдаун вместо нативного <select> — на мобилке нативный список
 * при раскрытии не всегда помещается на экран (ширина/позиционирование
 * зависят от браузера/ОС и не контролируются через CSS). Этот список —
 * обычные HTML-блоки, всегда укладывается в ширину триггера.
 */
export function LocationSelect({
  locations,
  fulfillment,
  location,
  onChange,
  className = "tpl2-location",
  disabled,
}: LocationSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const availableLocations = useMemo(
    () => locations.filter((loc) => (fulfillment === "pickup" ? loc.pickup : loc.delivery)),
    [locations, fulfillment],
  );

  useEffect(() => {
    if (!open) return;

    function onDocClick(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }

    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    setOpen(false);
  }, [fulfillment]);

  function pick(loc: Location | null) {
    onChange(loc);
    setOpen(false);
  }

  const label = location ? `FIRE FOOD · ${location.address}` : "Выберите точку";

  return (
    <div className={className} ref={rootRef}>
      <button
        type="button"
        className="tpl2-location__trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span className="tpl2-location__label">{label}</span>
        <span className="tpl2-location__arrow" aria-hidden="true" />
      </button>

      {open ? (
        <ul className="tpl2-location__list" role="listbox">
          {availableLocations.length === 0 ? (
            <li className="tpl2-location__empty">Нет точек для этого способа получения</li>
          ) : (
            availableLocations.map((loc) => (
              <li key={loc.id}>
                <button
                  type="button"
                  role="option"
                  aria-selected={location?.id === loc.id}
                  className={`tpl2-location__option${location?.id === loc.id ? " is-active" : ""}`}
                  onClick={() => pick(loc)}
                >
                  FIRE FOOD · {loc.address}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
