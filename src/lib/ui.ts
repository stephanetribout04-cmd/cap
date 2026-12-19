export interface BriefState {
  status: "idle" | "loading" | "ready" | "error";
  text: string;
  source?: "ai" | "local";
  warning?: string;
  error?: string;
}

const SUBJECT_COLORS = [
  "#2A8562",
  "#E07A5F",
  "#3D7EA6",
  "#9B6BCC",
  "#D9A036",
  "#2F9C95",
  "#C25E7A",
  "#6B8E23",
  "#C77B30",
  "#4F6D9A",
];

/** Couleur stable par matière, pour les pastilles et repères visuels. */
export function subjectColor(subject: string): string {
  let hash = 0;
  for (let i = 0; i < subject.length; i++) hash = (hash * 31 + subject.charCodeAt(i)) >>> 0;
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length];
}

export function fileSafeDateLabel(): string {
  return new Date().toISOString().slice(0, 10);
}
