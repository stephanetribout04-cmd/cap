import { addDays, dueLabel, formatDayLong, formatTimeFr, todayISO } from "../../shared/date";
import type { Change, Lesson, Snapshot } from "../../shared/types";

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * Compare la nouvelle synchronisation Pronote à la précédente.
 * Renvoie uniquement les nouveautés utiles pour les 10 prochains jours.
 */
export function computeChanges(prev: Snapshot | null, next: Snapshot, now: Date = new Date()): Change[] {
  if (next.source !== "pronote") return next.changes;
  if (!prev || prev.source !== "pronote") return [];

  const prevTime = new Date(prev.fetchedAt).getTime();
  if (Number.isFinite(prevTime) && now.getTime() - prevTime > 14 * 24 * 60 * 60 * 1000) return [];

  const today = todayISO(now);
  const maxDate = addDays(today, 10);
  const inWindow = (date: string) => date >= today && date <= maxDate;

  const prevLessons = prev.lessons.filter((l) => inWindow(l.date));
  const nextLessons = next.lessons.filter((l) => inWindow(l.date));
  const prevActive = prevLessons.filter((l) => !l.canceled);
  const nextActive = nextLessons.filter((l) => !l.canceled);

  const matchedPrev = new Set<string>();
  const changes: Change[] = [];
  let counter = 0;
  const add = (change: Omit<Change, "id">) => {
    counter += 1;
    changes.push({ ...change, id: `chg-${counter}-${change.type}-${change.date}` });
  };

  const sameSlot = (a: Lesson, b: Lesson) => a.date === b.date && a.start === b.start && a.subject === b.subject;

  const findPrev = (n: Lesson): Lesson | undefined => {
    const byId = prevActive.find((p) => p.id === n.id);
    if (byId) return byId;
    return prevActive.find((p) => !matchedPrev.has(p.id) && sameSlot(p, n));
  };

  for (const n of nextActive) {
    const p = findPrev(n);
    if (!p) {
      add({
        type: "added",
        date: n.date,
        subject: n.subject,
        summary: `${n.subject} ajouté à ${formatTimeFr(n.start)}`,
        detail: `${formatDayLong(n.date)}${n.room ? `, salle ${n.room}` : ""}${n.teacher ? ` avec ${n.teacher}` : ""}.`,
      });
      continue;
    }
    matchedPrev.add(p.id);

    if (p.date !== n.date || p.start !== n.start || p.end !== n.end) {
      add({
        type: "moved",
        date: n.date,
        subject: n.subject,
        summary: `${n.subject} déplacé : ${formatTimeFr(p.start)} → ${formatTimeFr(n.start)}`,
        detail: `Nouveau créneau le ${formatDayLong(n.date).toLowerCase()} de ${formatTimeFr(n.start)} à ${formatTimeFr(n.end)}${n.room ? `, salle ${n.room}` : ""}.`,
      });
    } else if ((p.room || "") !== (n.room || "")) {
      add({
        type: "room",
        date: n.date,
        subject: n.subject,
        summary: `${n.subject} : nouvelle salle ${n.room || "non précisée"}`,
        detail: `Le cours de ${formatTimeFr(n.start)} passe de la salle ${p.room || "non précisée"} à ${n.room || "une salle non précisée"}.`,
      });
    }
  }

  for (const p of prevActive) {
    if (matchedPrev.has(p.id)) continue;
    const stillExists = nextActive.some((n) => n.id === p.id || sameSlot(n, p));
    if (stillExists) continue;

    const canceledVersion =
      nextLessons.find((n) => n.id === p.id && n.canceled) ??
      nextLessons.find((n) => sameSlot(n, p) && n.canceled);

    if (canceledVersion) {
      add({
        type: "canceled",
        date: p.date,
        subject: p.subject,
        summary: `${p.subject} annulé à ${formatTimeFr(p.start)}`,
        detail: `Le cours de ${formatTimeFr(p.start)}–${formatTimeFr(p.end)}${p.teacher ? ` avec ${p.teacher}` : ""} est annulé. Tu peux retirer le matériel correspondant de ton sac.`,
      });
    } else {
      add({
        type: "removed",
        date: p.date,
        subject: p.subject,
        summary: `${p.subject} supprimé (${formatTimeFr(p.start)})`,
        detail: `Ce cours du ${formatDayLong(p.date).toLowerCase()} n'apparaît plus dans Pronote.`,
      });
    }
  }

  const prevIds = new Set(prev.homework.map((h) => h.id));
  const prevSignatures = new Set(prev.homework.map((h) => `${h.subject}|${h.date}|${h.description}`));
  const homeworkLimit = addDays(today, 14);
  for (const h of next.homework) {
    if (h.date < today || h.date > homeworkLimit) continue;
    if (prevIds.has(h.id) || prevSignatures.has(`${h.subject}|${h.date}|${h.description}`)) continue;
    add({
      type: "homework",
      date: today,
      subject: h.subject,
      summary: `Nouveau devoir en ${h.subject}`,
      detail: `${truncate(h.description, 140)} (${dueLabel(h.date, today)}).`,
    });
  }

  return changes
    .sort((a, b) => (a.date === b.date ? a.type.localeCompare(b.type) : a.date.localeCompare(b.date)))
    .slice(0, 20);
}

/** Fusionne les cases « devoir fait » locales avec la nouvelle synchronisation. */
export function mergeLocalHomeworkDone(prev: Snapshot | null, next: Snapshot): Snapshot {
  if (!prev) return next;
  const doneIds = new Set(prev.homework.filter((h) => h.done).map((h) => h.id));
  const doneSignatures = new Set(
    prev.homework.filter((h) => h.done).map((h) => `${h.subject}|${h.date}|${h.description}`),
  );
  return {
    ...next,
    homework: next.homework.map((h) =>
      h.done || doneIds.has(h.id) || doneSignatures.has(`${h.subject}|${h.date}|${h.description}`)
        ? { ...h, done: true }
        : h,
    ),
  };
}
