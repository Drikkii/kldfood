import { Router } from "express";
import { listPublicVacancies } from "../services/vacancies-store.js";

export const vacanciesRouter = Router();

vacanciesRouter.get("/", (_req, res) => {
  res.json({ vacancies: listPublicVacancies() });
});
