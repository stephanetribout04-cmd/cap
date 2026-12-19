import { useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Download } from "lucide-react";
import { generateDemoSnapshot } from "../shared/demo";
import type { AiStatus, ChatMessage, Settings, Snapshot } from "../shared/types";
import { ApiError, askAi, getStatus, loginPronote, syncPronote, type LoginPayload } from "./lib/api";
import { computeChanges, mergeLocalHomeworkDone } from "./lib/changes";
import { isStandaloneMode, type BeforeInstallPromptEvent } from "./lib/pwa";
import {
  loadPackChecks,
  loadSettings,
  loadSnapshot,
  savePackChecks,
  saveSettings,
  saveSnapshot,
  type PackChecks,
} from "./lib/storage";
import type { BriefState } from "./lib/ui";
import { Chat } from "./components/Chat";
import { Dashboard } from "./components/Dashboard";
import { HomeworkView } from "./components/HomeworkView";
import { InstallHelpModal } from "./components/InstallHelpModal";
import { Login } from "./components/Login";
import { SettingsModal } from "./components/SettingsModal";
import { BottomNav, MobileHeader, Sidebar, type View } from "./components/Shell";
import { Timetable } from "./components/Timetable";

const IDLE_BRIEF: BriefState = { status: "idle", text: "" };

export function App() {
  const [ai, setAi] = useState<AiStatus | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(() => loadSnapshot());
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [view, setView] = useState<View>("today");
  const [brief, setBrief] = useState<BriefState>(IDLE_BRIEF);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [chatLoading, setChatLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [packChecks, setPackChecks] = useState<PackChecks>(() => loadPackChecks());
  const [now, setNow] = useState(() => new Date());
  const [toast, setToast] = useState<string | null>(null);
  const [loginNotice, setLoginNotice] = useState<string | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [isStandalone, setIsStandalone] = useState(() => isStandaloneMode());
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);

  const toastTimer = useRef<number | null>(null);
  const briefRequest = useRef(0);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // Identifiants Pronote gardés uniquement en mémoire (jamais dans le stockage du navigateur).
  const pronoteCreds = useRef<LoginPayload | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const refreshBrief = useCallback(async (snap: Snapshot, prefs: Settings) => {
    const requestId = ++briefRequest.current;
    setBrief({ status: "loading", text: "" });
    try {
      const result = await askAi({ mode: "brief", snapshot: snap, settings: prefs });
      if (requestId !== briefRequest.current) return;
      setBrief({
        status: "ready",
        text: result.text,
        source: result.source,
        warning: result.warning,
      });
      setMessages((prev) =>
        prev.length === 0
          ? [{ role: "assistant", content: result.text, source: result.source, warning: result.warning }]
          : prev,
      );
    } catch (error) {
      if (requestId !== briefRequest.current) return;
      setBrief({
        status: "error",
        text: "",
        error: error instanceof ApiError ? error.message : "Le briefing n'a pas pu être préparé.",
      });
    }
  }, []);

  // Statut de l'IA + détection de l'installation (PWA) + horloge.
  useEffect(() => {
    let cancelled = false;
    getStatus()
      .then((result) => {
        if (!cancelled) setAi(result.ai);
      })
      .catch(() => {
        if (!cancelled) {
          setAi({
            configured: false,
            provider: "Baseten",
            model: "zai-org/GLM-5.3",
            reason: "Le serveur n'a pas répondu.",
          });
        }
      });

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
      showToast("Cap est installé. Ouvre-le depuis ton bureau ou ton écran d'accueil.");
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    const timer = window.setInterval(() => setNow(new Date()), 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, [showToast]);

  // Briefing initial si une session précédente est restaurée.
  useEffect(() => {
    const saved = loadSnapshot();
    if (saved) void refreshBrief(saved, settingsRef.current);
    return () => {
      briefRequest.current += 1;
    };
  }, [refreshBrief]);

  function resetToLogin(notice: string | null) {
    pronoteCreds.current = null;
    briefRequest.current += 1;
    saveSnapshot(null);
    setSnapshot(null);
    setMessages([]);
    setBrief(IDLE_BRIEF);
    setView("today");
    setLoginNotice(notice);
    setShowSettings(false);
  }

  async function handleLogin(payload: LoginPayload) {
    setLoginNotice(null);
    const result = await loginPronote(payload);
    pronoteCreds.current = payload;
    const next = result.snapshot;
    setSnapshot(next);
    saveSnapshot(next);
    setView("today");
    setMessages([]);
    void refreshBrief(next, settings);
    showToast(`Connexion réussie. Bienvenue ${next.user.name.split(" ")[0]} !`);
  }

  function handleDemo() {
    const demo = generateDemoSnapshot(new Date());
    pronoteCreds.current = null;
    setNow(new Date());
    setSnapshot(demo);
    saveSnapshot(demo);
    setView("today");
    setMessages([]);
    setLoginNotice(null);
    void refreshBrief(demo, settings);
    showToast("Mode démo activé. Explore librement !");
  }

  async function handleSync() {
    if (!snapshot || snapshot.source !== "pronote" || syncing) return;
    const creds = pronoteCreds.current;
    if (!creds) {
      resetToLogin("Reconnecte-toi pour actualiser ton emploi du temps Pronote.");
      showToast("Reconnexion nécessaire pour actualiser Pronote.");
      return;
    }
    setSyncing(true);
    try {
      const { snapshot: raw } = await syncPronote(creds);
      const withDone = mergeLocalHomeworkDone(snapshot, raw);
      const changes = computeChanges(snapshot, withDone, new Date());
      const next: Snapshot = { ...withDone, changes };
      setSnapshot(next);
      saveSnapshot(next);
      setMessages([]);
      void refreshBrief(next, settings);
      showToast(
        changes.length > 0
          ? `${changes.length} changement${changes.length > 1 ? "s" : ""} détecté${changes.length > 1 ? "s" : ""} pour les prochains jours.`
          : "Emploi du temps à jour. Rien de nouveau.",
      );
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        resetToLogin(error.message);
        showToast("Connexion Pronote expirée. Reconnecte-toi.");
      } else {
        showToast(error instanceof ApiError ? error.message : "La synchronisation a échoué. Réessaie.");
      }
    } finally {
      setSyncing(false);
    }
  }

  function handleLogout() {
    resetToLogin(null);
  }

  function handleToggleHomework(id: string) {
    setSnapshot((prev) => {
      if (!prev) return prev;
      const next: Snapshot = {
        ...prev,
        homework: prev.homework.map((h) => (h.id === id ? { ...h, done: !h.done } : h)),
      };
      saveSnapshot(next);
      return next;
    });
  }

  function handleTogglePack(date: string, item: string) {
    setPackChecks((prev) => {
      const day = prev[date] ?? {};
      const next: PackChecks = { ...prev, [date]: { ...day, [item]: !day[item] } };
      savePackChecks(next);
      return next;
    });
  }

  function handleSaveSettings(next: Settings) {
    setSettings(next);
    saveSettings(next);
    setShowSettings(false);
    setMessages((prev) => (prev.length <= 1 ? [] : prev));
    if (snapshot) void refreshBrief(snapshot, next);
    showToast("Réglages enregistrés. Tes heures sont à jour.");
  }

  async function handleSend(question: string) {
    if (!snapshot || chatLoading) return;
    const history = messages;
    setMessages((prev) => [...prev, { role: "user", content: question }]);
    setChatLoading(true);
    try {
      const result = await askAi({ mode: "chat", question, history, snapshot, settings });
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: result.text, source: result.source, warning: result.warning },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: "Je n'arrive pas à joindre le serveur pour l'instant. Vérifie ta connexion et réessaie dans un instant.",
          source: "local",
          warning: error instanceof ApiError ? error.message : undefined,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  }

  async function handleInstall() {
    if (installPrompt) {
      try {
        await installPrompt.prompt();
        const choice = await installPrompt.userChoice;
        setInstallPrompt(null);
        if (choice.outcome === "accepted") {
          showToast("Installation lancée. Retrouve Cap sur ton bureau ou ton écran d'accueil.");
        }
      } catch {
        setInstallPrompt(null);
        setShowInstallHelp(true);
      }
      return;
    }
    setShowInstallHelp(true);
  }

  if (!snapshot) {
    return (
      <>
        <Login
          ai={ai}
          notice={loginNotice}
          onDemo={handleDemo}
          onLogin={handleLogin}
          installSlot={
            !isStandalone ? (
              <button type="button" className="icon-btn" onClick={handleInstall} aria-label="Installer l'application">
                <Download size={18} />
              </button>
            ) : undefined
          }
        />
        {showInstallHelp && <InstallHelpModal onClose={() => setShowInstallHelp(false)} />}
        {toast && (
          <div className="toast" role="status">
            <CheckCircle2 size={17} /> {toast}
          </div>
        )}
      </>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        snapshot={snapshot}
        view={view}
        ai={ai}
        isStandalone={isStandalone}
        onNavigate={setView}
        onInstall={handleInstall}
        onSettings={() => setShowSettings(true)}
        onLogout={handleLogout}
      />
      <MobileHeader
        isStandalone={isStandalone}
        onInstall={handleInstall}
        onSettings={() => setShowSettings(true)}
      />

      <main className={`app-main ${view === "chat" ? "app-main-chat" : ""}`}>
        {view === "today" && (
          <Dashboard
            snapshot={snapshot}
            settings={settings}
            now={now}
            ai={ai}
            brief={brief}
            packChecks={packChecks}
            syncing={syncing}
            onTogglePack={handleTogglePack}
            onToggleHomework={handleToggleHomework}
            onSync={handleSync}
            onOpenSettings={() => setShowSettings(true)}
            onGoChat={() => setView("chat")}
            onGoTimetable={() => setView("timetable")}
            onGoHomework={() => setView("homework")}
          />
        )}
        {view === "timetable" && <Timetable snapshot={snapshot} now={now} />}
        {view === "homework" && (
          <HomeworkView
            snapshot={snapshot}
            settings={settings}
            now={now}
            packChecks={packChecks}
            onTogglePack={handleTogglePack}
            onToggleHomework={handleToggleHomework}
          />
        )}
        {view === "chat" && (
          <Chat
            snapshot={snapshot}
            settings={settings}
            ai={ai}
            messages={messages}
            loading={chatLoading}
            onSend={handleSend}
          />
        )}
      </main>

      <BottomNav view={view} onNavigate={setView} />

      {showSettings && (
        <SettingsModal
          settings={settings}
          ai={ai}
          onClose={() => setShowSettings(false)}
          onSave={handleSaveSettings}
        />
      )}
      {showInstallHelp && <InstallHelpModal onClose={() => setShowInstallHelp(false)} />}
      {toast && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} /> {toast}
        </div>
      )}
    </div>
  );
}
