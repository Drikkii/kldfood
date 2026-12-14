import { Router } from "express";
import {
  createVacancy,
  deleteVacancy,
  getVacancy,
  listVacancies,
  reorderVacancies,
  updateVacancy,
} from "../../services/vacancies-store.js";

export const adminVacanciesRouter = Router();

adminVacanciesRouter.get("/", (_req, res) => {
  res.json({ vacancies: listVacancies() });
});

adminVacanciesRouter.post("/", (req, res) => {
  const vacancy = createVacancy(req.body ?? {});
  res.status(201).json({ vacancy });
});

adminVacanciesRouter.put("/reorder", (req, res) => {
  const order = req.body?.order;
  const vacancies = reorderVacancies(order);
  if (!vacancies) {
    res.status(400).json({ error: "invalid_order" });
    return;
  }
  res.json({ vacancies });
});

adminVacanciesRouter.put("/:id", (req, res) => {
  const vacancy = updateVacancy(req.params.id, req.body ?? {});
  if (!vacancy) {
    res.status(404).json({ error: "vacancy_not_found" });
    return;
  }
  res.json({ vacancy });
});

adminVacanciesRouter.delete("/:id", (req, res) => {
  if (!getVacancy(req.params.id)) {
    res.status(404).json({ error: "vacancy_not_found" });
    return;
  }
  const vacancy = deleteVacancy(req.params.id);
  res.json({ ok: true, vacancy });
});
