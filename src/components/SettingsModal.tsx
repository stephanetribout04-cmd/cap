import { useEffect, useState, type FormEvent } from "react";
import { Clock, Info, Loader2, Sparkles, X } from "lucide-react";
import { TRANSPORT_LABELS, formatMinutesFr, timeToMinutes } from "../../shared/date";
import type { AiStatus, Settings } from "../../shared/types";

interface SettingsModalProps {
  settings: Settings;
  ai: AiStatus | null;
  onClose: () => void;
  onSave: (settings: Settings) => void;
}

export function SettingsModal({ settings, ai, onClose, onSave }: SettingsModalProps) {
  const [draft, setDraft] = useState<Settings>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const travel = Math.max(0, Number(draft.travelMinutes) || 0);
  const margin = Math.max(0, Number(draft.marginMinutes) || 0);
  const prep = Math.max(0, Number(draft.prepMinutes) || 0);
  const startMinutes = timeToMinutes("08:00");
  const departMinutes = startMinutes - travel - margin;
  const prepMinutes = Math.max(0, departMinutes - prep);

  function update<K extends keyof Settings>(key: K, value: Settings[K]) {
    setDraft((prev) => ({ ...prev, [key]: value }));
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    onSave({
      travelMinutes: Math.min(180, Math.max(0, Math.round(travel))),
      marginMinutes: Math.min(60, Math.max(0, Math.round(margin))),
      prepMinutes: Math.min(180, Math.max(0, Math.round(prep))),
      transport: draft.transport,
    });
  }

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">Réglages</span>
            <h2 id="settings-title">Ton rythme du matin</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <X size={19} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="transport">Comment vas-tu à l'école ?</label>
            <select
              id="transport"
              value={draft.transport}
              onChange={(e) => update("transport", e.target.value as Settings["transport"])}
            >
              {(Object.keys(TRANSPORT_LABELS) as Settings["transport"][]).map((key) => (
                <option key={key} value={key}>{TRANSPORT_LABELS[key]}</option>
              ))}
            </select>
          </div>

          <div className="settings-grid">
            <div className="field">
              <label htmlFor="travel">Temps de trajet</label>
              <div className="input-suffix">
                <input
                  id="travel"
                  type="number"
                  min={0}
                  max={180}
                  value={draft.travelMinutes}
                  onChange={(e) => update("travelMinutes", Number(e.target.value))}
                />
                <span>min</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="margin">Marge de sécurité</label>
              <div className="input-suffix">
                <input
                  id="margin"
                  type="number"
                  min={0}
                  max={60}
                  value={draft.marginMinutes}
                  onChange={(e) => update("marginMinutes", Number(e.target.value))}
                />
                <span>min</span>
              </div>
            </div>
            <div className="field">
              <label htmlFor="prep">Temps de préparation</label>
              <div className="input-suffix">
                <input
                  id="prep"
                  type="number"
                  min={0}
                  max={180}
                  value={draft.prepMinutes}
                  onChange={(e) => update("prepMinutes", Number(e.target.value))}
                />
                <span>min</span>
              </div>
            </div>
          </div>

          <div className="settings-preview">
            <span className="settings-preview-icon"><Clock size={18} /></span>
            <p>
              Pour un cours à <strong>08h00</strong>, tu pars à <strong>{formatMinutesFr(departMinutes)}</strong>{" "}
              et tu commences à te préparer à <strong>{formatMinutesFr(prepMinutes)}</strong>.
            </p>
          </div>

          <div className="settings-ai">
            <span className={`status-dot ${ai?.configured ? "ok" : "local"}`} />
            <div>
              <strong>
                {ai?.configured ? `IA en ligne active · ${ai.provider}` : "IA en ligne non configurée"}
              </strong>
              <span>
                {ai?.configured
                  ? `Modèle : ${ai.model}`
                  : "Le copilote utilise les règles locales. Ajoute BASETEN_API_KEY dans les secrets du projet pour activer l'IA en ligne."}
              </span>
            </div>
            <Sparkles size={17} />
          </div>

          <p className="settings-note">
            <Info size={14} /> Les heures sont calculées à partir du premier cours non annulé. Les
            cahiers sont des suggestions basées sur les matières.
          </p>

          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>Annuler</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={17} className="spin" /> : null} Enregistrer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
