import {
  Client,
  ENTLoginError,
  MFAError,
  ParentClient,
  PronoteAPIError,
  type ENTFunction,
} from "pronotets";
import * as entNamespace from "pronotets/ent";
import { addDays, parisNow } from "../shared/date";
import type { AccountType, Homework, Lesson, LoginInput, Snapshot } from "../shared/types";
import { ENT_VALUES } from "../shared/ent";
import { createEntHdf } from "./entHdf";

export type { LoginInput };

export interface LoginResult {
  client: Client;
  snapshot: Snapshot;
}

const PRIVATE_HOST =
  /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[?::1\]?$|.*\.local$)/i;

const ENT_EXPORTS = entNamespace as unknown as Record<string, ENTFunction | undefined>;

/** Accepte une URL de base ou une URL de page Pronote et complète la page élève/parent. */
export function normalizePronoteUrl(raw: string, accountType: AccountType): string {
  let value = raw.trim();
  if (!/^https?:\/\//i.test(value)) value = `https://${value}`;

  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("L'adresse Pronote n'est pas valide.");
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("L'adresse Pronote doit commencer par https:// ou http://.");
  }
  if (PRIVATE_HOST.test(url.hostname)) {
    throw new Error("Cette adresse Pronote n'est pas autorisée.");
  }

  let pathname = url.pathname.replace(/\/+$/, "");
  if (!/\.html?$/i.test(pathname)) {
    const page = accountType === "parent" ? "parent.html" : "eleve.html";
    if (/\/pronote$/i.test(pathname)) pathname += `/${page}`;
    else if (/\/pronote\/[^/]+$/i.test(pathname)) pathname += `/${page}`;
    else if (!pathname) pathname = `/pronote/${page}`;
    else pathname += `/pronote/${page}`;
  }
  url.pathname = pathname;
  url.hash = "";
  return url.toString();
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/**
 * La bibliothèque Pronote crée des Date « heure murale » (heure de Paris dans
 * les champs). On lit donc les composantes locales, sans conversion de fuseau.
 */
function datePart(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function timePart(d: Date): string {
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function shortHash(input: string): string {
  // Petit hachage déterministe (FNV-1a doublé), sans dépendance Node : compatible Worker.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    h1 = Math.imul(h1 ^ code, 0x01000193);
    h2 = Math.imul(h2 ^ code, 0x85ebca6b);
  }
  return (h1 >>> 0).toString(16).padStart(8, "0") + (h2 >>> 0).toString(16).padStart(8, "0");
}

function safeText(value: unknown, fallback = ""): string {
  return typeof value === "string" && value.trim() ? value.trim() : fallback;
}

function getClientInfo(client: Client): { name: string; className: string; establishment: string } {
  const read = (fn: () => string, fallback: string) => {
    try {
      return safeText(fn(), fallback);
    } catch {
      return fallback;
    }
  };
  return {
    name: read(() => client.info.name, "Élève"),
    className: read(() => client.info.className, ""),
    establishment: read(() => client.info.establishment, "Établissement"),
  };
}

/** Récupère l'emploi du temps et les devoirs et les normalise pour l'application. */
export async function fetchPronoteSnapshot(client: Client): Promise<Snapshot> {
  const { date: today } = parisNow();
  const fromISO = addDays(today, -3);
  const toISO = addDays(today, 21);

  // Dates locales « heure murale », comme la bibliothèque Pronote.
  const from = new Date(`${fromISO}T00:00:00`);
  const to = new Date(`${toISO}T23:59:59`);

  const rawLessons = await client.lessons(from, to);

  // Les devoirs ne doivent pas bloquer l'emploi du temps s'ils sont indisponibles.
  let rawHomework: Awaited<ReturnType<Client["homework"]>> = [];
  try {
    rawHomework = await client.homework(from, to);
  } catch {
    rawHomework = [];
  }

  const lessons: Lesson[] = [];
  for (const l of rawLessons) {
    if (!(l.start instanceof Date) || Number.isNaN(l.start.getTime())) continue;
    const end = l.end instanceof Date && !Number.isNaN(l.end.getTime()) ? l.end : l.start;
    const subject = safeText(l.subject?.name, "");
    const teacher = safeText(l.teacherName ?? l.teacherNames?.join(", "), "");
    const room = safeText(l.classroom ?? l.classrooms?.join(", "), "");
    const date = datePart(l.start);
    const start = timePart(l.start);
    const id = safeText(l.id, "") || `lesson-${shortHash(`${date}|${start}|${subject}|${room}`)}`;
    lessons.push({
      id,
      date,
      start,
      end: timePart(end),
      subject: subject || "Cours",
      teacher,
      room,
      canceled: Boolean(l.canceled),
      test: Boolean(l.test),
      memo: safeText(l.memo) || undefined,
    });
  }

  const homework: Homework[] = [];
  for (const h of rawHomework) {
    if (!(h.date instanceof Date) || Number.isNaN(h.date.getTime())) continue;
    const description = safeText(h.description);
    if (!description) continue;
    const subject = safeText(h.subject?.name, "Matière");
    const date = datePart(h.date);
    let attachmentCount = 0;
    try {
      attachmentCount = h.files().length;
    } catch {
      attachmentCount = 0;
    }
    homework.push({
      id: safeText(h.id, "") || `hw-${shortHash(`${date}|${subject}|${description}`)}`,
      date,
      subject,
      description: description.slice(0, 1200),
      done: Boolean(h.done),
      attachmentCount: attachmentCount || undefined,
    });
  }

  lessons.sort((a, b) =>
    a.date === b.date ? a.start.localeCompare(b.start) : a.date.localeCompare(b.date),
  );
  homework.sort((a, b) => a.date.localeCompare(b.date));

  return {
    source: "pronote",
    fetchedAt: new Date().toISOString(),
    user: getClientInfo(client),
    lessons,
    homework,
    changes: [],
  };
}

export async function loginPronote(input: LoginInput): Promise<LoginResult> {
  const url = normalizePronoteUrl(input.url, input.accountType);
  const options: { ent?: ENTFunction } = {};

  if (input.ent && input.ent !== "none") {
    if (!ENT_VALUES.has(input.ent)) throw new Error("Cet ENT n'est pas pris en charge.");
    if (input.ent === "entHdf") {
      // Parcours EduConnect de l'ENT Hauts-de-France (académies de Lille et d'Amiens).
      options.ent = createEntHdf(input.accountType);
    } else {
      const provider = ENT_EXPORTS[input.ent];
      if (!provider) throw new Error("Cet ENT n'est pas disponible dans la bibliothèque Pronote.");
      options.ent = provider;
    }
  }

  let client: Client;
  if (input.accountType === "parent") {
    const parent = await ParentClient.login(url, input.username, input.password, options);
    if (parent.children.length > 0) parent.setChild(parent.children[0]);
    client = parent;
  } else {
    client = await Client.login(url, input.username, input.password, options);
  }

  const snapshot = await fetchPronoteSnapshot(client);
  return { client, snapshot };
}

export function toUserMessage(error: unknown): string {
  if (error instanceof ENTLoginError) {
    const raw = error.message || "";
    if (/captcha/i.test(raw)) {
      return "EduConnect demande un code anti-robot (CAPTCHA) depuis ce serveur. La connexion automatique ne peut pas le remplir pour le moment.";
    }
    if (/page educonnect inattendue/i.test(raw)) {
      return "EduConnect a affiché une page inattendue et la connexion n'a pas abouti. Réessaie dans un instant.";
    }
    if (/réaffiché la page de connexion/i.test(raw)) {
      return "EduConnect n'a pas validé la session. Réessaie dans un instant.";
    }
    if (/educonnect/i.test(raw)) {
      return "Identifiant ou mot de passe EduConnect refusé, ou compte EduConnect non activé. Vérifie tes accès et réessaie.";
    }
    return "La connexion à l'ENT a échoué. Vérifie l'ENT choisi, l'identifiant et le mot de passe, puis réessaie.";
  }
  if (error instanceof MFAError) {
    return "Pronote demande une validation en deux étapes (PIN). La connexion par mot de passe seul n'est pas possible pour ce compte.";
  }
  if (error instanceof PronoteAPIError) {
    const raw = safeText(error.pronoteErrorMsg ?? error.message);
    if (/identifiant|mot de passe|password|login|auth|incorrect|invalid/i.test(raw)) {
      return "Identifiant ou mot de passe refusé par Pronote. Vérifie tes accès et réessaie.";
    }
    if (/ent/i.test(raw)) {
      return "La connexion à l'ENT a échoué. Vérifie l'ENT choisi et tes identifiants.";
    }
    return `Pronote a renvoyé une erreur${raw ? ` : ${raw.slice(0, 160)}` : "."}`;
  }
  if (error instanceof Error) {
    const message = error.message || "";
    if (/fetch failed|ECONNREFUSED|ENOTFOUND|timeout|aborted|network connection|failed to lookup|dns|unable to connect to pronote|try again later/i.test(message)) {
      return "Impossible de joindre le serveur Pronote. Vérifie l'adresse de l'établissement et ta connexion.";
    }
    // Refus d'authentification Pronote : la réponse ne contient pas les données attendues.
    if (/reading ['\"]?data['\"]?|cannot read propert/i.test(message)) {
      return "Identifiant ou mot de passe refusé par Pronote, ou connexion à l'ENT requise. Vérifie tes accès et réessaie.";
    }
    if (/identifiant|mot de passe|password|login|auth|incorrect|invalid/i.test(message)) {
      return "Identifiant ou mot de passe refusé par Pronote. Vérifie tes accès et réessaie.";
    }
    if (/invalide|autorisée|pris en charge|disponible/.test(message)) return message;
    return `La connexion à Pronote a échoué. ${message.slice(0, 160)}`;
  }
  return "La connexion à Pronote a échoué. Réessaie dans un instant.";
}
