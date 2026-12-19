import { useEffect } from "react";
import { Download, Laptop, Smartphone, X } from "lucide-react";

interface InstallHelpModalProps {
  onClose: () => void;
}

export function InstallHelpModal({ onClose }: InstallHelpModalProps) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <div
        className="modal modal-install"
        role="dialog"
        aria-modal="true"
        aria-labelledby="install-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">Installation</span>
            <h2 id="install-title">Cap sur ton écran d'accueil</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fermer">
            <X size={19} />
          </button>
        </div>

        <p className="install-lead">
          Cap est un site web installable : la même application fonctionne sur ordinateur et sur
          téléphone, sans passer par un magasin d'applications.
        </p>

        <div className="install-option">
          <span className="install-icon"><Laptop size={20} /></span>
          <div>
            <strong>Sur ordinateur (Chrome ou Edge)</strong>
            <p>Clique sur l'icône d'installation dans la barre d'adresse, ou ouvre le menu du navigateur puis « Installer Cap ».</p>
          </div>
        </div>
        <div className="install-option">
          <span className="install-icon"><Smartphone size={20} /></span>
          <div>
            <strong>Sur Android</strong>
            <p>Ouvre le menu du navigateur puis « Installer l'application » ou « Ajouter à l'écran d'accueil ».</p>
          </div>
        </div>
        <div className="install-option">
          <span className="install-icon"><Download size={20} /></span>
          <div>
            <strong>Sur iPhone</strong>
            <p>Dans Safari, touche le bouton Partager puis « Sur l'écran d'accueil ».</p>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-primary" onClick={onClose}>Compris</button>
        </div>
      </div>
    </div>
  );
}
