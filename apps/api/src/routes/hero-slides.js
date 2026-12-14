import { Router } from "express";
import { getHeroSlide, listHeroSlides } from "../services/hero-slides-store.js";

export const heroSlidesRouter = Router();

heroSlidesRouter.get("/", (_req, res) => {
  res.json({ slides: listHeroSlides() });
});

heroSlidesRouter.get("/:id", (req, res) => {
  const slide = getHeroSlide(req.params.id);
  if (!slide?.hasPage) {
    res.status(404).json({ error: "slide_page_not_found" });
    return;
  }
  res.json({ slide });
});
