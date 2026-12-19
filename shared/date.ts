import type { DepartureInfo, Lesson, Settings, Snapshot } from "./types";

export const PARIS_TZ = "Europe/Paris";

const parisParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: PARIS_TZ,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Date et heure courantes à Paris, sans dépendre du fuseau du serveur. */
export function parisNow(now: Date = new Date()): { date: string; minutes: number } {
  const parts = Object.fromEntries(
    parisParts.formatToParts(now).map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function todayISO(now: Date = new Date()): string {
  return parisNow(now).date;
}

function asUTC(iso: string): Date {
  return new Date(`${iso}T12:00:00Z`);
}

export function toISO(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(iso: string, days: number): string {
  const d = asUTC(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return toISO(d);
}

/** 1 = lundi … 7 = dimanche */
export function weekday(iso: string): number {
  const d = asUTC(iso).getUTCDay();
  return d === 0 ? 7 : d;
}

export function mondayOf(iso: string): string {
  return addDays(iso, -(weekday(iso) - 1));
}

export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i));
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + (m || 0);
}

export function minutesToTime(total: number): string {
  const wrapped = ((total % 1440) + 1440) % 1440;
  const h = Math.floor(wrapped / 60);
  const m = wrapped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** 07:35 -> 07h35 */
export function formatTimeFr(time: string): string {
  return time.replace(":", "h");
}

export function formatMinutesFr(total: number): string {
  return formatTimeFr(minutesToTime(total));
}

export function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function formatDayLong(iso: string): string {
  const text = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(asUTC(iso));
  return capitalize(text);
}

export function formatDayShort(iso: string): string {
  return new Intl.DateTimeFormat("fr-FR", {
    weekday: "short",
    day: "numeric",
    timeZone: "UTC",
  })
    .format(asUTC(iso))
    .replace(".", "");
}

export function formatMonthYear(iso: string): string {
  return capitalize(
    new Intl.DateTimeFormat("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" }).format(
      asUTC(iso),
    ),
  );
}

export function formatShortDate(iso: string): string {
  const d = asUTC(iso);
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}`;
}

export function relativeDayLabel(iso: string, today: string): string {
  if (iso === today) return "Aujourd'hui";
  if (iso === addDays(today, 1)) return "Demain";
  if (iso === addDays(today, -1)) return "Hier";
  return formatDayLong(iso);
}

export function dueLabel(iso: string, today: string): string {
  if (iso <= today) return "à faire";
  if (iso === addDays(today, 1)) return "pour demain";
  return `pour ${formatDayLong(iso).toLowerCase()}`;
}

export function humanDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${String(m).padStart(2, "0")}`;
}

export function sortLessons(lessons: Lesson[]): Lesson[] {
  return [...lessons].sort((a, b) =>
    a.date === b.date ? a.start.localeCompare(b.start) : a.date.localeCompare(b.date),
  );
}

export function lessonsForDate(snapshot: Snapshot, date: string, includeCanceled = false): Lesson[] {
  return sortLessons(
    snapshot.lessons.filter((l) => l.date === date && (includeCanceled || !l.canceled)),
  );
}

/** Prochain jour avec au moins un cours non annulé qui n'est pas encore terminé. */
export function getUpcomingSchoolDay(snapshot: Snapshot, now: Date = new Date()): string | null {
  const { date: today, minutes: nowMinutes } = parisNow(now);
  const dates = [
    ...new Set(
      snapshot.lessons
        .filter((l) => l.date >= today)
        .sort((a, b) => a.date.localeCompare(b.date))
        .map((l) => l.date),
    ),
  ];

  for (const date of dates) {
    const active = snapshot.lessons.filter((l) => l.date === date && !l.canceled);
    if (active.length === 0) continue;
    if (date === today) {
      const hasRemaining = active.some((l) => timeToMinutes(l.end) > nowMinutes);
      if (hasRemaining) return date;
    } else {
      return date;
    }
  }

  // Repli : premier jour qui contient des cours, même annulés.
  return dates[0] ?? null;
}

export function computeDeparture(
  snapshot: Snapshot,
  date: string,
  settings: Settings,
): DepartureInfo | null {
  const lessons = lessonsForDate(snapshot, date);
  if (lessons.length === 0) return null;
  const firstLesson = lessons[0];
  const startMinutes = timeToMinutes(firstLesson.start);
  const departMinutes = startMinutes - settings.travelMinutes - settings.marginMinutes;
  const prepMinutes = Math.max(0, departMinutes - settings.prepMinutes);
  return { date, firstLesson, startMinutes, departMinutes, prepMinutes };
}

/** Changements à retenir pour la prochaine journée : ceux du jour + les nouveaux devoirs détectés d'ici là. */
export function changesForUpcomingDay(
  snapshot: Snapshot,
  upcoming: string,
  today: string = todayISO(),
): Snapshot["changes"] {
  return snapshot.changes.filter(
    (c) => c.date === upcoming || (c.type === "homework" && c.date >= today && c.date <= upcoming),
  );
}

export const TRANSPORT_LABELS: Record<Settings["transport"], string> = {
  bus: "Transports en commun",
  walk: "À pied",
  bike: "Vélo",
  car: "Voiture",
  other: "Autre",
};
