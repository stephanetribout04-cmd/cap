import { ENT_VALUES } from "./ent";
import {
  DEFAULT_SETTINGS,
  type AccountType,
  type LoginInput,
  type Settings,
  type Snapshot,
} from "./types";

export const MAX_BODY_BYTES = 350_000;

export function normalizeSettings(raw: unknown): Settings {
  const input = (raw && typeof raw === "object" ? raw : {}) as Partial<Settings>;
  const clamp = (value: unknown, min: number, max: number, fallback: number) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, Math.round(n))) : fallback;
  };
  const transports: Settings["transport"][] = ["bus", "walk", "bike", "car", "other"];
  return {
    travelMinutes: clamp(input.travelMinutes, 0, 180, DEFAULT_SETTINGS.travelMinutes),
    marginMinutes: clamp(input.marginMinutes, 0, 60, DEFAULT_SETTINGS.marginMinutes),
    prepMinutes: clamp(input.prepMinutes, 0, 180, DEFAULT_SETTINGS.prepMinutes),
    transport: transports.includes(input.transport as Settings["transport"])
      ? (input.transport as Settings["transport"])
      : DEFAULT_SETTINGS.transport,
  };
}

export type LoginParseResult =
  | { ok: true; input: LoginInput }
  | { ok: false; error: string };

export function parseLoginInput(body: Record<string, unknown>): LoginParseResult {
  const url = typeof body.url === "string" ? body.url.trim() : "";
  const username = typeof body.username === "string" ? body.username.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const ent = typeof body.ent === "string" && body.ent ? body.ent : "none";
  const accountType: AccountType = body.accountType === "parent" ? "parent" : "student";

  if (!url || !username || !password) {
    return { ok: false, error: "Renseigne l'adresse Pronote, ton identifiant et ton mot de passe." };
  }
  if (url.length > 500 || username.length > 200 || password.length > 300) {
    return { ok: false, error: "Les informations de connexion sont trop longues." };
  }
  if (!ENT_VALUES.has(ent)) {
    return { ok: false, error: "Cet ENT n'est pas pris en charge." };
  }
  return { ok: true, input: { url, username, password, ent, accountType } };
}

export function isSnapshot(value: unknown): value is Snapshot {
  if (!value || typeof value !== "object") return false;
  const s = value as Partial<Snapshot>;
  return (
    Array.isArray(s.lessons) &&
    Array.isArray(s.homework) &&
    Array.isArray(s.changes) &&
    typeof s.user === "object" &&
    s.user !== null
  );
}
