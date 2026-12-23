import type { MovementItem } from "../types/finance";
import { formatCurrency } from "../utils/format";

interface Props {
  movement: MovementItem;
  currency: string;
  showCoupleMode?: boolean;
  showPhysicalCash?: boolean;
  onSelect: (movement: MovementItem) => void;
}

export function MovementRow({
  movement,
  currency,
  showCoupleMode = false,
  showPhysicalCash = false,
  onSelect,
}: Props) {
  const sign = movement.tipo === "gasto" ? "-" : "↗";

  return (
    <li className="movement-row">
      <button
        type="button"
        className="movement-row-btn"
        onClick={() => onSelect(movement)}
        aria-label={`Editar movimiento ${movement.concepto}`}
      >
        <div className="movement-main">
          <span className="movement-concept">{movement.concepto}</span>
          <span className="movement-meta">
            {movement.fecha} · {movement.categoria} · {movement.medio_pago}
            {showCoupleMode ? ` (${movement.pagado_por})` : ""}
            {showPhysicalCash && movement.adelantado_bolsillo
              ? " · Adelantado"
              : ""}
          </span>
          {movement.notas && (
            <span className="movement-notes">{movement.notas}</span>
          )}
        </div>
        <div className="movement-right">
          <span className={`movement-amount type-${movement.tipo}`}>
            {sign}
            {formatCurrency(movement.importe, currency)}
          </span>
          <span className="row-chevron" aria-hidden="true">
            ›
          </span>
        </div>
      </button>
    </li>
  );
}
