import {
  addDays,
  getUpcomingSchoolDay,
  parisNow,
  sortLessons,
  todayISO,
  weekday,
} from "./date";
import type { Change, Homework, Lesson, Snapshot } from "./types";

type LessonSeed = Omit<Lesson, "id" | "date">;

function seed(start: string, end: string, subject: string, teacher: string, room: string): LessonSeed {
  return { start, end, subject, teacher, room, canceled: false, test: false };
}

const TEMPLATES: Record<number, LessonSeed[]> = {
  1: [
    seed("08:00", "09:00", "Mathématiques", "Mme Martin", "204"),
    seed("09:00", "10:00", "Français", "M. Bernard", "108"),
    seed("10:15", "11:15", "Histoire-Géo", "Mme Petit", "112"),
    seed("11:15", "12:15", "Anglais", "Mme Durand", "105"),
    seed("13:30", "14:30", "SVT", "M. Moreau", "Labo 2"),
    seed("14:30", "15:30", "EPS", "M. Leroy", "Gymnase"),
    seed("15:45", "16:45", "Technologie", "M. Simon", "301"),
  ],
  2: [
    seed("08:00", "09:00", "Physique-Chimie", "M. Faure", "Labo 1"),
    seed("09:00", "10:00", "Physique-Chimie", "M. Faure", "Labo 1"),
    seed("10:15", "11:15", "Espagnol", "Mme Vidal", "210"),
    seed("11:15", "12:15", "Français", "M. Bernard", "108"),
    seed("13:30", "14:30", "Anglais", "Mme Durand", "105"),
    seed("14:30", "15:30", "Histoire-Géo", "Mme Petit", "112"),
  ],
  3: [
    seed("08:00", "09:00", "Français", "M. Bernard", "108"),
    seed("09:00", "10:00", "Mathématiques", "Mme Martin", "204"),
    seed("10:15", "11:15", "Musique", "M. Blanc", "Salle musique"),
    seed("11:15", "12:15", "Anglais", "Mme Durand", "105"),
  ],
  4: [
    seed("08:00", "09:00", "SVT", "M. Moreau", "Labo 2"),
    seed("09:00", "10:00", "SVT", "M. Moreau", "Labo 2"),
    seed("10:15", "11:15", "Mathématiques", "Mme Martin", "204"),
    seed("11:15", "12:15", "Histoire-Géo", "Mme Petit", "112"),
    seed("13:30", "14:30", "EPS", "M. Leroy", "Gymnase"),
    seed("14:30", "15:30", "Espagnol", "Mme Vidal", "210"),
    seed("15:45", "16:45", "Arts plastiques", "Mme Garnier", "Salle 12"),
  ],
  5: [
    seed("08:00", "09:00", "Physique-Chimie", "M. Faure", "Labo 1"),
    seed("09:00", "10:00", "Français", "M. Bernard", "108"),
    seed("10:15", "11:15", "Anglais", "Mme Durand", "105"),
    seed("11:15", "12:15", "Mathématiques", "Mme Martin", "204"),
    seed("13:30", "14:30", "Technologie", "M. Simon", "301"),
    seed("14:30", "15:30", "Histoire-Géo", "Mme Petit", "112"),
  ],
};

function slug(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-");
}

/** Jeu de données réaliste pour essayer l'app sans identifiants Pronote. */
export function generateDemoSnapshot(now: Date = new Date()): Snapshot {
  const today = todayISO(now);
  const { minutes: nowMinutes } = parisNow(now);
  const lessons: Lesson[] = [];

  // Trois semaines de cours : la semaine passée, celle-ci et la suivante.
  for (let offset = -7; offset <= 21; offset++) {
    const date = addDays(today, offset);
    const templates = TEMPLATES[weekday(date)];
    if (!templates) continue;
    templates.forEach((tpl, index) => {
      lessons.push({
        ...tpl,
        id: `demo-${date}-${index}-${slug(tpl.subject)}`,
        date,
      });
    });
  }

  const byDate = (date: string) =>
    sortLessons(lessons.filter((l) => l.date === date && !l.canceled));

  // Un contrôle à venir pour rendre les conseils de révision utiles.
  const controlDate = addDays(today, 2);
  const control = byDate(addDays(today, 3)).find((l) => /anglais/i.test(l.subject)) ??
    byDate(addDays(today, 4)).find((l) => /anglais/i.test(l.subject));
  if (control) {
    control.test = true;
    control.memo = "Contrôle de vocabulaire : Unit 3";
  }
  void controlDate;

  const draft: Snapshot = {
    source: "demo",
    fetchedAt: now.toISOString(),
    user: { name: "Léa", className: "3e B", establishment: "Collège Victor-Hugo (démo)" },
    lessons,
    homework: [],
    changes: [],
  };

  const target = getUpcomingSchoolDay(draft, now);
  const changes: Change[] = [];

  if (target) {
    const dayLessons = byDate(target);
    const language = dayLessons.find((l) => /anglais|espagnol|allemand/i.test(l.subject)) ?? dayLessons[0];

    // 1. Changement de salle.
    if (language) {
      const oldRoom = language.room;
      language.room = oldRoom === "105" ? "208" : "B12";
      changes.push({
        id: `demo-change-room-${target}`,
        type: "room",
        date: target,
        subject: language.subject,
        summary: `${language.subject} : nouvelle salle ${language.room}`,
        detail: `Le cours de ${language.start} passe de la salle ${oldRoom} à la salle ${language.room}.`,
      });
    }

    // 2. Cours annulé (on évite le cours déjà déplacé).
    const cancelable = dayLessons.filter((l) => l.id !== language?.id);
    const canceled = cancelable[cancelable.length - 1];
    if (canceled) {
      canceled.canceled = true;
      changes.push({
        id: `demo-change-canceled-${target}`,
        type: "canceled",
        date: target,
        subject: canceled.subject,
        summary: `${canceled.subject} annulé à ${canceled.start}`,
        detail: `Le cours de ${canceled.start}–${canceled.end} avec ${canceled.teacher} est annulé. Tu peux retirer le matériel correspondant de ton sac.`,
      });
    }

    // 3. Cours ajouté en fin de journée.
    const addedStart = "17:00";
    lessons.push({
      id: `demo-${target}-added-vie-de-classe`,
      date: target,
      start: addedStart,
      end: "17:45",
      subject: "Vie de classe",
      teacher: "Mme Roux",
      room: "101",
      canceled: false,
      test: false,
      memo: "Bilan du trimestre et orientation.",
    });
    changes.push({
      id: `demo-change-added-${target}`,
      type: "added",
      date: target,
      subject: "Vie de classe",
      summary: "Vie de classe ajoutée à 17h00",
      detail: "Salle 101 avec Mme Roux. La journée se termine 1 heure plus tard que d'habitude.",
    });
  }

  const base = target ?? addDays(today, 1);
  const homeworkSeed: Array<Omit<Homework, "id">> = [
    {
      date: addDays(base, 1),
      subject: "Mathématiques",
      description: "Exercices 12 et 13 p. 87",
      done: false,
    },
    {
      date: addDays(base, 2),
      subject: "Français",
      description: "Lire le chapitre 4 et répondre aux questions 1 à 3",
      done: false,
      attachmentCount: 1,
    },
    {
      date: addDays(base, 2),
      subject: "Anglais",
      description: "Réviser le vocabulaire Unit 3 (contrôle)",
      done: false,
    },
    {
      date: addDays(base, 2),
      subject: "Physique-Chimie",
      description: "Exercices 12 et 13 p. 87",
      done: false,
    },
    {
      date: addDays(base, 3),
      subject: "Histoire-Géo",
      description: "Apprendre la leçon sur la Révolution française",
      done: false,
    },
    {
      date: addDays(base, 4),
      subject: "SVT",
      description: "Faire le schéma bilan et le légender",
      done: false,
    },
    {
      date: addDays(base, 4),
      subject: "Espagnol",
      description: "Apprendre les verbes irréguliers",
      done: true,
    },
    {
      date: addDays(base, 5),
      subject: "Technologie",
      description: "Terminer la fiche d'activité 2",
      done: false,
    },
  ];

  const homework: Homework[] = homeworkSeed.map((hw, index) => ({
    ...hw,
    id: `demo-hw-${index}`,
  }));

  if (target) {
    changes.push({
      id: `demo-change-homework-${target}`,
      type: "homework",
      date: target,
      subject: "Physique-Chimie",
      summary: "Nouveau devoir en Physique-Chimie",
      detail: "Exercices 12 et 13 p. 87, à rendre dans 2 jours.",
    });
  }

  draft.homework = homework.sort((a, b) => a.date.localeCompare(b.date));
  draft.changes = changes;

  // Sécurité : garder les cours triés.
  draft.lessons = sortLessons(lessons);
  void nowMinutes;
  return draft;
}
