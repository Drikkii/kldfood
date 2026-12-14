export type CareerBenefit = {
  id: string;
  title: string;
  description: string;
};

export type CareerVacancy = {
  id: string;
  title: string;
  salaryFrom: number;
  experience: string;
  employment: string;
  schedule: string;
  requirements: string[];
  conditions: string[];
  sort?: number;
};

export type CareerVacancyInput = {
  title?: string;
  salaryFrom?: number;
  experience?: string;
  employment?: string;
  schedule?: string;
  requirements?: string[];
  conditions?: string[];
  sort?: number;
};
