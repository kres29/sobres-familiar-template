import { useState } from "react";
import { ONBOARDING_PRESETS } from "../domain/presets";
import type { PresetId } from "../types/finance";

interface Props {
  isDemo?: boolean;
  creating: boolean;
  error: string | null;
  onSelectPreset: (presetId: PresetId) => Promise<void>;
  onCancel?: () => void;
}

export function OnboardingView({
  isDemo = false,
  creating,
  error,
  onSelectPreset,
  onCancel,
}: Props) {
  const [selected, setSelected] = useState<PresetId>("personal");

  return (
    <main className="app-shell login-shell">
      <div className="card onboarding-card">
        <div className="brand-pill">
          {isDemo ? "Modo Demo · Plantilla inicial" : "Primer acceso · 1 paso"}
        </div>
        <h1>Elige cómo empezar</h1>
        <p className="muted">
          {isDemo
            ? "Prueba cualquiera de las 3 plantillas con datos de ejemplo en memoria."
            : "Crearemos la hoja «Gestor Sobres Personal» en tu Google Drive con estas categorías. Luego podrás cambiarlo cuando quieras."}
        </p>

        <div className="preset-list" role="radiogroup" aria-label="Plantilla inicial">
          {ONBOARDING_PRESETS.map((preset) => {
            const active = selected === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`preset-card ${active ? "active" : ""}`}
                onClick={() => setSelected(preset.id)}
                disabled={creating}
              >
                <div className="preset-card-top">
                  <strong>{preset.title}</strong>
                  <span className="preset-badge">{preset.badge}</span>
                </div>
                <p className="preset-desc">{preset.description}</p>
                <ul className="preset-highlights">
                  {preset.highlights.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              </button>
            );
          })}
        </div>

        {error && <p className="error-text center">{error}</p>}

        <div className="onboarding-actions">
          <button
            type="button"
            className="btn-primary"
            disabled={creating}
            onClick={() => void onSelectPreset(selected)}
          >
            {creating
              ? isDemo
                ? "Preparando demo..."
                : "Creando tu hoja en Google Drive..."
              : isDemo
                ? "Entrar en modo demo"
                : "Crear mi hoja y empezar"}
          </button>
          {onCancel && (
            <button
              type="button"
              className="btn-secondary"
              disabled={creating}
              onClick={onCancel}
            >
              Volver
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
