import { DEFAULT_SETTINGS, type Settings, type Snapshot } from "../../shared/types";

const KEYS = {
  snapshot: "cap.snapshot.v1",
  settings: "cap.settings.v1",
  checks: "cap.checks.v1",
};

export type PackChecks = Record<string, Record<string, boolean>>;

function safeParse<T>(raw: string | null): T | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function loadSnapshot(): Snapshot | null {
  const data = safeParse<Snapshot>(localStorage.getItem(KEYS.snapshot));
  if (!data || typeof data !== "object" || !Array.isArray(data.lessons) || !Array.isArray(data.homework)) {
    return null;
  }
  return {
    ...data,
    changes: Array.isArray(data.changes) ? data.changes : [],
    user: data.user ?? { name: "Élève", className: "", establishment: "" },
  };
}

export function saveSnapshot(snapshot: Snapshot | null): void {
  try {
    if (snapshot) localStorage.setItem(KEYS.snapshot, JSON.stringify(snapshot));
    else localStorage.removeItem(KEYS.snapshot);
  } catch {
    // Stockage plein ou bloqué : l'app continue sans sauvegarde locale.
  }
}

export function loadSettings(): Settings {
  const data = safeParse<Partial<Settings>>(localStorage.getItem(KEYS.settings));
  const merged = { ...DEFAULT_SETTINGS, ...(data ?? {}) };
  const clamp = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  const transports: Settings["transport"][] = ["bus", "walk", "bike", "car", "other"];
  return {
    travelMinutes: clamp(merged.travelMinutes, 0, 180, DEFAULT_SETTINGS.travelMinutes),
    marginMinutes: clamp(merged.marginMinutes, 0, 60, DEFAULT_SETTINGS.marginMinutes),
    prepMinutes: clamp(merged.prepMinutes, 0, 180, DEFAULT_SETTINGS.prepMinutes),
    transport: transports.includes(merged.transport) ? merged.transport : DEFAULT_SETTINGS.transport,
  };
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEYS.settings, JSON.stringify(settings));
  } catch {
    // Ignorer.
  }
}

export function loadPackChecks(): PackChecks {
  return safeParse<PackChecks>(localStorage.getItem(KEYS.checks)) ?? {};
}

export function savePackChecks(checks: PackChecks): void {
  try {
    localStorage.setItem(KEYS.checks, JSON.stringify(checks));
  } catch {
    // Ignorer.
  }
}
