export type ReviewStatus = "pending" | "published";

/** Отзыв — публикуется через модерацию в админке */
export type Review = {
  id: string;
  author: string;
  text: string;
  rating: number;
  status: ReviewStatus;
  createdAt: string;
};

export type ReviewInput = {
  author: string;
  text: string;
};
