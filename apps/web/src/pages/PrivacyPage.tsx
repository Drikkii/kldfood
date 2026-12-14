import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { FALLBACK_PRIVACY_POLICY, type PolicyBlock, type PrivacyPolicy } from "../data/privacy-policy";
import { loadPrivacyPolicy } from "../utils/load-privacy-policy";
import { publicAssetUrl } from "../utils/public-asset-url";

const LINK_PATTERN = /(https?:\/\/[^\s)]+|[\w.+-]+@[\w-]+\.[\w.]+)/g;

/** Ссылки и email в тексте политики делаем кликабельными. */
function linkify(text: string): ReactNode {
  const parts = text.split(LINK_PATTERN);
  return parts.map((part, i) => {
    if (i % 2 === 0) return <Fragment key={i}>{part}</Fragment>;
    // Точка в конце предложения не входит в адрес.
    const trailing = /[.,;]$/.test(part) ? part.slice(-1) : "";
    const value = trailing ? part.slice(0, -1) : part;
    const href = value.includes("@") ? `mailto:${value}` : value;
    return (
      <Fragment key={i}>
        <a href={href} target={value.includes("@") ? undefined : "_blank"} rel="noreferrer">
          {value}
        </a>
        {trailing}
      </Fragment>
    );
  });
}

function renderBlock(block: PolicyBlock, index: number) {
  if (block.type === "h2") return <h2 key={index}>{block.text}</h2>;
  if (block.type === "p") return <p key={index}>{linkify(block.text)}</p>;
  return (
    <ul key={index}>
      {block.items.map((item) => (
        <li key={item}>{linkify(item)}</li>
      ))}
    </ul>
  );
}

export function PrivacyPage() {
  // Сразу показываем встроенную копию, затем подменяем актуальной редакцией из админки.
  const [policy, setPolicy] = useState<PrivacyPolicy>(FALLBACK_PRIVACY_POLICY);

  useEffect(() => {
    loadPrivacyPolicy().then(setPolicy);
  }, []);

  const pdfUrl = publicAssetUrl(policy.pdfUrl);

  return (
    <article className="privacy-page stack">
      {pdfUrl ? (
        <div className="privacy-page__pdf">
          <div>
            <strong>Политика конфиденциальности в PDF</strong>
            {policy.edition ? <p className="muted">{policy.edition}</p> : null}
          </div>
          <div className="privacy-page__pdf-actions">
            <a className="privacy-page__pdf-btn" href={pdfUrl} target="_blank" rel="noreferrer">
              Открыть PDF
            </a>
            <a
              className="privacy-page__pdf-btn privacy-page__pdf-btn--ghost"
              href={pdfUrl}
              download={policy.pdfFileName}
            >
              Скачать
            </a>
          </div>
        </div>
      ) : null}

      {policy.documents.map((doc) => (
        <section className="privacy-page__doc stack" key={doc.title}>
          <header className="privacy-page__doc-head">
            <h1>{doc.title}</h1>
            {doc.subtitle.map((line) => (
              <p className="privacy-page__subtitle" key={line}>
                {line}
              </p>
            ))}
          </header>
          {doc.blocks.map(renderBlock)}
        </section>
      ))}

      {policy.edition ? <p className="muted">{policy.edition}</p> : null}

      {/* Всегда у нижнего края экрана — вернуться на главную из любого места длинного текста. */}
      <div className="privacy-page__home">
        <Link to="/" className="info-page__cta">
          На главную
        </Link>
      </div>
    </article>
  );
}
