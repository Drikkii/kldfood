import { Router } from "express";
import { createReview, listPublishedReviews } from "../services/reviews-store.js";
import { reviewRateLimit } from "../middleware/rate-limit.js";

export const reviewsRouter = Router();

reviewsRouter.get("/", (_req, res) => {
  res.json({ reviews: listPublishedReviews() });
});

reviewsRouter.post("/", reviewRateLimit, (req, res) => {
  const author = String(req.body?.author ?? "").trim();
  const text = String(req.body?.text ?? "").trim();
  if (!author || !text) {
    res.status(400).json({ error: "author_and_text_required" });
    return;
  }
  const review = createReview({ author, text });
  res.status(201).json({ ok: true, id: review.id });
});
