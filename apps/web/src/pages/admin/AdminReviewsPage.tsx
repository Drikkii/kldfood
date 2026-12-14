import { useCallback, useEffect, useState } from "react";
import { adminDeleteReview, adminFetchReviews, adminPublishReview } from "../../api/admin-client";
import { AdminConfirmDialog } from "../../components/admin/AdminConfirmDialog";
import type { Review } from "../../types/review";

function ReviewCard({
  review,
  busy,
  onPublish,
  onDelete,
}: {
  review: Review;
  busy: boolean;
  onPublish?: () => void;
  onDelete: () => void;
}) {
  return (
    <article
      className={`admin-review-card${review.status === "pending" ? " admin-review-card--pending" : ""}`}
    >
      <header className="admin-review-card__head">
        <strong>{review.author}</strong>
      </header>
      <p className="admin-review-card__text">{review.text}</p>
      <div className="admin-review-card__actions">
        {onPublish ? (
          <button
            type="button"
            className="admin-page__primary admin-page__primary--small"
            disabled={busy}
            onClick={onPublish}
          >
            {busy ? "…" : "Опубликовать"}
          </button>
        ) : null}
        <button
          type="button"
          className="admin-slide-editor__delete"
          disabled={busy}
          onClick={onDelete}
        >
          Удалить
        </button>
      </div>
    </article>
  );
}

export function AdminReviewsPage() {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchReviews();
      setReviews(data.reviews);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handlePublish(id: string) {
    setBusyId(id);
    try {
      const { review } = await adminPublishReview(id);
      setReviews((prev) => prev.map((item) => (item.id === id ? review : item)));
      setMessage("Отзыв опубликован");
    } catch {
      setMessage("Не удалось опубликовать");
    } finally {
      setBusyId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTargetId) return;
    const id = deleteTargetId;

    setBusyId(id);
    try {
      await adminDeleteReview(id);
      setReviews((prev) => prev.filter((item) => item.id !== id));
      setDeleteTargetId(null);
      setMessage("Отзыв удалён");
    } catch {
      setMessage("Не удалось удалить");
    } finally {
      setBusyId(null);
    }
  }

  const pending = reviews.filter((review) => review.status === "pending");
  const published = reviews.filter((review) => review.status === "published");

  return (
    <div className="admin-page">
      <header className="admin-page__header">
        <div>
          <h1 className="admin-page__title">Отзывы</h1>
          <p className="admin-page__desc">
            Новые отзывы с сайта попадают сюда на модерацию. После публикации отзыв появляется в
            карусели на главной странице.
          </p>
        </div>
      </header>

      {message ? <p className="admin-page__toast">{message}</p> : null}
      {loading ? <p className="admin-page__loading">Загрузка…</p> : null}

      {!loading && reviews.length === 0 ? (
        <div className="admin-page__empty">
          <p>Отзывов пока нет.</p>
        </div>
      ) : null}

      {pending.length > 0 ? (
        <section className="admin-review-group">
          <h2 className="admin-review-group__title">На модерации ({pending.length})</h2>
          <div className="admin-review-list">
            {pending.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                busy={busyId === review.id}
                onPublish={() => void handlePublish(review.id)}
                onDelete={() => setDeleteTargetId(review.id)}
              />
            ))}
          </div>
        </section>
      ) : null}

      {published.length > 0 ? (
        <section className="admin-review-group">
          <h2 className="admin-review-group__title">Опубликованные ({published.length})</h2>
          <div className="admin-review-list">
            {published.map((review) => (
              <ReviewCard
                key={review.id}
                review={review}
                busy={busyId === review.id}
                onDelete={() => setDeleteTargetId(review.id)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <AdminConfirmDialog
        open={deleteTargetId != null}
        title="Удалить отзыв?"
        message="Отзыв будет удалён без возможности восстановления."
        busy={deleteTargetId != null && busyId === deleteTargetId}
        onCancel={() => {
          if (busyId === deleteTargetId) return;
          setDeleteTargetId(null);
        }}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
