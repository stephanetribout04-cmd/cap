import { useState, type FormEvent, type ReactNode } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Backpack,
  Clock,
  Download,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  Loader2,
  LockKeyhole,
  School,
  Sparkles,
  User,
} from "lucide-react";
import { ENT_PROVIDERS } from "../../shared/ent";
import type { AccountType, AiStatus } from "../../shared/types";
import { ApiError, type LoginPayload } from "../lib/api";
import { Logo, LogoMark } from "./Logo";

interface LoginProps {
  ai: AiStatus | null;
  notice?: string | null;
  onDemo: () => void;
  onLogin: (payload: LoginPayload) => Promise<void>;
  installSlot?: ReactNode;
}

export function Login({ ai, notice, onDemo, onLogin, installSlot }: LoginProps) {
  const [url, setUrl] = useState("");
  const [ent, setEnt] = useState("none");
  const [accountType, setAccountType] = useState<AccountType>("student");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (loading) return;
    if (!url.trim() || !username.trim() || !password) {
      setError("Renseigne l'adresse Pronote, ton identifiant et ton mot de passe.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await onLogin({ url: url.trim(), username: username.trim(), password, ent, accountType });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "La connexion a échoué. Réessaie dans un instant.");
      setLoading(false);
    }
  }

  return (
    <div className="login-page">
      <section className="login-hero">
        <div className="login-hero-top">
          <Logo light />
          <span className="login-hero-badge">
            <LockKeyhole size={13} /> Connexion Pronote sécurisée
          </span>
        </div>

        <div className="login-hero-copy">
          <span className="eyebrow-light">Ton copilote Pronote</span>
          <h1>
            La tête à l'école,
            <br />
            <em>pas à l'organisation.</em>
          </h1>
          <p>
            Cap lit ton emploi du temps, prépare ton sac et te dit exactement quand partir et quoi
            changer avant que tu partes.
          </p>
          <ul className="login-features">
            <li>
              <span className="feature-icon"><Clock size={18} /></span>
              <div>
                <strong>L'heure de partir, calculée</strong>
                <span>Trajet, marge et préparation : tu sais quand décoller.</span>
              </div>
            </li>
            <li>
              <span className="feature-icon"><Backpack size={18} /></span>
              <div>
                <strong>Le bon cahier, sans y penser</strong>
                <span>Ton sac est prêt pour chaque journée, matière par matière.</span>
              </div>
            </li>
            <li>
              <span className="feature-icon"><Sparkles size={18} /></span>
              <div>
                <strong>Les changements repérés pour toi</strong>
                <span>Cours annulé, salle changée, nouveau devoir : l'IA te prévient.</span>
              </div>
            </li>
          </ul>
        </div>

        <div className="login-preview" aria-hidden="true">
          <div className="preview-route">
            <span className="preview-dot" />
            <span className="preview-line" />
            <span className="preview-dot preview-dot-end" />
          </div>
          <div className="preview-head">
            <span className="preview-chip">Prochain jour de cours</span>
            <span className="preview-day">Lundi 21 décembre</span>
          </div>
          <div className="preview-time">
            07h35 <small>départ de chez toi</small>
          </div>
          <div className="preview-tags">
            <span><Backpack size={13} /> Sac prêt</span>
            <span className="preview-tag-warn"><Info size={13} /> Anglais en salle 208</span>
          </div>
        </div>

        <div className="login-orb login-orb-1" aria-hidden="true" />
        <div className="login-orb login-orb-2" aria-hidden="true" />
      </section>

      <section className="login-panel">
        <div className="login-mobile-top">
          <Logo compact />
          {installSlot}
        </div>

        <div className="login-card">
          <div className="login-card-head">
            <span className="pill pill-green">Espace personnel</span>
            <h2>Connecte ton Pronote</h2>
            <p>Ton emploi du temps et tes devoirs, traduits en conseils concrets.</p>
          </div>

          {notice && (
            <div className="alert alert-info" role="status">
              <Info size={17} /> <span>{notice}</span>
            </div>
          )}
          {error && (
            <div className="alert alert-error" role="alert">
              <AlertTriangle size={17} /> <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="login-form" noValidate>
            <div className="field">
              <label htmlFor="pronote-url">Adresse Pronote de ton établissement</label>
              <div className="input-wrap">
                <School size={17} className="input-icon" />
                <input
                  id="pronote-url"
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  placeholder="https://0123456A.index-education.net/pronote/"
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  disabled={loading}
                  required
                />
              </div>
            </div>

            <div className="field">
              <span className="label">Tu te connectes comme</span>
              <div className="segmented" role="group" aria-label="Type de compte">
                <button
                  type="button"
                  className={accountType === "student" ? "active" : ""}
                  onClick={() => setAccountType("student")}
                  aria-pressed={accountType === "student"}
                >
                  <GraduationCap size={16} /> Élève
                </button>
                <button
                  type="button"
                  className={accountType === "parent" ? "active" : ""}
                  onClick={() => setAccountType("parent")}
                  aria-pressed={accountType === "parent"}
                >
                  <User size={16} /> Parent
                </button>
              </div>
            </div>

            <div className="field">
              <label htmlFor="pronote-ent">Espace numérique (ENT)</label>
              <select
                id="pronote-ent"
                value={ent}
                onChange={(e) => setEnt(e.target.value)}
                disabled={loading}
              >
                {ENT_PROVIDERS.map((provider) => (
                  <option key={provider.value} value={provider.value}>
                    {provider.label}
                  </option>
                ))}
              </select>
              {ent === "entHdf" && (
                <p className="field-hint">
                  Académie de Lille : saisis l'adresse Pronote de ton collège (par ex.
                  https://0595277R.index-education.net/pronote/) puis ton identifiant EduConnect (format
                  prenom.nomXX, pas ton identifiant Pronote ni ton adresse e-mail) et ton mot de passe
                  EduConnect. Choisis le profil « Élève » ou « Responsable légal » selon ton compte.
                </p>
              )}
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="pronote-user">Identifiant</label>
                <div className="input-wrap">
                  <User size={17} className="input-icon" />
                  <input
                    id="pronote-user"
                    type="text"
                    autoComplete="username"
                    placeholder={ent === "entHdf" ? "prenom.nomXX" : "Ton identifiant"}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    disabled={loading}
                    required
                  />
                </div>
              </div>
              <div className="field">
                <label htmlFor="pronote-password">Mot de passe</label>
                <div className="input-wrap">
                  <LockKeyhole size={17} className="input-icon" />
                  <input
                    id="pronote-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="current-password"
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    disabled={loading}
                    required
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>
            </div>

            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              {loading ? (
                <>
                  <Loader2 size={18} className="spin" /> Connexion à Pronote…
                </>
              ) : (
                <>
                  Se connecter à Pronote <ArrowRight size={18} />
                </>
              )}
            </button>
          </form>

          <div className="or-divider"><span>ou</span></div>

          <button type="button" className="btn btn-secondary btn-block btn-demo" onClick={onDemo} disabled={loading}>
            <Sparkles size={18} /> Essayer avec la démo
          </button>
          <p className="demo-hint">Sans compte, avec un emploi du temps d'exemple.</p>

          <div className="login-ai-note">
            <span className={`status-dot ${ai?.configured ? "ok" : "local"}`} />
            {ai === null ? (
              "Vérification de l'IA…"
            ) : ai.configured ? (
              <>IA en ligne prête <span>· {ai.provider}</span></>
            ) : (
              <>Mode local actif <span>· IA en ligne non configurée</span></>
            )}
          </div>
        </div>

        <p className="login-legal">
          <LogoMark size={18} /> Cap est indépendant et non affilié à Index Éducation. Tes identifiants
          servent uniquement à ouvrir ta session Pronote et ne sont jamais enregistrés dans le
          stockage de ton navigateur.
        </p>
      </section>
    </div>
  );
}
