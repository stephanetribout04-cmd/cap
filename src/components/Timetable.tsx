import { useMemo, useState, type CSSProperties } from "react";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Info,
  MapPin,
  Plus,
} from "lucide-react";
import {
  addDays,
  formatDayLong,
  formatDayShort,
  formatTimeFr,
  getUpcomingSchoolDay,
  lessonsForDate,
  mondayOf,
  sortLessons,
  todayISO,
  weekDays,
} from "../../shared/date";
import type { Change, Lesson, Snapshot } from "../../shared/types";
import { subjectColor } from "../lib/ui";

interface TimetableProps {
  snapshot: Snapshot;
  now: Date;
}

const CHANGE_META: Record<Change["type"], { icon: typeof MapPin; label: string }> = {
  room: { icon: MapPin, label: "Salle" },
  canceled: { icon: AlertTriangle, label: "Annulé" },
  added: { icon: Plus, label: "Ajouté" },
  moved: { icon: ArrowRight, label: "Déplacé" },
  removed: { icon: AlertTriangle, label: "Supprimé" },
  homework: { icon: BookOpen, label: "Devoir" },
  other: { icon: Info, label: "Info" },
};

function LessonCard({ lesson, compact = false }: { lesson: Lesson; compact?: boolean }) {
  const color = subjectColor(lesson.subject);
  return (
    <article
      className={`lesson-card ${lesson.canceled ? "canceled" : ""} ${lesson.test ? "has-test" : ""} ${compact ? "compact" : ""}`}
      style={{ "--subject-color": color } as CSSProperties}
    >
      <div className="lesson-top">
        <span className="lesson-time">{formatTimeFr(lesson.start)}–{formatTimeFr(lesson.end)}</span>
        <span className="lesson-badges">
          {lesson.test && <span className="mini-badge mini-badge-coral">Contrôle</span>}
          {lesson.canceled && <span className="mini-badge mini-badge-muted">Annulé</span>}
        </span>
      </div>
      <strong className="lesson-subject">{lesson.subject}</strong>
      {(lesson.room || lesson.teacher) && (
        <span className="lesson-meta">
          {lesson.room && <span><MapPin size={12} /> {lesson.room}</span>}
          {lesson.teacher && <span>{lesson.teacher}</span>}
        </span>
      )}
      {lesson.memo && <p className="lesson-memo">{lesson.memo}</p>}
    </article>
  );
}

function DayChanges({ changes, date }: { changes: Change[]; date: string }) {
  const dayChanges = changes.filter((c) => c.date === date);
  if (dayChanges.length === 0) return null;
  return (
    <section className="card timetable-changes">
      <div className="card-head">
        <div className="card-title">
          <span className="icon-tile icon-tile-coral"><AlertTriangle size={19} /></span>
          <div>
            <h2>Changements du {formatDayLong(date).toLowerCase()}</h2>
            <p>{dayChanges.length} information{dayChanges.length > 1 ? "s" : ""} à prendre en compte</p>
          </div>
        </div>
      </div>
      <ul className="change-list change-list-grid">
        {dayChanges.map((change) => {
          const meta = CHANGE_META[change.type] ?? CHANGE_META.other;
          const Icon = meta.icon;
          return (
            <li className={`change-row change-${change.type}`} key={change.id}>
              <span className="change-icon"><Icon size={17} /></span>
              <div>
                <strong>{change.summary}</strong>
                <p>{change.detail}</p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function Timetable({ snapshot, now }: TimetableProps) {
  const today = todayISO(now);
  const upcoming = getUpcomingSchoolDay(snapshot, now);
  const anchor = upcoming ?? today;

  const [weekStart, setWeekStart] = useState(() => mondayOf(anchor));
  const [selectedDay, setSelectedDay] = useState(anchor);

  const days = useMemo(() => weekDays(weekStart), [weekStart]);
  const weekendHasLessons = days.slice(5).some((d) => snapshot.lessons.some((l) => l.date === d));
  const desktopDays = weekendHasLessons ? days : days.slice(0, 5);
  const selectedLessons = sortLessons(snapshot.lessons.filter((l) => l.date === selectedDay));
  const weekHasLessons = days.some((d) => snapshot.lessons.some((l) => l.date === d));

  function goWeek(delta: number) {
    const next = addDays(weekStart, delta * 7);
    setWeekStart(next);
    setSelectedDay(next);
  }

  function goAnchorWeek() {
    setWeekStart(mondayOf(anchor));
    setSelectedDay(anchor);
  }

  return (
    <div className="page timetable-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">Ton planning</span>
          <h1>Emploi du temps</h1>
          <p>
            Semaine du {formatDayLong(days[0]).toLowerCase()} au {formatDayLong(days[6]).toLowerCase()}.
          </p>
        </div>
        <div className="week-nav">
          <button type="button" className="icon-btn icon-btn-bordered" onClick={() => goWeek(-1)} aria-label="Semaine précédente">
            <ChevronLeft size={19} />
          </button>
          <button type="button" className="btn btn-secondary btn-week-today" onClick={goAnchorWeek}>
            Ma semaine
          </button>
          <button type="button" className="icon-btn icon-btn-bordered" onClick={() => goWeek(1)} aria-label="Semaine suivante">
            <ChevronRight size={19} />
          </button>
        </div>
      </header>

      {!weekHasLessons && (
        <div className="alert alert-info timetable-empty-banner">
          <CalendarDays size={17} /> <span>Aucun cours dans Pronote pour cette semaine. Essaie la semaine suivante.</span>
        </div>
      )}

      <div className="day-tabs" role="tablist" aria-label="Choisir un jour">
        {days.map((date) => {
          const [weekdayLabel, dayNumber] = formatDayShort(date).split(" ");
          const count = lessonsForDate(snapshot, date).length;
          const active = date === selectedDay;
          return (
            <button
              key={date}
              type="button"
              role="tab"
              aria-selected={active}
              className={`day-tab ${active ? "active" : ""} ${date === today ? "today" : ""}`}
              onClick={() => setSelectedDay(date)}
            >
              <span className="day-tab-weekday">{weekdayLabel}</span>
              <span className="day-tab-number">{dayNumber}</span>
              <span className={`day-tab-dot ${count > 0 ? "has-class" : ""}`} />
            </button>
          );
        })}
      </div>

      <div
        className="week-grid"
        style={{ "--cols": desktopDays.length } as CSSProperties}
      >
        {desktopDays.map((date) => {
          const all = sortLessons(snapshot.lessons.filter((l) => l.date === date));
          const isToday = date === today;
          const isSelected = date === selectedDay;
          return (
            <div className={`week-col ${isToday ? "today" : ""} ${isSelected ? "selected" : ""}`} key={date}>
              <button
                type="button"
                className="week-col-head"
                onClick={() => setSelectedDay(date)}
                aria-label={`Voir le détail du ${formatDayLong(date).toLowerCase()}`}
              >
                <span className="week-col-weekday">{formatDayLong(date).split(" ")[0]}</span>
                <span className="week-col-date">{formatDayLong(date).split(" ").slice(1).join(" ")}</span>
                {isToday && <span className="today-dot">Aujourd'hui</span>}
              </button>
              <div className="week-col-body">
                {all.length === 0 ? (
                  <div className="week-empty">
                    <span className="week-empty-line" />
                    <small>Pas de cours</small>
                  </div>
                ) : (
                  all.map((lesson) => <LessonCard lesson={lesson} key={lesson.id} compact />)
                )}
              </div>
            </div>
          );
        })}
      </div>

      <div className="mobile-day">
        <div className="mobile-day-head">
          <h2>{formatDayLong(selectedDay)}</h2>
          <span className="pill pill-cream">{lessonsForDate(snapshot, selectedDay).length} cours</span>
        </div>
        {selectedLessons.length === 0 ? (
          <div className="card empty-state">
            <span className="empty-icon empty-icon-green"><CalendarDays size={24} /></span>
            <strong>Pas de cours ce jour-là</strong>
            <p>Profites-en pour avancer sur tes devoirs ou te reposer.</p>
          </div>
        ) : (
          <div className="mobile-day-list">
            {selectedLessons.map((lesson) => <LessonCard lesson={lesson} key={lesson.id} />)}
          </div>
        )}
      </div>

      <DayChanges changes={snapshot.changes} date={selectedDay} />
    </div>
  );
}
