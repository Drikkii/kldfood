import { Router } from "express";
import multer from "multer";
import {
  createHeroSlide,
  deleteHeroSlide,
  getHeroSlide,
  listHeroSlides,
  reorderHeroSlides,
  updateHeroSlide,
} from "../../services/hero-slides-store.js";
import { deleteHeroSlideImages, isHeroImageVariant, saveHeroSlideImage } from "../../services/hero-image-upload.js";

export const adminHeroSlidesRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 12 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (!file.mimetype.startsWith("image/")) {
      cb(new Error("invalid_image_type"));
      return;
    }
    cb(null, true);
  },
});

adminHeroSlidesRouter.get("/", (_req, res) => {
  res.json({ slides: listHeroSlides() });
});

adminHeroSlidesRouter.post("/", (req, res) => {
  const slide = createHeroSlide(req.body ?? {});
  res.status(201).json({ slide });
});

adminHeroSlidesRouter.put("/reorder", (req, res) => {
  const order = req.body?.order;
  const slides = reorderHeroSlides(order);
  if (!slides) {
    res.status(400).json({ error: "invalid_order" });
    return;
  }
  res.json({ slides });
});

adminHeroSlidesRouter.put("/:id", (req, res) => {
  const slide = updateHeroSlide(req.params.id, req.body ?? {});
  if (!slide) {
    res.status(404).json({ error: "slide_not_found" });
    return;
  }
  res.json({ slide });
});

adminHeroSlidesRouter.delete("/:id", async (req, res, next) => {
  try {
    const slide = deleteHeroSlide(req.params.id);
    if (!slide) {
      res.status(404).json({ error: "slide_not_found" });
      return;
    }
    await deleteHeroSlideImages(req.params.id);
    res.json({ ok: true, slide });
  } catch (err) {
    next(err);
  }
});

adminHeroSlidesRouter.post("/:id/image", upload.single("file"), async (req, res, next) => {
  try {
    const variant = req.body?.variant;
    if (!isHeroImageVariant(variant)) {
      res.status(400).json({ error: "invalid_variant" });
      return;
    }
    if (!req.file?.buffer) {
      res.status(400).json({ error: "file_required" });
      return;
    }
    if (!getHeroSlide(req.params.id)) {
      res.status(404).json({ error: "slide_not_found" });
      return;
    }

    const result = await saveHeroSlideImage({
      slideId: req.params.id,
      variant,
      buffer: req.file.buffer,
    });

    if (!result) {
      res.status(404).json({ error: "slide_not_found" });
      return;
    }

    res.json(result);
  } catch (err) {
    next(err);
  }
});
