import { useState } from "react";
import type {
  CycleEnvelopesSummary,
  PendingEnvelopeAdjustment,
  SavingsJarsSummary,
} from "../types/finance";
import {
  formatCurrency,
  formatCycleLabel,
  normalizeText,
  shiftCycle,
} from "../utils/format";

interface Props {
  summary: CycleEnvelopesSummary | null;
  savingsJars: SavingsJarsSummary | null;
  pendingAdjustments: PendingEnvelopeAdjustment[];
  cycle: string;
  currency: string;
  loading: boolean;
  hasError?: boolean;
  showCoupleMode?: boolean;
  showPhysicalCash?: boolean;
  onCycleChange: (cycle: string) => void;
  onEditCategories: () => void;
  onMarkAdjusted: (movementId: string) => Promise<void>;
  onSelectEnvelope: (category: string, cycle: string) => void;
  onSelectSavingsJar: (category: string) => void;
}

function progressState(spent: number, budget: number): {
  pct: number;
  tone: "" | "warning" | "danger";
} {
  if (budget <= 0) {
    return { pct: spent > 0 ? 100 : 0, tone: spent > 0 ? "danger" : "" };
  }
  const rawPct = (spent / budget) * 100;
  const pct = Math.max(0, Math.min(100, rawPct));
  if (spent > budget) return { pct, tone: "danger" };
  if (rawPct >= 80) return { pct, tone: "warning" };
  return { pct, tone: "" };
}

export function EnvelopesPanel({
  summary,
  savingsJars,
  pendingAdjustments,
  cycle,
  currency,
  loading,
  hasError = false,
  showCoupleMode = false,
  showPhysicalCash = false,
  onCycleChange,
  onEditCategories,
  onMarkAdjusted,
  onSelectEnvelope,
  onSelectSavingsJar,
}: Props) {
  const [onlySelectedCycle, setOnlySelectedCycle] = useState<boolean>(false);
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const [adjustError, setAdjustError] = useState<string | null>(null);

  const totalBudget = summary ? Number(summary.total_budget) : 0;
  const totalSpent = summary ? Number(summary.total_spent) : 0;
  const totalRemaining = summary ? Number(summary.total_remaining) : 0;
  const totalSavings = summary ? Number(summary.total_savings) : 0;
  const globalBar = progressState(totalSpent, totalBudget);

  const totalJarAccumulated = savingsJars
    ? Number(savingsJars.total_accumulated)
    : 0;
  const totalJarContributed = savingsJars
    ? Number(savingsJars.total_contributed)
    : 0;
  const totalJarSpent = savingsJars ? Number(savingsJars.total_spent) : 0;

  const visiblePending = onlySelectedCycle
    ? pendingAdjustments.filter((p) => p.ciclo === cycle)
    : pendingAdjustments;

  const pendingTotal = visiblePending.reduce(
    (acc, item) => acc + (Number(item.importe) || 0),
    0
  );

  async function handleMark(movementId: string) {
    setAdjustError(null);
    setAdjustingId(movementId);
    try {
      await onMarkAdjusted(movementId);
    } catch (err) {
      setAdjustError(
        err instanceof Error ? err.message : "Error al marcar como retirado"
      );
    } finally {
      setAdjustingId(null);
    }
  }

  return (
    <div className="panel-stack">
      <section className="hero-card" aria-label="Resumen mensual de sobres">
        <div className="hero-top-row">
          <div className="hero-cycle-nav">
            <button
              type="button"
              className="hero-icon-btn"
              onClick={() => onCycleChange(shiftCycle(cycle, -1))}
              aria-label="Mes anterior"
            >
              ‹
            </button>
            <div className="hero-cycle-picker-wrap">
              <span className="hero-cycle-label">{formatCycleLabel(cycle)}</span>
              <input
                type="month"
                value={cycle}
                onChange={(e) => {
                  if (e.target.value) onCycleChange(e.target.value);
                }}
                aria-label="Seleccionar mes"
                className="hero-cycle-native-input"
              />
            </div>
            <button
              type="button"
              className="hero-icon-btn"
              onClick={() => onCycleChange(shiftCycle(cycle, 1))}
              aria-label="Mes siguiente"
            >
              ›
            </button>
          </div>
          <button
            type="button"
            className="hero-outline-btn"
            onClick={onEditCategories}
          >
            Editar sobres
          </button>
        </div>

        {loading && !summary ? (
          <p className="hero-caption no-margin">Cargando sobres de gasto...</p>
        ) : summary ? (
          <>
            <span className="hero-overline">Disponible en sobres</span>
            <div
              className={`hero-main-value ${totalRemaining < 0 ? "negative" : ""}`}
            >
              {formatCurrency(totalRemaining, currency)}
            </div>
            <p className="hero-caption">
              Balance mensual según presupuesto activo de cada sobre
            </p>

            <div className="hero-tiles">
              <div className="hero-tile">
                <span className="hero-tile-label">Presupuesto</span>
                <strong className="hero-tile-value">
                  {formatCurrency(totalBudget, currency)}
                </strong>
              </div>
              <div className="hero-tile">
                <span className="hero-tile-label">Gastado</span>
                <strong className="hero-tile-value">
                  {formatCurrency(totalSpent, currency)}
                </strong>
              </div>
            </div>

            <div className="hero-progress-wrap">
              {totalBudget > 0 && (
                <div className="hero-progress-track">
                  <div
                    className={`hero-progress-fill ${globalBar.tone}`}
                    style={{ transform: `scaleX(${globalBar.pct / 100})` }}
                  />
                </div>
              )}
              <span className="hero-footer-pill">
                Aportado a huchas en {cycle}: ↗{" "}
                {formatCurrency(totalSavings, currency)}
              </span>
            </div>
          </>
        ) : null}
      </section>

      {showPhysicalCash && (
        <section className="card">
          <div className="panel-header-row">
            <div className="pending-title-wrap">
              <h2 className="section-title no-margin">
                Efectivo pendiente del sobre
              </h2>
              {visiblePending.length > 0 && (
                <span className="pending-count-pill">
                  {visiblePending.length} · {formatCurrency(pendingTotal, currency)}
                </span>
              )}
            </div>
            <button
              type="button"
              className="btn-link"
              onClick={() => setOnlySelectedCycle((prev) => !prev)}
            >
              {onlySelectedCycle ? "Ver todos" : `Solo ${cycle}`}
            </button>
          </div>

          <p className="muted small pending-subtitle">
            {onlySelectedCycle
              ? `Gastos en sobres físicos de ${formatCycleLabel(cycle)} pendientes de retirar en efectivo.`
              : "Gastos en sobres físicos aún pendientes de retirar o ajustar en efectivo."}
          </p>

          {adjustError && <p className="error-text">{adjustError}</p>}

          {visiblePending.length === 0 ? (
            <p className="muted small no-margin">
              Al día: no hay retiradas pendientes de sobres físicos.
            </p>
          ) : (
            <ul className="movement-list">
              {visiblePending.map((item) => {
                const isBusy = adjustingId === item.movement_id;
                const paymentLabel = item.adelantado_bolsillo
                  ? "Adelantado de bolsillo"
                  : item.medio_pago;
                const addsToCardEnvelope =
                  normalizeText(item.medio_pago) === "tarjeta comun";

                return (
                  <li key={item.movement_id} className="pending-row">
                    <div className="movement-main">
                      <div className="envelope-title-wrap">
                        <span className="movement-concept">{item.concepto}</span>
                        {addsToCardEnvelope && (
                          <span className="tag-card-transfer">+ Sobre Tarjeta</span>
                        )}
                      </div>
                      <span className="movement-meta">
                        {item.fecha} · {item.categoria} · {paymentLabel}
                        {showCoupleMode ? ` (${item.pagado_por})` : ""}
                      </span>
                    </div>
                    <div className="pending-row-actions">
                      <strong className="movement-amount">
                        {formatCurrency(item.importe, currency)}
                      </strong>
                      <button
                        type="button"
                        className="btn-mint"
                        disabled={isBusy}
                        onClick={() => void handleMark(item.movement_id)}
                      >
                        {isBusy ? "Marcando..." : "Marcar retirado"}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <section className="card">
        <div className="panel-header-row">
          <h3 className="section-title no-margin">Detalle de sobres</h3>
          <button
            type="button"
            className="btn-secondary"
            onClick={onEditCategories}
          >
            Gestionar
          </button>
        </div>

        {!summary || summary.envelopes.length === 0 ? (
          <p className="muted no-margin">
            {hasError
              ? "No se pudieron cargar los sobres. Pulsa Actualizar para reintentar."
              : "No hay categorías de gasto activas configuradas."}
          </p>
        ) : (
          <ul className="envelope-list">
            {summary.envelopes.map((env) => {
              const budget = Number(env.monthly_budget);
              const spent = Number(env.spent_in_cycle);
              const remaining = Number(env.remaining_in_cycle);
              const bar = progressState(spent, budget);
              const hasExpenses = spent > 0;
              const isExceeded = remaining < 0;

              const content = (
                <>
                  <div className="envelope-item-top">
                    <div className="envelope-title-wrap">
                      <span className="envelope-name">{env.category}</span>
                      {showPhysicalCash && env.is_physical_envelope && (
                        <span className="tag-physical">Físico</span>
                      )}
                    </div>
                    <strong className={isExceeded ? "text-danger" : "text-primary"}>
                      {isExceeded
                        ? `Excedido ${formatCurrency(Math.abs(remaining), currency)}`
                        : formatCurrency(remaining, currency)}
                    </strong>
                  </div>

                  <div className="progress-track">
                    <div
                      className={`progress-fill ${bar.tone}`}
                      style={{ transform: `scaleX(${bar.pct / 100})` }}
                    />
                  </div>

                  <div className="envelope-item-meta">
                    <span>
                      Gastado: {formatCurrency(spent, currency)}
                      {hasExpenses && (
                        <span className="envelope-link-hint"> · Ver ›</span>
                      )}
                    </span>
                    <span>
                      {budget > 0
                        ? `de ${formatCurrency(budget, currency)}`
                        : "Sin presupuesto fijado"}
                    </span>
                  </div>
                </>
              );

              return (
                <li
                  key={env.category}
                  className={`envelope-item ${isExceeded ? "exceeded" : ""}`}
                >
                  {hasExpenses ? (
                    <button
                      type="button"
                      className="envelope-item-btn"
                      onClick={() => onSelectEnvelope(env.category, cycle)}
                      aria-label={`Ver gastos de ${env.category} en el historial`}
                    >
                      {content}
                    </button>
                  ) : (
                    content
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="card">
        <div className="panel-header-row">
          <div>
            <h3 className="section-title no-margin">
              Huchas de ahorro acumuladas
            </h3>
            <p className="muted small no-margin">
              Aportes históricos menos gastos imputados a cada hucha.
            </p>
          </div>
          <button
            type="button"
            className="btn-mint"
            onClick={onEditCategories}
          >
            + Nueva hucha
          </button>
        </div>

        {loading && !savingsJars ? (
          <p className="muted no-margin">Cargando huchas de ahorro...</p>
        ) : !savingsJars || savingsJars.jars.length === 0 ? (
          <p className="muted no-margin">
            {hasError
              ? "No se pudieron cargar las huchas. Pulsa Actualizar para reintentar."
              : "No hay sobres de ahorro configurados todavía."}
          </p>
        ) : (
          <>
            <div className="kpi-grid">
              <div className="kpi-box">
                <span className="kpi-label">Acumulado</span>
                <strong
                  className={`kpi-value ${totalJarAccumulated < 0 ? "text-danger" : "text-primary"}`}
                >
                  {formatCurrency(totalJarAccumulated, currency)}
                </strong>
              </div>
              <div className="kpi-box">
                <span className="kpi-label">Aportado</span>
                <strong className="kpi-value">
                  {formatCurrency(totalJarContributed, currency)}
                </strong>
              </div>
              <div className="kpi-box">
                <span className="kpi-label">Gastado</span>
                <strong className="kpi-value">
                  {formatCurrency(totalJarSpent, currency)}
                </strong>
              </div>
            </div>

            <ul className="envelope-list">
              {savingsJars.jars.map((jar) => {
                const balance = Number(jar.accumulated_balance);
                const contributed = Number(jar.total_contributed);
                const spent = Number(jar.total_spent);
                const hasMovements = contributed > 0 || spent > 0;
                const isNegative = balance < 0;

                const content = (
                  <>
                    <div className="envelope-item-top">
                      <div className="envelope-title-wrap">
                        <span className="envelope-name">{jar.category}</span>
                        {showPhysicalCash && jar.is_physical_envelope && (
                          <span className="tag-physical">Físico</span>
                        )}
                      </div>
                      <strong className={isNegative ? "text-danger" : "text-primary"}>
                        {formatCurrency(balance, currency)}
                      </strong>
                    </div>

                    <div className="envelope-item-meta">
                      <span>
                        Aportado: +{formatCurrency(contributed, currency)}
                        {hasMovements && (
                          <span className="envelope-link-hint"> · Ver ›</span>
                        )}
                      </span>
                      <span>Gastado: -{formatCurrency(spent, currency)}</span>
                    </div>
                  </>
                );

                return (
                  <li
                    key={jar.category}
                    className={`envelope-item ${isNegative ? "exceeded" : ""}`}
                  >
                    {hasMovements ? (
                      <button
                        type="button"
                        className="envelope-item-btn"
                        onClick={() => onSelectSavingsJar(jar.category)}
                        aria-label={`Ver movimientos de ${jar.category} en el historial`}
                      >
                        {content}
                      </button>
                    ) : (
                      content
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}
