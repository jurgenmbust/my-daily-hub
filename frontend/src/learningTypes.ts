export type Objective = { id: string; description: string };
export type Resource = {
  id: string;
  title: string;
  url: string;
  provider: string;
  description: string;
  type: string;
  paid: boolean;
  estimatedMinutes: number;
  language: string;
  verification: string;
};
export type Topic = {
  id: string;
  name: string;
  description: string;
  priority: number;
  difficulty: number;
  estimatedMinutes: number;
  order: number;
  phase: number;
  archived: boolean;
  category: string;
  prerequisites: string[];
  roles: string[];
  tags: string[];
  objectives: Objective[];
  resources: Resource[];
  exercises: string[];
  assessmentCriteria: string[];
};
export type Module = {
  id: string;
  name: string;
  archived: boolean;
  topics: Topic[];
};
export type Technology = {
  id: string;
  name: string;
  archived: boolean;
  modules: Module[];
};
export type Area = {
  id: string;
  name: string;
  archived: boolean;
  technologies: Technology[];
};
export type Project = {
  id: string;
  name: string;
  description: string;
  technologies: string[];
  topicIds: string[];
  estimatedMinutes: number;
  milestones: Objective[];
};
export type Certification = {
  id: string;
  name: string;
  provider: string;
  examCode: string | null;
  officialUrl: string;
  price: number | null;
  currency: string | null;
  domains: string[];
  topicIds: string[];
  requiresVerification: boolean;
};
export type Question = {
  id: string;
  question: string;
  category: string;
  topicIds: string[];
  difficulty: number;
  criteria: string;
};
export type Definition = {
  schemaVersion: string;
  roadmapId: string;
  contentVersion: string;
  name: string;
  areas: Area[];
  projects: Project[];
  certifications: Certification[];
  questions: Question[];
};
export type Evidence = {
  title: string;
  url: string;
  notes: string;
  kind: string;
};
export type Progress = {
  topicId: string;
  status: string;
  knowledge: number | null;
  experience: string;
  objectives: string[];
  resources: string[];
  notes: string;
  evidence: Evidence[];
  interviewReady: boolean;
  assessedAt: string | null;
  completedAt: string | null;
  lastStudied: string | null;
  nextReview: string | null;
  revision: number;
  reviewStep: number;
};
export type Configuration = {
  hoursPerDay: number;
  studyDays: number[];
  capacityMode: string;
  focusMinutes: number;
  breakMinutes: number;
  allocation: Record<string, number>;
  reviewIntervals: number[];
  budget: string;
  language: string;
  technicalLanguage: string;
  duration: string;
  pace: string;
  roles: string[];
};
export type Artifact = {
  name: string;
  status: string;
  completed: string[];
  topicIds: string[];
  evidence: Evidence[];
  notes: string;
  lessons: string;
  architecture: string;
  repositoryUrl: string;
  deploymentUrl: string;
  credentialUrl: string;
  targetDate: string | null;
  examDate: string | null;
  completedOn: string | null;
  expiresOn: string | null;
  score: number | null;
  answer: string;
  confidence: number;
  durationSeconds: number;
  jobId: string | null;
  requirement: string;
  requiredLevel: number;
  nextReview: string | null;
  rating: string;
};
export type Entry = {
  kind: string;
  key: string;
  value: Artifact;
  revision: number;
  updatedAt: string;
};
export type Session = {
  id: string;
  topicId: string;
  date: string;
  slot: string;
  category: string;
  plannedMinutes: number;
  plannedBreakMinutes: number;
  status: string;
  activeKind: string | null;
  activeSince: string | null;
  startedAt: string | null;
  endedAt: string | null;
  focusSeconds: number;
  breakSeconds: number;
  notes: string;
  difficulties: string;
  exercise: string;
  revision: number;
  serverTime: string;
};
export type LearningData = {
  revision: number;
  content: Definition;
  configuration: Configuration;
  progress: Progress[];
  records: Entry[];
  today: string;
};
export type Stats = {
  completion: number;
  completedObjectives: number;
  totalObjectives: number;
  weeklyGoal: number;
  weeklyMinutes: number;
  monthlyMinutes: number;
  streak: number;
  overdue: number;
  knowledge: { level: number; count: number }[];
  areas: { id: string; name: string; completion: number }[];
  technologies: { id: string; name: string; completion: number }[];
  phases: { phase: number; completion: number }[];
  days: {
    date: string;
    actual: number;
    planned: number;
    completedObjectives: number;
  }[];
  recommended: string[];
  recent: Progress[];
};
export const statuses: Record<string, string> = {
  not_started: "Sin iniciar",
  planned: "Planificado",
  in_progress: "En curso",
  completed: "Completado",
  needs_review: "Necesita repaso",
  blocked: "Bloqueado",
  skipped: "Omitido",
  paused: "Pausado",
};
export const experiences: Record<string, string> = {
  none: "Sin experiencia",
  theoretical: "Teórica",
  guided_exercise: "Ejercicio guiado",
  personal_project: "Proyecto personal",
  professional: "Profesional",
};
export const categories: Record<string, string> = {
  technology: "Tecnología",
  project: "Proyecto práctico",
  certification: "Certificación",
  interview: "Algoritmos / entrevistas",
  english: "Inglés técnico",
};
export const phases = [
  "Fundamentos profesionales",
  "Full Stack moderno",
  "Cloud y DevOps",
  "Backend y arquitectura avanzada",
  "AI Engineering",
  "Especialización continua",
];
export const emptyProgress = (topicId: string): Progress => ({
  topicId,
  status: "not_started",
  knowledge: null,
  experience: "none",
  objectives: [],
  resources: [],
  notes: "",
  evidence: [],
  interviewReady: false,
  assessedAt: null,
  completedAt: null,
  lastStudied: null,
  nextReview: null,
  revision: 0,
  reviewStep: 0,
});
export const emptyArtifact = (): Artifact => ({
  name: "",
  status: "not_started",
  completed: [],
  topicIds: [],
  evidence: [],
  notes: "",
  lessons: "",
  architecture: "",
  repositoryUrl: "",
  deploymentUrl: "",
  credentialUrl: "",
  targetDate: null,
  examDate: null,
  completedOn: null,
  expiresOn: null,
  score: null,
  answer: "",
  confidence: 0,
  durationSeconds: 0,
  jobId: null,
  requirement: "required",
  requiredLevel: 3,
  nextReview: null,
  rating: "",
});
export const flatten = (d: Definition) =>
  d.areas.flatMap((a) =>
    a.technologies.flatMap((t) =>
      t.modules.flatMap((m) =>
        m.topics.map((topic) => ({
          ...topic,
          areaId: a.id,
          areaName: a.name,
          technologyId: t.id,
          technologyName: t.name,
          moduleId: m.id,
          hidden: a.archived || t.archived || m.archived || topic.archived,
        })),
      ),
    ),
  );
export function completion(topics: Topic[], progress: Progress[]) {
  const eligible = topics.filter(
    (t) =>
      !t.archived &&
      progress.find((p) => p.topicId === t.id)?.status !== "skipped",
  );
  const total = eligible.reduce((n, t) => n + t.objectives.length, 0);
  return total
    ? Math.round(
        (eligible.reduce(
          (n, t) =>
            n +
            t.objectives.filter((o) =>
              progress
                .find((p) => p.topicId === t.id)
                ?.objectives.includes(o.id),
            ).length,
          0,
        ) /
          total) *
          100,
      )
    : 0;
}
export function safeLink(url: string) {
  try {
    const u = new URL(url);
    return ["https:", "http:"].includes(u.protocol) &&
      !u.username &&
      !u.password
      ? u.href
      : "";
  } catch {
    return "";
  }
}
export function download(name: string, value: unknown) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
