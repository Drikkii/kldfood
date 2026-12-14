import { fetchReviews } from "../api/client";
import { REVIEWS } from "../data/reviews";
import type { Review } from "../types/review";

export async function loadReviews(): Promise<Review[]> {
  try {
    const data = await fetchReviews();
    if (data.reviews.length === 0) return REVIEWS;
    return data.reviews;
  } catch {
    return REVIEWS;
  }
}
