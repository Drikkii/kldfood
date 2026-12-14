import { randomUUID } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { reviewsDataPath } from "../paths.js";

function readStore() {
  const raw = readFileSync(reviewsDataPath, "utf8");
  return JSON.parse(raw);
}

function writeStore(data) {
  writeFileSync(reviewsDataPath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function sortByCreatedAtDesc(reviews) {
  return [...reviews].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export function listPublishedReviews() {
  const { reviews } = readStore();
  return sortByCreatedAtDesc(reviews.filter((r) => r.status === "published"));
}

export function listAllReviews() {
  const { reviews } = readStore();
  return sortByCreatedAtDesc(reviews);
}

export function createReview(input) {
  const store = readStore();
  const review = {
    id: `review-${randomUUID().slice(0, 8)}`,
    author: String(input.author ?? "").trim().slice(0, 60),
    text: String(input.text ?? "").trim().slice(0, 800),
    rating: 5,
    status: "pending",
    createdAt: new Date().toISOString(),
  };
  store.reviews.push(review);
  writeStore(store);
  return review;
}

export function publishReview(id) {
  const store = readStore();
  const index = store.reviews.findIndex((r) => r.id === id);
  if (index < 0) return null;
  const next = { ...store.reviews[index], status: "published" };
  store.reviews[index] = next;
  writeStore(store);
  return next;
}

export function deleteReview(id) {
  const store = readStore();
  const index = store.reviews.findIndex((r) => r.id === id);
  if (index < 0) return null;
  const [removed] = store.reviews.splice(index, 1);
  writeStore(store);
  return removed;
}
