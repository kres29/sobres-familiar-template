import type { EnvelopeStatus, MovementItem } from "../types/finance";
import { formatCurrency } from "../utils/format";

interface Props {
  movement: MovementItem;
  envelope: EnvelopeStatus | null;
  currency: string;
  showCoupleMode?: boolean;
  onDismiss: () => void;
}

export function EnvelopeFeedbackCard({
  movement,
  envelope,
  currency,
  showCoupleMode = false,
  onDismiss,
}: Props) {
  const budget = envelope ? Number(envelope.monthly_budget) : 0;
  const remaining = envelope ? Number(envelope.remaining_in_cycle) : 0;
  const spent = envelope ? Number(envelope.spent_in_cycle) : 0;
  const progressPct =
    budget > 0 ? Math.max(0, Math.min(100, (spent / budget) * 100)) : 0;

  return (
    <section className="feedback-card" aria-live="polite">
      <div className="feedback-header">
        <span className="badge-ok">Guardado · Ciclo {movement.ciclo}</span>
        <button
          type="button"
          className="btn-link"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
        >
          Cerrar
        </button>
      </div>

      <p className="feedback-summary">
        <strong>{movement.concepto}</strong> — {formatCurrency(movement.importe, currency)}{" "}
        <span className="muted">
          ({movement.categoria} · {movement.medio_pago}
          {showCoupleMode ? ` · ${movement.pagado_por}` : ""})
        </span>
      </p>

      {envelope && budget > 0 && (
        <div className="envelope-box">
          <div className="envelope-row">
            <span>Sobre {envelope.category}</span>
            <strong className={remaining < 0 ? "text-danger" : ""}>
              Quedan {formatCurrency(remaining, currency)} de {formatCurrency(budget, currency)}
            </strong>
          </div>
          <div className="progress-track">
            <div
              className={`progress-fill ${remaining < 0 ? "danger" : ""}`}
              style={{ transform: `scaleX(${progressPct / 100})` }}
            />
          </div>
        </div>
      )}

      {envelope?.physical_action_required && envelope.physical_action_message && (
        <div className="physical-alert" role="alert">
          <strong>Acción en sobre físico:</strong>{" "}
          {envelope.physical_action_message}
        </div>
      )}
    </section>
  );
}
