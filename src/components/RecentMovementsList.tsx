import type { MovementItem } from "../types/finance";
import { MovementRow } from "./MovementRow";

interface Props {
  movements: MovementItem[];
  currency: string;
  hasError?: boolean;
  showCoupleMode?: boolean;
  showPhysicalCash?: boolean;
  onSelectMovement: (movement: MovementItem) => void;
  onOpenHistory: () => void;
}

export function RecentMovementsList({
  movements,
  currency,
  hasError = false,
  showCoupleMode = false,
  showPhysicalCash = false,
  onSelectMovement,
  onOpenHistory,
}: Props) {
  if (movements.length === 0) {
    return (
      <section className="card">
        <h2 className="section-title">Últimos movimientos</h2>
        <p className="muted">
          {hasError
            ? "No se pudieron cargar los movimientos. Pulsa Actualizar para reintentar."
            : "Todavía no hay movimientos registrados."}
        </p>
      </section>
    );
  }

  return (
    <section className="card">
      <div className="panel-header-row">
        <h2 className="section-title no-margin">Últimos movimientos</h2>
        <button type="button" className="btn-link" onClick={onOpenHistory}>
          Ver historial
        </button>
      </div>
      <ul className="movement-list">
        {movements.map((m) => (
          <MovementRow
            key={m.id}
            movement={m}
            currency={currency}
            showCoupleMode={showCoupleMode}
            showPhysicalCash={showPhysicalCash}
            onSelect={onSelectMovement}
          />
        ))}
      </ul>
    </section>
  );
}
