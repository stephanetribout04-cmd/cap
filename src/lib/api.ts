import type { AiStatus, ChatMessage, LoginInput, Settings, Snapshot } from "../../shared/types";

export class ApiError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      credentials: "same-origin",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError("Impossible de joindre le serveur. Vérifie ta connexion et réessaie.", 0, "NETWORK");
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const body = (data ?? {}) as { error?: string; code?: string };
    throw new ApiError(body.error || `Erreur du serveur (${response.status}).`, response.status, body.code);
  }

  return data as T;
}

export function getStatus(): Promise<{ ok: boolean; ai: AiStatus }> {
  return request("/api/status");
}

export type LoginPayload = LoginInput;

export function loginPronote(payload: LoginPayload): Promise<{ snapshot: Snapshot }> {
  return request("/api/pronote/login", { method: "POST", body: JSON.stringify(payload) });
}

/** L'API est sans état : on renvoie les informations de connexion pour rouvrir une session Pronote éphémère. */
export function syncPronote(payload: LoginPayload): Promise<{ snapshot: Snapshot }> {
  return request("/api/pronote/sync", { method: "POST", body: JSON.stringify(payload) });
}

export function logoutPronote(): Promise<{ ok: boolean }> {
  return request("/api/pronote/logout", { method: "POST", body: JSON.stringify({}) });
}

export interface AiResponse {
  text: string;
  source: "ai" | "local";
  warning?: string;
  model?: string;
}

export function askAi(payload: {
  mode: "brief" | "chat";
  question?: string;
  history?: ChatMessage[];
  snapshot: Snapshot;
  settings: Settings;
}): Promise<AiResponse> {
  return request("/api/ai/advice", { method: "POST", body: JSON.stringify(payload) });
}
