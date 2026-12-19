import type { ChatMessage } from "../shared/types";
import { MAX_BODY_BYTES, isSnapshot, normalizeSettings, parseLoginInput } from "../shared/validation";
import { aiConfigFromEnv, answerWithAi, getAiStatus } from "../server/ai";
import { loginPronote, toUserMessage } from "../server/pronote";
import { aiEnv, type Env } from "./env";

const BASE_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "X-Content-Type-Options": "nosniff",
};

function json(data: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...BASE_HEADERS, ...extraHeaders },
  });
}

function methodNotAllowed(allowed: string): Response {
  return json({ error: "Méthode non autorisée." }, 405, { Allow: allowed });
}

async function readJsonBody(
  request: Request,
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: Response }> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { ok: false, response: json({ error: "La requête est trop volumineuse." }, 413) };
  }
  let text: string;
  try {
    text = await request.text();
  } catch {
    return { ok: false, response: json({ error: "Requête invalide." }, 400) };
  }
  if (text.length > MAX_BODY_BYTES) {
    return { ok: false, response: json({ error: "La requête est trop volumineuse." }, 413) };
  }
  try {
    const parsed: unknown = JSON.parse(text);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return { ok: true, body: parsed as Record<string, unknown> };
    }
  } catch {
    // Corps JSON invalide.
  }
  return { ok: false, response: json({ error: "Requête invalide." }, 400) };
}

async function handlePronote(
  request: Request,
  statusOnFailure: number,
): Promise<Response> {
  if (request.method !== "POST") return methodNotAllowed("POST");
  const parsedBody = await readJsonBody(request);
  if (!parsedBody.ok) return parsedBody.response;

  const parsed = parseLoginInput(parsedBody.body);
  if (!parsed.ok) return json({ error: parsed.error }, 400);

  try {
    const { snapshot } = await loginPronote(parsed.input);
    return json({ snapshot });
  } catch (error) {
    console.error(`[pronote] échec: ${error instanceof Error ? error.name : "erreur inconnue"}`);
    return json({ error: toUserMessage(error), code: "PRONOTE_FAILED" }, statusOnFailure);
  }
}

/**
 * API sans état de Cap, compatible Workers.
 * Aucun identifiant Pronote n'est conservé : chaque requête ouvre une session éphémère.
 */
export async function handleApi(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const aiConfig = aiConfigFromEnv(aiEnv(env));

  if (pathname === "/api/status") {
    if (request.method !== "GET") return methodNotAllowed("GET");
    return json({ ok: true, ai: getAiStatus(aiConfig) });
  }

  if (pathname === "/api/pronote/login" || pathname === "/api/pronote/sync") {
    return handlePronote(request, 401);
  }

  if (pathname === "/api/pronote/logout") {
    if (request.method !== "POST") return methodNotAllowed("POST");
    return json({ ok: true });
  }

  if (pathname === "/api/ai/advice") {
    if (request.method !== "POST") return methodNotAllowed("POST");
    const parsedBody = await readJsonBody(request);
    if (!parsedBody.ok) return parsedBody.response;
    const body = parsedBody.body;

    const snapshot = body.snapshot;
    if (!isSnapshot(snapshot)) {
      return json({ error: "Données scolaires manquantes ou invalides." }, 400);
    }
    const mode = body.mode === "chat" ? "chat" : "brief";
    const question = typeof body.question === "string" ? body.question.slice(0, 1200) : "";
    const history: ChatMessage[] = Array.isArray(body.history) ? (body.history as ChatMessage[]).slice(-8) : [];
    const settings = normalizeSettings(body.settings);

    if (mode === "chat" && !question.trim()) {
      return json({ error: "Écris une question pour le copilote." }, 400);
    }

    try {
      const result = await answerWithAi({ mode, question, history, snapshot, settings }, new Date(), aiConfig);
      return json(result);
    } catch (error) {
      console.error(`[ai] erreur interne: ${error instanceof Error ? error.message : "inconnue"}`);
      return json({ error: "Le copilote n'a pas pu répondre. Réessaie dans un instant." }, 500);
    }
  }

  return json({ error: "Route inconnue." }, 404);
}
