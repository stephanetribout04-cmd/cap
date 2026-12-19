import { lessonsForDate } from "./date";
import type { Pack, PackGroup, Snapshot } from "./types";

const BASE_ITEMS = ["Trousse", "Carnet de correspondance"];

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

const RULES: Array<{ test: RegExp; items: string[] }> = [
  { test: /math/, items: ["Cahier de maths", "Calculatrice", "Règle et compas"] },
  { test: /francais|lettres|grammaire|orthographe/, items: ["Cahier de français", "Livre de texte"] },
  { test: /histoire|geo|emc|geographie/, items: ["Cahier d'histoire-géo", "Feuilles"] },
  { test: /\bsvt\b|science de la vie|biologie/, items: ["Cahier de SVT", "Blouse si demandée"] },
  { test: /physique|chimie/, items: ["Cahier de physique-chimie", "Calculatrice"] },
  { test: /anglais/, items: ["Cahier d'anglais", "Livre d'anglais"] },
  { test: /espagnol/, items: ["Cahier d'espagnol", "Livre d'espagnol"] },
  { test: /allemand/, items: ["Cahier d'allemand", "Livre d'allemand"] },
  { test: /italien|latin|grec/, items: ["Cahier de langue", "Livre"] },
  { test: /\beps\b|sport|education physique/, items: ["Tenue de sport", "Baskets"] },
  { test: /arts? plastiques|dessin/, items: ["Matériel d'arts plastiques", "Feuilles de dessin"] },
  { test: /musique|chorale/, items: ["Cahier de musique"] },
  { test: /techno/, items: ["Cahier de technologie", "Calculatrice"] },
  { test: /\bses\b|sciences? economiques?/, items: ["Cahier de SES", "Calculatrice"] },
  { test: /philo/, items: ["Cahier de philosophie", "Feuilles"] },
  { test: /orientation|vie de classe/, items: ["Cahier de bord"] },
];

/** Suggestions de matériel pour une matière (Pronote ne fournit pas la liste des cahiers). */
export function materialsForSubject(subject: string): string[] {
  const key = normalize(subject);
  const match = RULES.find((r) => r.test.test(key));
  return match ? match.items : ["Cahier", "Feuilles"];
}

export function buildPack(snapshot: Snapshot, date: string): Pack {
  const lessons = lessonsForDate(snapshot, date);
  const groups: PackGroup[] = [];
  const seenSubjects = new Set<string>();
  const unique = [...BASE_ITEMS];

  for (const lesson of lessons) {
    const subject = lesson.subject.trim() || "Cours";
    if (seenSubjects.has(subject)) continue;
    seenSubjects.add(subject);
    const items = materialsForSubject(subject);
    groups.push({ subject, items });
    for (const item of items) {
      if (!unique.includes(item)) unique.push(item);
    }
  }

  return { groups, uniqueItems: unique };
}
