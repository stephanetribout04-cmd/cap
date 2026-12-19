import {
  Backpack,
  CalendarDays,
  Download,
  Home,
  LogOut,
  Settings,
  Sparkles,
} from "lucide-react";
import type { AiStatus, Snapshot } from "../../shared/types";
import { Logo } from "./Logo";

export type View = "today" | "timetable" | "homework" | "chat";

const NAV_ITEMS: Array<{ id: View; label: string; shortLabel: string; icon: typeof Home }> = [
  { id: "today", label: "Aujourd'hui", shortLabel: "Aujourd'hui", icon: Home },
  { id: "timetable", label: "Emploi du temps", shortLabel: "Emploi du temps", icon: CalendarDays },
  { id: "homework", label: "Devoirs & sac", shortLabel: "Devoirs", icon: Backpack },
  { id: "chat", label: "Copilote IA", shortLabel: "Copilote", icon: Sparkles },
];

function initials(name: string): string {
  const parts = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2);
  if (parts.length === 0) return "C";
  return parts.map((p) => p[0]?.toUpperCase() ?? "").join("");
}

interface SidebarProps {
  snapshot: Snapshot;
  view: View;
  ai: AiStatus | null;
  isStandalone: boolean;
  onNavigate: (view: View) => void;
  onInstall: () => void;
  onSettings: () => void;
  onLogout: () => void;
}

export function Sidebar({
  snapshot,
  view,
  ai,
  isStandalone,
  onNavigate,
  onInstall,
  onSettings,
  onLogout,
}: SidebarProps) {
  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <Logo light />
      </div>

      <nav className="sidebar-nav" aria-label="Navigation principale">
        <span className="sidebar-label">Mon espace</span>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              className={`side-nav-item ${view === item.id ? "active" : ""}`}
              onClick={() => onNavigate(item.id)}
              aria-current={view === item.id ? "page" : undefined}
            >
              <Icon size={19} />
              <span>{item.label}</span>
              {item.id === "chat" && <span className="nav-spark"><Sparkles size={12} /></span>}
            </button>
          );
        })}
      </nav>

      <div className="sidebar-spacer" />

      <div className="sidebar-ai">
        <span className={`status-dot ${ai?.configured ? "ok" : "local"}`} />
        <div>
          <strong>{ai?.configured ? "IA en ligne" : "Mode local"}</strong>
          <span>{ai?.configured ? ai.provider : "Règles intégrées"}</span>
        </div>
      </div>

      {!isStandalone && (
        <button type="button" className="side-install" onClick={onInstall}>
          <span className="side-install-icon"><Download size={18} /></span>
          <span>
            <strong>Installer l'application</strong>
            <small>Ordinateur & téléphone</small>
          </span>
        </button>
      )}

      <button type="button" className="side-link" onClick={onSettings}>
        <Settings size={18} /> Réglages
      </button>

      <div className="sidebar-profile">
        <span className="avatar">{initials(snapshot.user.name)}</span>
        <div className="profile-text">
          <strong>{snapshot.user.name}</strong>
          <span>{[snapshot.user.className, snapshot.user.establishment].filter(Boolean).join(" · ")}</span>
        </div>
        <button type="button" className="icon-btn-dark" onClick={onLogout} aria-label="Se déconnecter" title="Se déconnecter">
          <LogOut size={17} />
        </button>
      </div>
    </aside>
  );
}

interface MobileChromeProps {
  snapshot: Snapshot;
  view: View;
  isStandalone: boolean;
  onNavigate: (view: View) => void;
  onInstall: () => void;
  onSettings: () => void;
}

export function MobileHeader({ isStandalone, onInstall, onSettings }: Omit<MobileChromeProps, "snapshot" | "view" | "onNavigate">) {
  return (
    <header className="mobile-header">
      <Logo compact />
      <div className="mobile-header-actions">
        {!isStandalone && (
          <button type="button" className="icon-btn" onClick={onInstall} aria-label="Installer l'application">
            <Download size={19} />
          </button>
        )}
        <button type="button" className="icon-btn" onClick={onSettings} aria-label="Ouvrir les réglages">
          <Settings size={19} />
        </button>
      </div>
    </header>
  );
}

export function BottomNav({ view, onNavigate }: { view: View; onNavigate: (view: View) => void }) {
  return (
    <nav className="bottom-nav" aria-label="Navigation">
      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <button
            key={item.id}
            type="button"
            className={view === item.id ? "active" : ""}
            onClick={() => onNavigate(item.id)}
            aria-current={view === item.id ? "page" : undefined}
          >
            <span className="bottom-icon"><Icon size={20} /></span>
            <span>{item.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}
