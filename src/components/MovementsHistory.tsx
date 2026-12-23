import { useMemo } from "react";
import type {
  HistoryFilters,
  MovementItem,
  MovementType,
  Person,
} from "../types/finance";
import { currentCycleIso, formatCurrency, normalizeText } from "../utils/format";
import { MovementRow } from "./MovementRow";

export const DEFAULT_HISTORY_FILTERS: HistoryFilters = {
  search: "",
  cycle: "all",
  tipo: "all",
  person: "all",
  category: "all",
};

interface Props {
  movements: MovementItem[];
  currency: string;
  loading: boolean;
  hasError?: boolean;
  partnerNames: [string, string];
  showCoupleMode: boolean;
  showPhysicalCash: boolean;
  filters: HistoryFilters;
  onFiltersChange: (next: HistoryFilters) => void;
  onSelectMovement: (movement: MovementItem) => void;
}

export function MovementsHistory({
  movements,
  currency,
  loading,
  hasError = false,
  partnerNames,
  showCoupleMode,
  showPhysicalCash,
  filters,
  onFiltersChange,
  onSelectMovement,
}: Props) {
  const { search, cycle: cycleFilter, tipo: typeFilter, person: personFilter, category: categoryFilter } =
    filters;

  const availableCycles = useMemo(() => {
    const set = new Set<string>([currentCycleIso()]);
    for (const m of movements) {
      if (m.ciclo) set.add(m.ciclo);
    }
    return Array.from(set).sort().reverse();
  }, [movements]);

  const availableCategories = useMemo(() => {
    const set = new Set<string>();
    for (const m of movements) {
      if (m.categoria) set.add(m.categoria);
    }
    if (categoryFilter !== "all") {
      set.add(categoryFilter);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "es"));
  }, [movements, categoryFilter]);

  const filtered = useMemo(() => {
    const needle = normalizeText(search);
    const targetCategory = categoryFilter.trim().toLowerCase();
    return movements.filter((m) => {
      if (cycleFilter !== "all" && m.ciclo !== cycleFilter) return false;
      if (typeFilter !== "all" && m.tipo !== typeFilter) return false;
      if (personFilter !== "all" && m.pagado_por !== personFilter) return false;
      if (
        categoryFilter !== "all" &&
        m.categoria.trim().toLowerCase() !== targetCategory
      ) {
        return false;
      }
      if (needle) {
        const haystack = normalizeText(
          `${m.concepto} ${m.categoria} ${m.notas || ""}`
        );
        if (!haystack.includes(needle)) return false;
      }
      return true;
    });
  }, [movements, cycleFilter, typeFilter, personFilter, categoryFilter, search]);

  const totals = useMemo(() => {
    let spent = 0;
    let savings = 0;
    for (const m of filtered) {
      const amount = Number(m.importe) || 0;
      if (m.tipo === "gasto") spent += amount;
      else if (m.tipo === "ahorro") savings += amount;
    }
    return { spent, savings };
  }, [filtered]);

  const hasFilters =
    search.trim() !== "" ||
    cycleFilter !== "all" ||
    typeFilter !== "all" ||
    personFilter !== "all" ||
    categoryFilter !== "all";

  function resetFilters() {
    onFiltersChange(DEFAULT_HISTORY_FILTERS);
  }

  return (
    <div className="panel-stack">
      <section className="card">
        <div className="panel-header-row">
          <h2 className="section-title no-margin">Historial completo</h2>
          {hasFilters && (
            <button
              type="button"
              className="btn-link"
              onClick={resetFilters}
            >
              Limpiar filtros
            </button>
          )}
        </div>

        <div className="field">
          <input
            type="search"
            value={search}
            onChange={(e) =>
              onFiltersChange({ ...filters, search: e.target.value })
            }
            placeholder="Buscar concepto, categoría o nota..."
            aria-label="Buscar en historial"
          />
        </div>

        <div className="grid-2">
          <div className="field">
            <label htmlFor="hist-cycle">Mes / Ciclo</label>
            <select
              id="hist-cycle"
              value={cycleFilter}
              onChange={(e) =>
                onFiltersChange({ ...filters, cycle: e.target.value })
              }
            >
              <option value="all">Todos los meses</option>
              {availableCycles.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="hist-type">Tipo</label>
            <select
              id="hist-type"
              value={typeFilter}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  tipo: e.target.value as "all" | MovementType,
                })
              }
            >
              <option value="all">Todos</option>
              <option value="gasto">Gastos</option>
              <option value="ahorro">Ahorro</option>
            </select>
          </div>
        </div>

        {showCoupleMode ? (
          <div className="grid-2">
            <div className="field no-margin">
              <label htmlFor="hist-person">Persona</label>
              <select
                id="hist-person"
                value={personFilter}
                onChange={(e) =>
                  onFiltersChange({
                    ...filters,
                    person: e.target.value as "all" | Person,
                  })
                }
              >
                <option value="all">Todos</option>
                {partnerNames.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
            </div>

            <div className="field no-margin">
              <label htmlFor="hist-cat">Categoría</label>
              <select
                id="hist-cat"
                value={categoryFilter}
                onChange={(e) =>
                  onFiltersChange({ ...filters, category: e.target.value })
                }
              >
                <option value="all">Todas</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
          </div>
        ) : (
          <div className="field no-margin">
            <label htmlFor="hist-cat">Categoría</label>
            <select
              id="hist-cat"
              value={categoryFilter}
              onChange={(e) =>
                onFiltersChange({ ...filters, category: e.target.value })
              }
            >
              <option value="all">Todas</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        )}
      </section>

      <section className="card">
        <div className="panel-header-row">
          <span className="muted small">
            {filtered.length}{" "}
            {filtered.length === 1 ? "movimiento" : "movimientos"} · Toca para editar
          </span>
        </div>

        <div className="secondary-kpi-row history-totals">
          <span className="pill-info spent">
            Gastos: {formatCurrency(totals.spent, currency)}
          </span>
          {totals.savings > 0 && (
            <span className="pill-info savings">
              Ahorro: ↗ {formatCurrency(totals.savings, currency)}
            </span>
          )}
        </div>

        {loading && movements.length === 0 ? (
          <p className="muted">Cargando historial...</p>
        ) : filtered.length === 0 ? (
          <p className="muted">
            {hasError && movements.length === 0
              ? "No se pudo cargar el historial. Pulsa Actualizar para reintentar."
              : "No hay movimientos que coincidan con esos filtros."}
          </p>
        ) : (
          <ul className="movement-list">
            {filtered.map((m) => (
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
        )}
      </section>
    </div>
  );
}
