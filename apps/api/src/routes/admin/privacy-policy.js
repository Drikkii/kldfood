import { Router } from "express";
import multer from "multer";
import {
  getPrivacyPolicy,
  savePrivacyPolicyPdf,
  updatePrivacyPolicyText,
} from "../../services/privacy-policy-store.js";

export const adminPrivacyPolicyRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter(_req, file, cb) {
    if (file.mimetype !== "application/pdf" && !file.originalname.toLowerCase().endsWith(".pdf")) {
      cb(new Error("invalid_pdf"));
      return;
    }
    cb(null, true);
  },
});

adminPrivacyPolicyRouter.get("/", (_req, res) => {
  res.json({ policy: getPrivacyPolicy() });
});

adminPrivacyPolicyRouter.put("/", (req, res) => {
  const result = updatePrivacyPolicyText(req.body ?? {});
  if (!result.ok) {
    res.status(400).json({ error: result.error });
    return;
  }
  res.json({ policy: result.policy });
});

adminPrivacyPolicyRouter.post("/pdf", (req, res, next) => {
  upload.single("file")(req, res, (err) => {
    if (err) {
      res.status(400).json({ error: err.code === "LIMIT_FILE_SIZE" ? "pdf_too_large" : "invalid_pdf" });
      return;
    }
    try {
      if (!req.file?.buffer) {
        res.status(400).json({ error: "file_required" });
        return;
      }
      // multer декодирует имя как latin1 — возвращаем кириллицу.
      const originalName = Buffer.from(req.file.originalname, "latin1").toString("utf8");
      const result = savePrivacyPolicyPdf(req.file.buffer, originalName);
      if (!result.ok) {
        res.status(400).json({ error: result.error });
        return;
      }
      res.json({ policy: result.policy });
    } catch (error) {
      next(error);
    }
  });
});
