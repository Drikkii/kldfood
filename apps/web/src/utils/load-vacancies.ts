import { fetchVacancies } from "../api/client";
import { CAREER_VACANCIES } from "../data/career";
import type { CareerVacancy } from "../types/career";

export async function loadVacancies(): Promise<CareerVacancy[]> {
  try {
    const data = await fetchVacancies();
    if (data.vacancies.length === 0) return CAREER_VACANCIES;
    return data.vacancies;
  } catch {
    return CAREER_VACANCIES;
  }
}
