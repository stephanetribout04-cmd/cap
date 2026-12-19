import { useState } from "react";
import {
  Backpack,
  BookOpen,
  Check,
  CheckCircle2,
  Info,
  Paperclip,
} from "lucide-react";
import {
  dueLabel,
  formatDayLong,
  getUpcomingSchoolDay,
  relativeDayLabel,
  todayISO,
} from "../../shared/date";
import { buildPack } from "../../shared/materials";
import type { Homework, Settings, Snapshot } from "../../shared/types";
import { subjectColor } from "../lib/ui";

interface HomeworkViewProps {
  snapshot: Snapshot;
  settings: Settings;
  now: Date;
  packChecks: Record<string, Record<string, boolean>>;
  onTogglePack: (date: string, item: string) => void;
  onToggleHomework: (id: string) => void;
}

type Filter = "todo" | "all" | "done";

export function HomeworkView({
  snapshot,
  now,
  packChecks,
  onTogglePack,
  onToggleHomework,
}: HomeworkViewProps) {
  const [filter, setFilter] = useState<Filter>("todo");
  const today = todayISO(now);
  const upcoming = getUpcomingSchoolDay(snapshot, now);
  const pack = upcoming ? buildPack(snapshot, upcoming) : { groups: [], uniqueItems: [] };
  const checks = upcoming ? packChecks[upcoming] ?? {} : {};
  const checkedCount = pack.uniqueItems.filter((item) => checks[item]).length;
  const progress = pack.uniqueItems.length > 0 ? Math.round((checkedCount / pack.uniqueItems.length) * 100) : 0;

  const sorted = [...snapshot.homework].sort((a, b) => a.date.localeCompare(b.date));
  const todo = sorted.filter((h) => !h.done);
  const done = sorted.filter((h) => h.done);
  const visible = filter === "todo" ? todo : filter === "done" ? [...done].reverse() : sorted;

  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: "todo", label: "À faire", count: todo.length },
    { id: "all", label: "Tous", count: sorted.length },
    { id: "done", label: "Terminés", count: done.length },
  ];

  let lastDate = "";

  return (
    <div className="page homework-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">Devoirs & matériel</span>
          <h1>Devoirs & sac</h1>
          <p>Coche ce que tu as fait et prépare ton sac pour la prochaine journée.</p>
        </div>
        <div className="filter-chips" role="group" aria-label="Filtrer les devoirs">
          {filters.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`filter-chip ${filter === f.id ? "active" : ""}`}
              onClick={() => setFilter(f.id)}
              aria-pressed={filter === f.id}
            >
              {f.label} <span>{f.count}</span>
            </button>
          ))}
        </div>
      </header>

      <div className="homework-grid">
        <section className="card homework-main" aria-label="Liste des devoirs">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-tile icon-tile-blue"><BookOpen size={19} /></span>
              <div>
                <h2>
                  {filter === "todo" ? "À faire pour bientôt" : filter === "done" ? "Devoirs terminés" : "Tous les devoirs"}
                </h2>
                <p>{visible.length} devoir{visible.length > 1 ? "s" : ""} affiché{visible.length > 1 ? "s" : ""}</p>
              </div>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="empty-state">
              <span className="empty-icon empty-icon-green"><CheckCircle2 size={26} /></span>
              <strong>{filter === "done" ? "Aucun devoir terminé pour l'instant" : "Tout est fait !"}</strong>
              <p>
                {filter === "done"
                  ? "Coche un devoir dans la liste « À faire » quand tu l'as terminé."
                  : "Tu n'as aucun devoir en attente. Profite de ton temps libre."}
              </p>
            </div>
          ) : (
            <ul className="homework-list">
              {visible.map((hw: Homework) => {
                const showDateHeader = filter === "all" && hw.date !== lastDate;
                if (showDateHeader) lastDate = hw.date;
                const late = !hw.done && hw.date < today;
                const isToday = !hw.done && hw.date === today;
                return (
                  <li key={hw.id}>
                    {showDateHeader && (
                      <div className="homework-date-sep">
                        <span>{relativeDayLabel(hw.date, today)}</span>
                        <small>{formatDayLong(hw.date)}</small>
                      </div>
                    )}
                    <div className={`homework-row ${hw.done ? "done" : ""}`}>
                      <button
                        type="button"
                        className="check-btn check-btn-lg"
                        onClick={() => onToggleHomework(hw.id)}
                        aria-label={hw.done ? `Marquer « ${hw.description} » comme à faire` : `Marquer « ${hw.description} » comme fait`}
                        aria-pressed={hw.done}
                      >
                        <span className="check-box">{hw.done && <Check size={14} strokeWidth={3} />}</span>
                      </button>
                      <div className="homework-body">
                        <div className="homework-tags">
                          <span
                            className="subject-pill"
                            style={{
                              color: subjectColor(hw.subject),
                              background: `${subjectColor(hw.subject)}18`,
                            }}
                          >
                            {hw.subject}
                          </span>
                          <span className={`due-chip ${late ? "late" : isToday ? "today" : ""}`}>
                            {hw.done ? "Terminé" : late ? "En retard" : dueLabel(hw.date, today)}
                          </span>
                          {Boolean(hw.attachmentCount) && (
                            <span className="attachment-chip"><Paperclip size={12} /> {hw.attachmentCount}</span>
                          )}
                        </div>
                        <p className="homework-desc">{hw.description}</p>
                        <span className="homework-date">
                          Pour le {formatDayLong(hw.date).toLowerCase()}
                        </span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <aside className="card pack-side" aria-label="Sac pour la prochaine journée">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-tile icon-tile-green"><Backpack size={19} /></span>
              <div>
                <h2>Sac pour {upcoming ? relativeDayLabel(upcoming, today).toLowerCase() : "bientôt"}</h2>
                <p>
                  {pack.uniqueItems.length > 0
                    ? `${checkedCount} sur ${pack.uniqueItems.length} prêts`
                    : "Aucun cours à préparer"}
                </p>
              </div>
            </div>
          </div>

          {pack.uniqueItems.length > 0 && (
            <>
              <div className="progress progress-thick" aria-hidden="true">
                <span style={{ width: `${progress}%` }} />
              </div>
              <div className="pack-groups">
                {pack.groups.map((group) => (
                  <div className="pack-group" key={group.subject}>
                    <div className="pack-subject">
                      <span className="subject-dot" style={{ background: subjectColor(group.subject) }} />
                      {group.subject}
                    </div>
                    <div className="pack-items">
                      {group.items.map((item) => {
                        const checked = Boolean(checks[item]);
                        return (
                          <button
                            key={item}
                            type="button"
                            className={`pack-item ${checked ? "checked" : ""}`}
                            onClick={() => upcoming && onTogglePack(upcoming, item)}
                            aria-pressed={checked}
                          >
                            <span className="check-box">{checked && <Check size={13} strokeWidth={3} />}</span>
                            {item}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
          {pack.uniqueItems.length === 0 && (
            <div className="empty-state empty-compact">
              <span className="empty-icon empty-icon-green"><Backpack size={24} /></span>
              <strong>Rien à préparer</strong>
              <p>Aucun cours prévu pour la prochaine journée.</p>
            </div>
          )}
          <p className="pack-note">
            <Info size={14} /> Le matériel est une suggestion basée sur les matières : Pronote n'indique pas la liste des cahiers.
          </p>
        </aside>
      </div>
    </div>
  );
}
