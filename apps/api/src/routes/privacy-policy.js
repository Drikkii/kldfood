import { Router } from "express";
import { getPrivacyPolicy } from "../services/privacy-policy-store.js";

export const privacyPolicyRouter = Router();

/** Публичный текст политики и ссылка на PDF — для страницы /privacy. */
privacyPolicyRouter.get("/", (_req, res) => {
  res.json({ policy: getPrivacyPolicy() });
});
