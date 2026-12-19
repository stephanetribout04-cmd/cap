process.env.TZ = process.env.TZ || "Europe/Paris";

import fs from "node:fs";
import path from "node:path";
import express, { type Request, type Response } from "express";
import { DEFAULT_SETTINGS } from "../shared/types";
import type { ChatMessage } from "../shared/types";
import { MAX_BODY_BYTES, isSnapshot, normalizeSettings, parseLoginInput } from "../shared/validation";
import { aiConfigFromEnv, answerWithAi, getAiStatus } from "./ai";
import { loginPronote, toUserMessage } from "./pronote";

const PORT = Number(process.env.PORT) || (process.env.NODE_ENV === "production" ? 3000 : 3001);
const app = express();

app.disable("x-powered-by");
app.use(express.json({ limit: `${MAX_BODY_BYTES}b` }));

/* ------------------------------ API ------------------------------ */

// API sans état : chaque connexion/actualisation Pronote ouvre une session éphémère
// le temps de la requête. Aucun identifiant n'est conservé par le serveur.
app.get("/api/status", (_req, res) => {
  res.json({ ok: true, ai: getAiStatus(aiConfigFromEnv(process.env)) });
});

async function handlePronoteRequest(req: Request, res: Response, statusOnFailure: number) {
  const parsed = parseLoginInput((req.body ?? {}) as Record<string, unknown>);
  if (!parsed.ok) {
    res.status(400).json({ error: parsed.error });
    return;
  }
  try {
    const { snapshot } = await loginPronote(parsed.input);
    res.json({ snapshot });
  } catch (error) {
    console.error(`[pronote] échec: ${error instanceof Error ? error.name : "erreur inconnue"}`);
    res.status(statusOnFailure).json({ error: toUserMessage(error), code: "PRONOTE_FAILED" });
  }
}

app.post("/api/pronote/login", (req, res) => handlePronoteRequest(req, res, 401));
app.post("/api/pronote/sync", (req, res) => handlePronoteRequest(req, res, 401));
app.post("/api/pronote/logout", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/ai/advice", async (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const snapshot = body.snapshot;
  if (!isSnapshot(snapshot)) {
    res.status(400).json({ error: "Données scolaires manquantes ou invalides." });
    return;
  }
  const mode = body.mode === "chat" ? "chat" : "brief";
  const question = typeof body.question === "string" ? body.question.slice(0, 1200) : "";
  const history: ChatMessage[] = Array.isArray(body.history) ? (body.history as ChatMessage[]).slice(-8) : [];
  const settings = normalizeSettings(body.settings);

  if (mode === "chat" && !question.trim()) {
    res.status(400).json({ error: "Écris une question pour le copilote." });
    return;
  }

  try {
    const result = await answerWithAi(
      { mode, question, history, snapshot, settings },
      new Date(),
      aiConfigFromEnv(process.env),
    );
    res.json(result);
  } catch (error) {
    console.error(`[ai] erreur interne: ${error instanceof Error ? error.message : "inconnue"}`);
    res.status(500).json({ error: "Le copilote n'a pas pu répondre. Réessaie dans un instant." });
  }
});

/* --------------------------- Fichiers --------------------------- */

const distDir = path.resolve(process.cwd(), "dist");
if (process.env.NODE_ENV === "production" && fs.existsSync(path.join(distDir, "index.html"))) {
  app.use(express.static(distDir, { index: false, maxAge: "1h" }));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/api/")) {
      next();
      return;
    }
    res.setHeader("Cache-Control", "no-cache");
    res.sendFile(path.join(distDir, "index.html"));
  });
}

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Route inconnue." });
});

// Gestion des erreurs (JSON invalide, corps trop volumineux, etc.).
app.use((error: unknown, _req: Request, res: Response, _next: (err?: unknown) => void) => {
  const status = typeof (error as { status?: number })?.status === "number" ? (error as { status: number }).status : 500;
  if (status === 413) {
    res.status(413).json({ error: "La requête est trop volumineuse." });
    return;
  }
  if (status === 400) {
    res.status(400).json({ error: "Requête invalide." });
    return;
  }
  console.error("[server] erreur inattendue");
  res.status(500).json({ error: "Erreur interne du serveur." });
});

app.listen(PORT, "0.0.0.0", () => {
  const ai = getAiStatus(aiConfigFromEnv(process.env));
  console.log(`[cap] serveur prêt sur http://localhost:${PORT}`);
  console.log(`[cap] IA en ligne : ${ai.configured ? `${ai.provider} (${ai.model})` : "non configurée — moteur local actif"}`);
});

void DEFAULT_SETTINGS;
