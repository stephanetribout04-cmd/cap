export type AccountType = "student" | "parent";

export interface LoginInput {
  url: string;
  username: string;
  password: string;
  ent: string;
  accountType: AccountType;
}

export interface Lesson {
  id: string;
  /** Date locale au format AAAA-MM-JJ (fuseau Europe/Paris). */
  date: string;
  /** Heure locale HH:mm. */
  start: string;
  /** Heure locale HH:mm. */
  end: string;
  subject: string;
  teacher: string;
  room: string;
  canceled: boolean;
  test: boolean;
  memo?: string;
}

export interface Homework {
  id: string;
  /** Date de rendu AAAA-MM-JJ. */
  date: string;
  subject: string;
  description: string;
  done: boolean;
  attachmentCount?: number;
}

export type ChangeType =
  | "added"
  | "removed"
  | "canceled"
  | "moved"
  | "room"
  | "homework"
  | "other";

export interface Change {
  id: string;
  type: ChangeType;
  /** Date du cours concerné (AAAA-MM-JJ). */
  date: string;
  subject: string;
  summary: string;
  detail: string;
}

export interface Snapshot {
  source: "pronote" | "demo";
  fetchedAt: string;
  user: {
    name: string;
    className: string;
    establishment: string;
  };
  lessons: Lesson[];
  homework: Homework[];
  changes: Change[];
}

export interface Settings {
  travelMinutes: number;
  marginMinutes: number;
  prepMinutes: number;
  transport: "bus" | "walk" | "bike" | "car" | "other";
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
  source?: "ai" | "local";
  warning?: string;
}

export interface AiStatus {
  configured: boolean;
  provider: string;
  model: string;
  reason?: string;
}

export interface PackGroup {
  subject: string;
  items: string[];
}

export interface Pack {
  groups: PackGroup[];
  uniqueItems: string[];
}

export interface DepartureInfo {
  date: string;
  firstLesson: Lesson;
  startMinutes: number;
  departMinutes: number;
  prepMinutes: number;
}

export const DEFAULT_SETTINGS: Settings = {
  travelMinutes: 15,
  marginMinutes: 5,
  prepMinutes: 20,
  transport: "bus",
};
