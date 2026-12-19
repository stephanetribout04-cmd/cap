import {
  PARIS_TZ,
  TRANSPORT_LABELS,
  addDays,
  changesForUpcomingDay,
  computeDeparture,
  dueLabel,
  formatDayLong,
  formatMinutesFr,
  formatTimeFr,
  getUpcomingSchoolDay,
  lessonsForDate,
  parisNow,
  relativeDayLabel,
  todayISO,
} from "../shared/date";
import { buildPack, materialsForSubject } from "../shared/materials";
import type {
  AiStatus,
  Change,
  ChatMessage,
  DepartureInfo,
  Homework,
  Lesson,
  Settings,
  Snapshot,
} from "../shared/types";

const PROVIDER = "Baseten";
const DEFAULT_MODEL = "zai-org/GLM-5.3";
const DEFAULT_ENDPOINT = "https://inference.baseten.co/v1/chat/completions";

export interface AiConfig {
  apiKey: string;
  model: string;
  endpoint: string;
}

/** Construit la configuration IA depuis un objet d'environnement (Node ou Worker). */
export function aiConfigFromEnv(source: Record<string, string | undefined>): AiConfig {
  const configured = (source.BASETEN_API_URL ?? "").trim() || DEFAULT_ENDPOINT;
  return {
    apiKey: (source.BASETEN_API_KEY ?? "").trim(),
    model: (source.BASETEN_MODEL_ID ?? "").trim() || DEFAULT_MODEL,
    endpoint: /\/chat\/completions\/?$/.test(configured)
      ? configured
      : `${configured.replace(/\/+$/, "")}/chat/completions`,
  };
}

export function getAiStatus(config: AiConfig = aiConfigFromEnv(process.env)): AiStatus {
  const configured = Boolean(config.apiKey);
  return {
    configured,
    provider: PROVIDER,
    model: config.model,
    ...(configured
      ? {}
      : {
          reason:
            "Ajoute BASETEN_API_KEY dans les secrets du projet pour activer l'IA en ligne. En attendant, le copilote utilise les règles locales.",
        }),
  };
}

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function lowerFirst(text: string): string {
  return text.charAt(0).toLowerCase() + text.slice(1);
}

function pendingHomework(snapshot: Snapshot, today: string): Homework[] {
  return snapshot.homework
    .filter((h) => !h.done && h.date >= addDays(today, -3))
    .sort((a, b) => a.date.localeCompare(b.date));
}

function upcomingTests(snapshot: Snapshot, today: string): Lesson[] {
  const limit = addDays(today, 10);
  return snapshot.lessons
    .filter((l) => l.test && !l.canceled && l.date >= today && l.date <= limit)
    .sort((a, b) => (a.date === b.date ? a.start.localeCompare(b.start) : a.date.localeCompare(b.date)));
}

function describeLesson(l: Lesson): string {
  const parts = [`${formatTimeFr(l.start)}–${formatTimeFr(l.end)} ${l.subject}`];
  const extras: string[] = [];
  if (l.room) extras.push(`salle ${l.room}`);
  if (l.teacher) extras.push(l.teacher);
  if (l.memo) extras.push(l.memo);
  return `- ${parts[0]}${extras.length ? ` (${extras.join(", ")})` : ""}`;
}

function describeChange(change: Change): string {
  return `- **${change.summary}** — ${change.detail}`;
}

function departureDetail(dep: DepartureInfo, settings: Settings): string {
  const transport = TRANSPORT_LABELS[settings.transport].toLowerCase();
  const start = formatTimeFr(dep.firstLesson.start);
  const margin = settings.marginMinutes > 0 ? ` + ${settings.marginMinutes} min de marge` : "";
  return `${settings.travelMinutes} min de trajet en ${transport}${margin} pour arriver avant ton premier cours de **${dep.firstLesson.subject}** à ${start}. Commence à te préparer vers **${formatMinutesFr(dep.prepMinutes)}**.`;
}

function departureLine(dep: DepartureInfo, settings: Settings): string {
  return `Pars de chez toi à **${formatMinutesFr(dep.departMinutes)}**. ${departureDetail(dep, settings)}`;
}

function localBrief(snapshot: Snapshot, settings: Settings, now: Date): string {
  const today = todayISO(now);
  const date = getUpcomingSchoolDay(snapshot, now);
  if (!date) return "Je ne trouve aucun cours à venir dans les données Pronote pour le moment.";

  const lessons = lessonsForDate(snapshot, date);
  const dep = computeDeparture(snapshot, date, settings);
  const pack = buildPack(snapshot, date);
  const changes = changesForUpcomingDay(snapshot, date, today);
  const hw = pendingHomework(snapshot, today).slice(0, 3);
  const tests = upcomingTests(snapshot, today).slice(0, 2);

  const lines: string[] = [`**${relativeDayLabel(date, today)} · ${lessons.length} cours**`, ""];

  if (dep) lines.push(`- **Départ : ${formatMinutesFr(dep.departMinutes)}.** ${departureDetail(dep, settings)}`);

  if (changes.length > 0) {
    lines.push(`- **À changer :** ${changes.map((c) => c.summary).join(" · ")}.`);
  } else {
    lines.push("- **À changer :** rien de nouveau détecté pour cette journée.");
  }

  const baseItems = new Set(["Trousse", "Carnet de correspondance"]);
  const orderedItems = [
    ...pack.uniqueItems.filter((item) => !baseItems.has(item)),
    ...pack.uniqueItems.filter((item) => baseItems.has(item)),
  ];
  const shownItems = orderedItems.slice(0, 8).join(", ");
  lines.push(`- **Dans le sac :** ${shownItems}${orderedItems.length > 8 ? "…" : "."}`);

  if (hw.length > 0) {
    lines.push(
      `- **À faire en priorité :** ${hw
        .map((h) => `${truncate(h.description, 70)} (${h.subject}, ${dueLabel(h.date, today)})`)
        .join(" ; ")}.`,
    );
  } else {
    lines.push("- **À faire :** aucun devoir en attente. Tu es à jour.");
  }

  if (tests.length > 0) {
    lines.push(
      `- **Contrôles à préparer :** ${tests
        .map((t) => `${t.subject} ${relativeDayLabel(t.date, today).toLowerCase()}${t.memo ? ` (${t.memo})` : ""}`)
        .join(" ; ")}.`,
    );
  }

  if (changes.some((c) => c.type === "added")) {
    const last = lessons[lessons.length - 1];
    if (last) lines.push(`- **Journée allongée :** dernier cours à ${formatTimeFr(last.end)}. Prévois un en-cas.`);
  }

  return lines.join("\n");
}

function localAnswer(question: string, snapshot: Snapshot, settings: Settings, now: Date): string {
  const q = normalize(question);
  const today = todayISO(now);
  const date = getUpcomingSchoolDay(snapshot, now);

  if (!date) {
    return "Je ne trouve aucun cours à venir dans les données Pronote. Essaie de synchroniser à nouveau.";
  }

  const lessons = lessonsForDate(snapshot, date);
  const dep = computeDeparture(snapshot, date, settings);
  const dayLabel = relativeDayLabel(date, today);

  if (/partir|depart|quelle heure|quand (je )?(dois|part)|trajet|prepar/.test(q)) {
    if (!dep) return "Je ne trouve pas de premier cours pour calculer l'heure de départ.";
    const lines = [
      `Pour **${dayLabel.toLowerCase()}**, ${lowerFirst(departureLine(dep, settings))}`,
      "",
      "Détail du calcul :",
      `- Premier cours : ${formatTimeFr(dep.firstLesson.start)} — ${dep.firstLesson.subject}${dep.firstLesson.room ? `, salle ${dep.firstLesson.room}` : ""}.`,
      `- Trajet : ${settings.travelMinutes} min (${TRANSPORT_LABELS[settings.transport].toLowerCase()}).`,
      `- Marge de sécurité : ${settings.marginMinutes} min.`,
      `- Préparation : ${settings.prepMinutes} min, donc ${formatMinutesFr(dep.prepMinutes)}.`,
      "",
      "Tu peux modifier le temps de trajet et la marge dans les réglages.",
    ];
    const dayChanges = changesForUpcomingDay(snapshot, date, today);
    if (dayChanges.length > 0) {
      lines.push("", "À prendre en compte :", ...dayChanges.map(describeChange));
    }
    return lines.join("\n");
  }

  if (/sac|cahier|cartable|materiel|quoi prendre|prendre/.test(q)) {
    const pack = buildPack(snapshot, date);
    const lines = [
      `**Ton sac pour ${dayLabel.toLowerCase()} :**`,
      "",
      ...pack.groups.map((g) => `- **${g.subject}** : ${g.items.join(", ")}.`),
      "",
      "N'oublie pas : trousse et carnet de correspondance.",
      "",
      "_Le matériel est une suggestion basée sur les matières : Pronote n'indique pas la liste des cahiers._",
    ];
    return lines.join("\n");
  }

  if (/change|changer|modif|annul|deplac|salle|nouveau|nouvelle/.test(q)) {
    const dayChanges = changesForUpcomingDay(snapshot, date, today);
    const shownIds = new Set(dayChanges.map((c) => c.id));
    const futureChanges = snapshot.changes.filter(
      (c) => c.date >= today && c.date <= addDays(today, 7) && !shownIds.has(c.id),
    );
    const lines: string[] = [];
    if (dayChanges.length > 0) {
      lines.push(`**Ce qui change pour ${dayLabel.toLowerCase()} :**`, "", ...dayChanges.map(describeChange));
      lines.push("", "Pense à ajuster ton sac en conséquence : les cours annulés ne comptent pas.");
    } else {
      lines.push(`**Aucun changement détecté pour ${dayLabel.toLowerCase()}.** Rien à modifier dans ton sac ou tes horaires.`);
    }
    if (futureChanges.length > 0) {
      lines.push("", "**Plus tard cette semaine :**", ...futureChanges.slice(0, 5).map(describeChange));
    }
    if (snapshot.source === "pronote" && snapshot.changes.length === 0) {
      lines.push(
        "",
        "Les changements sont détectés en comparant Pronote avec ta dernière synchronisation. Si c'est ta première connexion, il n'y a pas encore d'historique.",
      );
    }
    return lines.join("\n");
  }

  if (/devoir|faire|reviser|controle|evaluation|exam|interro/.test(q)) {
    const hw = pendingHomework(snapshot, today);
    const tests = upcomingTests(snapshot, today);
    const lines: string[] = ["**Tes devoirs en attente :**", ""];
    if (hw.length === 0) lines.push("- Aucun devoir en attente. Tu es à jour !");
    else {
      for (const h of hw.slice(0, 10)) {
        const late = h.date < today ? " — **en retard**" : "";
        lines.push(`- **${h.subject}** : ${truncate(h.description, 110)} (${dueLabel(h.date, today)}${late}).`);
      }
      if (hw.length > 10) lines.push(`- … et ${hw.length - 10} autre(s) devoir(s).`);
    }
    if (tests.length > 0) {
      lines.push("", "**Contrôles à venir :**");
      for (const t of tests.slice(0, 5)) {
        lines.push(
          `- **${t.subject}** ${relativeDayLabel(t.date, today).toLowerCase()} à ${formatTimeFr(t.start)}${t.memo ? ` — ${t.memo}` : ""}.`,
        );
      }
    }
    lines.push("", "Conseil : commence par le devoir le plus proche, puis celui de la matière du prochain cours.");
    return lines.join("\n");
  }

  if (/emploi|planning|cours|edt|semaine|demain|aujourd/.test(q)) {
    if (/semaine/.test(q)) {
      const dates = [
        ...new Set(
          snapshot.lessons.filter((l) => l.date >= today && l.date <= addDays(today, 7)).map((l) => l.date),
        ),
      ].sort();
      const lines = ["**Ton planning des 7 prochains jours :**", ""];
      let count = 0;
      for (const d of dates) {
        const active = lessonsForDate(snapshot, d);
        if (active.length === 0) continue;
        count++;
        lines.push(
          `- **${relativeDayLabel(d, today)}** : ${formatTimeFr(active[0].start)}–${formatTimeFr(active[active.length - 1].end)} · ${active.map((l) => l.subject).join(", ")}.`,
        );
      }
      if (count === 0) lines.push("- Aucun cours trouvé sur cette période.");
      return lines.join("\n");
    }
    const lines = [`**${dayLabel} — ${lessons.length} cours :**`, ""];
    for (const l of lessons) {
      let text = describeLesson(l);
      const change = snapshot.changes.find((c) => c.date === date && normalize(c.summary).includes(normalize(l.subject)) && c.type === "room");
      if (change) text += ` — ${change.summary}`;
      if (l.test) text += " — **contrôle**";
      lines.push(text);
    }
    const canceled = lessonsForDate(snapshot, date, true).filter((l) => l.canceled);
    if (canceled.length > 0) {
      lines.push("", `Annulé(s) : ${canceled.map((l) => `${l.subject} (${formatTimeFr(l.start)})`).join(", ")}.`);
    }
    return lines.join("\n");
  }

  return `${localBrief(snapshot, settings, now)}\n\n_Tu peux me demander : l'heure de départ, ton sac, ce qui change, tes devoirs ou ton emploi du temps._`;
}

function buildContext(snapshot: Snapshot, settings: Settings, now: Date) {
  const today = todayISO(now);
  const upcoming = getUpcomingSchoolDay(snapshot, now);
  const upcomingLessons = upcoming ? lessonsForDate(snapshot, upcoming) : [];
  const dep = upcoming ? computeDeparture(snapshot, upcoming, settings) : null;
  const pack = upcoming ? buildPack(snapshot, upcoming) : null;

  const nextDates = [
    ...new Set(
      snapshot.lessons.filter((l) => l.date >= today && l.date <= addDays(today, 10)).map((l) => l.date),
    ),
  ]
    .sort()
    .slice(0, 5);

  return {
    maintenant: { date: today, heure: formatMinutesFr(parisNow(now).minutes), fuseau: PARIS_TZ },
    reglages: {
      trajetMinutes: settings.travelMinutes,
      transport: TRANSPORT_LABELS[settings.transport],
      margeMinutes: settings.marginMinutes,
      preparationMinutes: settings.prepMinutes,
      regleDepart: "heure de départ = heure du premier cours - trajet - marge ; préparation = départ - préparation",
    },
    eleve: snapshot.user,
    prochainJour: upcoming
      ? {
          date: upcoming,
          libelle: relativeDayLabel(upcoming, today),
          heureDeDepart: dep ? formatMinutesFr(dep.departMinutes) : null,
          heurePreparation: dep ? formatMinutesFr(dep.prepMinutes) : null,
          cours: upcomingLessons.map((l) => ({
            horaire: `${l.start}-${l.end}`,
            matiere: l.subject,
            salle: l.room,
            professeur: l.teacher,
            controle: l.test || undefined,
            note: l.memo,
          })),
          coursAnnules: lessonsForDate(snapshot, upcoming, true)
            .filter((l) => l.canceled)
            .map((l) => ({ horaire: `${l.start}-${l.end}`, matiere: l.subject })),
          changements: changesForUpcomingDay(snapshot, upcoming, today),
          sac: pack?.groups.map((g) => ({ matiere: g.subject, materiaux: g.items })),
          sacListe: pack?.uniqueItems,
        }
      : null,
    autresJours: nextDates.map((date) => ({
      date,
      libelle: relativeDayLabel(date, today),
      cours: lessonsForDate(snapshot, date).map((l) => ({
        horaire: `${l.start}-${l.end}`,
        matiere: l.subject,
        salle: l.room,
        controle: l.test || undefined,
        note: l.memo,
      })),
    })),
    devoirsNonFaits: pendingHomework(snapshot, today)
      .slice(0, 12)
      .map((h) => ({ matiere: h.subject, devoir: truncate(h.description, 220), pour: h.date, libelle: dueLabel(h.date, today) })),
    controles: upcomingTests(snapshot, today)
      .slice(0, 6)
      .map((l) => ({ matiere: l.subject, date: l.date, heure: l.start, note: l.memo })),
    changements: snapshot.changes
      .filter((c) => c.date >= today && c.date <= addDays(today, 10))
      .slice(0, 12),
    note: "Le matériel (cahiers) est une suggestion basée sur les matières. Les changements viennent de la comparaison avec la synchronisation précédente.",
  };
}

const SYSTEM_PROMPT = `Tu es Cap, le copilote scolaire de l'élève dans l'application Cap.
Tu réponds toujours en français, de façon brève, chaleureuse et concrète (environ 150 mots maximum, sauf demande explicite).
Tu t'appuies UNIQUEMENT sur les données du CONTEXTE ci-dessous. Si une information manque, dis-le simplement.

Règles importantes :
- Heure de départ : utilise prochainJour.heureDeDepart. Elle vaut premier cours - trajet - marge. L'heure de préparation vaut départ - préparation.
- "Qu'est-ce qui change ?" : utilise uniquement prochainJour.changements (et changements). Si la liste est vide, dis qu'aucun changement n'est détecté. Ne fabrique jamais de changement.
- Cahiers et sac : utilise prochainJour.sac. Cite les cahiers et le matériel utiles par matière. Précise que c'est une suggestion.
- Les cours annulés ne comptent ni dans le sac ni pour l'heure de départ.
- Devoirs : priorise par date de rendu. Signale ceux en retard.
- Emploi du temps : n'invente jamais de cours, d'horaire, de salle ou de professeur.
- Pour un briefing, structure en puces courtes : Départ, À changer, Dans le sac, À faire. Commence directement, sans phrase d'introduction.
- Markdown simple autorisé : **gras**, listes à puces. Pas de tableau, pas de titre inutile.`;

interface AiRequest {
  mode: "brief" | "chat";
  question?: string;
  history?: ChatMessage[];
  snapshot: Snapshot;
  settings: Settings;
}

interface AiResult {
  text: string;
  source: "ai" | "local";
  warning?: string;
  model?: string;
}

function localResponse(req: AiRequest, now: Date): string {
  if (req.mode === "brief") return localBrief(req.snapshot, req.settings, now);
  return localAnswer(req.question ?? "", req.snapshot, req.settings, now);
}

export async function answerWithAi(
  req: AiRequest,
  now: Date = new Date(),
  config: AiConfig = aiConfigFromEnv(process.env),
): Promise<AiResult> {
  const key = config.apiKey;
  if (!key) {
    return { text: localResponse(req, now), source: "local" };
  }

  const context = buildContext(req.snapshot, req.settings, now);
  const system = `${SYSTEM_PROMPT}\n\nCONTEXTE:\n${JSON.stringify(context)}`;

  const messages: Array<{ role: "system" | "user" | "assistant"; content: string }> = [
    { role: "system", content: system },
  ];

  if (req.mode === "chat" && Array.isArray(req.history)) {
    for (const message of req.history.slice(-8)) {
      if (
        (message.role === "user" || message.role === "assistant") &&
        typeof message.content === "string" &&
        message.content.trim()
      ) {
        messages.push({ role: message.role, content: truncate(message.content, 1600) });
      }
    }
  }

  const userPrompt =
    req.mode === "brief"
      ? "Prépare le briefing de la prochaine journée de cours : heure de départ, ce qui change, ce que je mets dans mon sac, et les devoirs à faire en priorité. Commence directement par le contenu."
      : truncate((req.question ?? "").trim(), 1200) || "Que dois-je retenir pour ma prochaine journée ?";

  messages.push({ role: "user", content: userPrompt });

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 40_000);
  try {
    const response = await fetch(config.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages,
        temperature: 0.3,
        max_tokens: req.mode === "brief" ? 1000 : 1100,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const raw = await response.text().catch(() => "");
      const code = response.status;
      const warning =
        code === 401
          ? "L'IA en ligne a refusé la clé API (401). Vérifie BASETEN_API_KEY. Réponse locale affichée."
          : code === 402
            ? "Le compte IA n'a plus de crédit (402). Réponse locale affichée."
            : `L'IA en ligne n'a pas répondu (code ${code}). Réponse locale affichée.`;
      console.error(`[ai] Baseten ${code}: ${raw.slice(0, 200)}`);
      return { text: localResponse(req, now), source: "local", warning };
    }

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const rawContent = data.choices?.[0]?.message?.content;
    let text = "";
    if (typeof rawContent === "string") text = rawContent.trim();
    else if (Array.isArray(rawContent)) {
      text = rawContent
        .map((part) => (part && typeof part === "object" && "text" in part ? String((part as { text: unknown }).text) : ""))
        .join("")
        .trim();
    }

    if (!text) {
      return {
        text: localResponse(req, now),
        source: "local",
        warning: "L'IA en ligne a renvoyé une réponse vide. Réponse locale affichée.",
      };
    }

    return { text, source: "ai", model: config.model };
  } catch (error) {
    const aborted = error instanceof Error && error.name === "AbortError";
    console.error(`[ai] ${aborted ? "délai dépassé" : "erreur réseau"}`);
    return {
      text: localResponse(req, now),
      source: "local",
      warning: aborted
        ? "L'IA en ligne a mis trop de temps à répondre. Réponse locale affichée."
        : "Impossible de joindre l'IA en ligne. Réponse locale affichée.",
    };
  } finally {
    clearTimeout(timer);
  }
}
