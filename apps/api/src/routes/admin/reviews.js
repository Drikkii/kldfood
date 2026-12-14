import { Router } from "express";
import { deleteReview, listAllReviews, publishReview } from "../../services/reviews-store.js";

export const adminReviewsRouter = Router();

adminReviewsRouter.get("/", (_req, res) => {
  res.json({ reviews: listAllReviews() });
});

adminReviewsRouter.put("/:id/publish", (req, res) => {
  const review = publishReview(req.params.id);
  if (!review) {
    res.status(404).json({ error: "review_not_found" });
    return;
  }
  res.json({ review });
});

adminReviewsRouter.delete("/:id", (req, res) => {
  const review = deleteReview(req.params.id);
  if (!review) {
    res.status(404).json({ error: "review_not_found" });
    return;
  }
  res.json({ ok: true, review });
});
