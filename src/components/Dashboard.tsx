import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  BookOpen,
  Check,
  CheckCircle2,
  Clock,
  Info,
  MapPin,
  Plus,
  RefreshCw,
  Sparkles,
} from "lucide-react";
import {
  TRANSPORT_LABELS,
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
} from "../../shared/date";
import { buildPack } from "../../shared/materials";
import type { AiStatus, Change, Homework, Settings, Snapshot } from "../../shared/types";
import type { BriefState } from "../lib/ui";
import { subjectColor } from "../lib/ui";
import { Markdown } from "./Markdown";

interface DashboardProps {
  snapshot: Snapshot;
  settings: Settings;
  now: Date;
  ai: AiStatus | null;
  brief: BriefState;
  packChecks: Record<string, Record<string, boolean>>;
  syncing: boolean;
  onTogglePack: (date: string, item: string) => void;
  onToggleHomework: (id: string) => void;
  onSync: () => void;
  onOpenSettings: () => void;
  onGoChat: () => void;
  onGoTimetable: () => void;
  onGoHomework: () => void;
}

function greeting(now: Date): string {
  const hour = Math.floor(parisNow(now).minutes / 60);
  if (hour < 6) return "Bonne nuit";
  if (hour < 12) return "Bonjour";
  if (hour < 18) return "Bon après-midi";
  return "Bonsoir";
}

function syncLabel(snapshot: Snapshot): string {
  if (snapshot.source === "demo") return "Données de démonstration";
  const date = new Date(snapshot.fetchedAt);
  if (Number.isNaN(date.getTime())) return "Synchronisé";
  const time = new Intl.DateTimeFormat("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  }).format(date);
  return `Synchronisé à ${time.replace(":", "h")}`;
}

const CHANGE_ICONS: Record<Change["type"], typeof MapPin> = {
  room: MapPin,
  canceled: AlertTriangle,
  added: Plus,
  moved: ArrowRight,
  removed: AlertTriangle,
  homework: BookOpen,
  other: Info,
};

function ChangeRow({ change }: { change: Change }) {
  const Icon = CHANGE_ICONS[change.type] ?? Info;
  return (
    <li className={`change-row change-${change.type}`}>
      <span className="change-icon"><Icon size={17} /></span>
      <div>
        <strong>{change.summary}</strong>
        <p>{change.detail}</p>
      </div>
    </li>
  );
}

export function SourceBadge({ source }: { source?: "ai" | "local" }) {
  if (!source) return null;
  return (
    <span className={`pill ${source === "ai" ? "pill-green" : "pill-sand"}`}>
      {source === "ai" ? <Sparkles size={12} /> : <Info size={12} />}
      {source === "ai" ? "IA en ligne" : "Mode local"}
    </span>
  );
}

export function Dashboard({
  snapshot,
  settings,
  now,
  brief,
  packChecks,
  syncing,
  onTogglePack,
  onToggleHomework,
  onSync,
  onOpenSettings,
  onGoChat,
  onGoTimetable,
  onGoHomework,
}: DashboardProps) {
  const today = todayISO(now);
  const upcoming = getUpcomingSchoolDay(snapshot, now);
  const lessons = upcoming ? lessonsForDate(snapshot, upcoming) : [];
  const dep = upcoming ? computeDeparture(snapshot, upcoming, settings) : null;
  const changes = upcoming ? changesForUpcomingDay(snapshot, upcoming, today) : [];
  const pack = upcoming ? buildPack(snapshot, upcoming) : { groups: [], uniqueItems: [] };
  const checks = upcoming ? packChecks[upcoming] ?? {} : {};
  const checkedCount = pack.uniqueItems.filter((item) => checks[item]).length;
  const progress = pack.uniqueItems.length > 0 ? Math.round((checkedCount / pack.uniqueItems.length) * 100) : 0;
  const pending = snapshot.homework
    .filter((h) => !h.done)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 4);
  const totalPending = snapshot.homework.filter((h) => !h.done).length;
  const dayLabel = upcoming ? relativeDayLabel(upcoming, today) : "Prochaine journée";

  return (
    <div className="page dashboard-page">
      <header className="page-head">
        <div>
          <span className="eyebrow">{formatDayLong(today)}</span>
          <h1>
            {greeting(now)}, {snapshot.user.name.split(" ")[0]} <span className="wave">👋</span>
          </h1>
          <p>
            {upcoming
              ? `Tout est prêt pour ${dayLabel.toLowerCase()}. Tu n'as plus qu'à suivre le guide.`
              : "Aucun cours à venir pour le moment. Profite de ta pause !"}
          </p>
        </div>
        <div className="page-head-actions">
          {snapshot.source === "demo" ? (
            <span className="pill pill-sand pill-lg"><Sparkles size={14} /> Mode démo</span>
          ) : (
            <button type="button" className="btn btn-secondary btn-sync" onClick={onSync} disabled={syncing}>
              <RefreshCw size={16} className={syncing ? "spin" : ""} />
              {syncing ? "Synchronisation…" : "Actualiser Pronote"}
            </button>
          )}
          <span className="sync-note">{syncLabel(snapshot)}</span>
        </div>
      </header>

      <div className="dash-grid">
        <section className="hero-card" aria-label="Heure de départ">
          <div className="hero-deco hero-deco-1" aria-hidden="true" />
          <div className="hero-deco hero-deco-2" aria-hidden="true" />
          <svg className="hero-route" viewBox="0 0 260 110" fill="none" aria-hidden="true">
            <path d="M6 96C52 96 46 22 104 22s54 62 150 20" stroke="rgba(255,248,234,.28)" strokeWidth="2.5" strokeDasharray="2 9" strokeLinecap="round" />
            <circle cx="6" cy="96" r="5" fill="#FFF8EA" />
            <circle cx="254" cy="42" r="7" fill="#F26B4E" />
          </svg>

          <div className="hero-top">
            <span className="hero-chip"><Clock size={13} /> {dayLabel}</span>
            {upcoming && <span className="hero-date">{formatDayLong(upcoming)}</span>}
          </div>

          {dep && upcoming ? (
            <>
              <p className="hero-kicker">Pars de chez toi à</p>
              <div className="hero-time">{formatMinutesFr(dep.departMinutes)}</div>
              <p className="hero-sub">
                {settings.travelMinutes} min de trajet en {TRANSPORT_LABELS[settings.transport].toLowerCase()}
                {settings.marginMinutes > 0 ? ` + ${settings.marginMinutes} min de marge` : ""} pour ton premier cours à{" "}
                {formatTimeFr(dep.firstLesson.start)}.
              </p>

              <div className="hero-bottom">
                <div className="hero-first">
                  <span className="hero-first-icon"><BookOpen size={19} /></span>
                  <div>
                    <small>Premier cours</small>
                    <strong>{dep.firstLesson.subject}</strong>
                    <span>
                      {formatTimeFr(dep.firstLesson.start)}–{formatTimeFr(dep.firstLesson.end)}
                      {dep.firstLesson.room ? ` · Salle ${dep.firstLesson.room}` : ""}
                      {dep.firstLesson.teacher ? ` · ${dep.firstLesson.teacher}` : ""}
                    </span>
                  </div>
                </div>
                <div className="hero-prep">
                  <small>Commence à te préparer</small>
                  <strong>{formatMinutesFr(dep.prepMinutes)}</strong>
                  <button type="button" className="hero-settings-link" onClick={onOpenSettings}>
                    Ajuster mes temps
                  </button>
                </div>
              </div>
            </>
          ) : (
            <div className="hero-empty">
              <span className="hero-empty-icon"><CheckCircle2 size={28} /></span>
              <h2>Aucun cours à venir</h2>
              <p>Ton emploi du temps Pronote est vide pour les prochains jours. Rien à préparer pour l'instant.</p>
            </div>
          )}
        </section>

        <section className="card changes-card" aria-label="Ce qui change">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-tile icon-tile-coral"><AlertTriangle size={19} /></span>
              <div>
                <h2>Ce qui change</h2>
                <p>{upcoming ? `Pour ${dayLabel.toLowerCase()}` : "Prochaine journée"}</p>
              </div>
            </div>
            {changes.length > 0 && <span className="count-badge count-coral">{changes.length}</span>}
          </div>

          {changes.length > 0 ? (
            <ul className="change-list">
              {changes.map((change) => (
                <ChangeRow change={change} key={change.id} />
              ))}
            </ul>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon empty-icon-green"><Check size={24} /></span>
              <strong>Rien de nouveau</strong>
              <p>
                {snapshot.source === "demo"
                  ? "Ta journée reste comme prévu. Aucun changement à signaler."
                  : "Aucun changement détecté depuis ta dernière synchronisation. Tu es à jour."}
              </p>
            </div>
          )}
        </section>

        <section className="card pack-card" aria-label="Ton sac">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-tile icon-tile-green"><Backpack size={19} /></span>
              <div>
                <h2>Ton sac pour {dayLabel.toLowerCase()}</h2>
                <p>
                  {pack.uniqueItems.length > 0
                    ? `${checkedCount} sur ${pack.uniqueItems.length} prêts · ${lessons.length} cours`
                    : "Aucun cours à préparer"}
                </p>
              </div>
            </div>
            {pack.uniqueItems.length > 0 && (
              <span className="pack-progress-label">{progress}%</span>
            )}
          </div>

          {pack.uniqueItems.length > 0 && (
            <div className="progress" aria-hidden="true">
              <span style={{ width: `${progress}%` }} />
            </div>
          )}

          {pack.groups.length > 0 ? (
            <>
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
              <p className="pack-note">
                <Info size={14} /> Suggestion basée sur tes matières : Pronote n'indique pas la liste des cahiers.
              </p>
            </>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon empty-icon-green"><Backpack size={24} /></span>
              <strong>Sac allégé</strong>
              <p>Aucun cours prévu pour cette journée.</p>
            </div>
          )}
        </section>

        <section className="card brief-card" aria-label="Briefing du copilote">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-tile icon-tile-coral"><Sparkles size={19} /></span>
              <div>
                <h2>Ton briefing</h2>
                <p>Préparé pour toi par le copilote</p>
              </div>
            </div>
            <SourceBadge source={brief.source} />
          </div>

          {brief.status === "loading" && (
            <div className="brief-skeleton" aria-label="Le copilote rédige ton briefing">
              <span style={{ width: "92%" }} />
              <span style={{ width: "78%" }} />
              <span style={{ width: "85%" }} />
              <span style={{ width: "58%" }} />
              <p><Sparkles size={14} className="sparkle-pulse" /> Le copilote prépare ton briefing…</p>
            </div>
          )}

          {brief.status === "error" && (
            <div className="alert alert-error">
              <AlertTriangle size={17} /> <span>{brief.error ?? "Le briefing n'a pas pu être chargé."}</span>
            </div>
          )}

          {brief.status === "ready" && (
            <>
              <div className="brief-content">
                <Markdown text={brief.text} />
              </div>
              {brief.warning && (
                <p className="ai-warning"><Info size={14} /> {brief.warning}</p>
              )}
            </>
          )}

          <button type="button" className="btn btn-dark brief-cta" onClick={onGoChat}>
            Discuter avec le copilote <ArrowRight size={17} />
          </button>
        </section>

        <section className="card todo-card" aria-label="Devoirs à faire">
          <div className="card-head">
            <div className="card-title">
              <span className="icon-tile icon-tile-blue"><BookOpen size={19} /></span>
              <div>
                <h2>À ne pas oublier</h2>
                <p>
                  {totalPending > 0
                    ? `${totalPending} devoir${totalPending > 1 ? "s" : ""} en attente`
                    : "Aucun devoir en attente"}
                </p>
              </div>
            </div>
            <div className="card-head-actions">
              <button type="button" className="link-btn" onClick={onGoTimetable}>Emploi du temps</button>
              <button type="button" className="link-btn" onClick={onGoHomework}>Tout voir <ArrowRight size={14} /></button>
            </div>
          </div>

          {pending.length > 0 ? (
            <ul className="todo-list">
              {pending.map((hw: Homework) => {
                const urgency = hw.date < today ? "late" : hw.date === today ? "today" : "";
                return (
                  <li className={`todo-row ${urgency ? `todo-${urgency}` : ""}`} key={hw.id}>
                    <button
                      type="button"
                      className="check-btn"
                      onClick={() => onToggleHomework(hw.id)}
                      aria-label={`Marquer « ${hw.description} » comme fait`}
                    >
                      <span className="check-box" />
                    </button>
                    <span className="subject-pill" style={{ color: subjectColor(hw.subject), background: `${subjectColor(hw.subject)}18` }}>
                      {hw.subject}
                    </span>
                    <span className="todo-desc">{hw.description}</span>
                    <span className="todo-due">{hw.date < today ? "En retard" : dueLabel(hw.date, today)}</span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="empty-state empty-compact">
              <span className="empty-icon empty-icon-green"><CheckCircle2 size={24} /></span>
              <strong>Tout est fait</strong>
              <p>Tu es à jour dans tes devoirs. Profite de ton temps libre.</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
