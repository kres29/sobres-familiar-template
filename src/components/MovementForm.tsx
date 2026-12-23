import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type {
  CategoryConfig,
  MovementCreatePayload,
  MovementItem,
  MovementType,
  Person,
} from "../types/finance";
import { formatCurrency, normalizeText } from "../utils/format";
import {
  buildConceptShortcuts,
  type ConceptShortcut,
} from "../utils/shortcuts";

interface Props {
  categories: CategoryConfig[];
  paymentMethods: string[];
  recentMovements: MovementItem[];
  currency?: string;
  defaultPerson: Person;
  partnerNames: [string, string];
  showCoupleMode: boolean;
  showPhysicalCash: boolean;
  isSubmitting: boolean;
  onSubmit: (payload: MovementCreatePayload) => Promise<void>;
}

const LAST_PAYMENT_KEY = "sobres_last_payment_method";

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function MovementForm({
  categories,
  paymentMethods,
  recentMovements,
  currency = "EUR",
  defaultPerson,
  partnerNames,
  showCoupleMode,
  showPhysicalCash,
  isSubmitting,
  onSubmit,
}: Props) {
  const amountInputRef = useRef<HTMLInputElement | null>(null);
  const [tipo, setTipo] = useState<MovementType>("gasto");
  const [importeStr, setImporteStr] = useState<string>("");
  const [concepto, setConcepto] = useState<string>("");
  const [categoria, setCategoria] = useState<string>("");
  const [pagadoPor, setPagadoPor] = useState<Person>(defaultPerson);
  const [medioPago, setMedioPago] = useState<string>(() => {
    return (
      localStorage.getItem(LAST_PAYMENT_KEY) || paymentMethods[0] || "Efectivo"
    );
  });
  const [fecha, setFecha] = useState<string>(todayIso);
  const [adelantadoBolsillo, setAdelantadoBolsillo] = useState<boolean>(false);
  const [notas, setNotas] = useState<string>("");
  const [showNotes, setShowNotes] = useState<boolean>(false);
  const [conceptFocused, setConceptFocused] = useState<boolean>(false);
  const [activeSuggestionIndex, setActiveSuggestionIndex] = useState<number>(-1);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    setPagadoPor(defaultPerson);
  }, [defaultPerson]);

  const filteredCategories = useMemo(() => {
    const matches =
      tipo === "gasto"
        ? categories.filter(
            (c) =>
              c.applicable_type === "gasto" || c.applicable_type === "ahorro"
          )
        : categories.filter((c) => c.applicable_type === "ahorro");
    return matches.length > 0 ? matches : categories;
  }, [categories, tipo]);

  useEffect(() => {
    if (
      filteredCategories.length > 0 &&
      !filteredCategories.some((c) => c.name === categoria)
    ) {
      setCategoria(filteredCategories[0].name);
    }
  }, [filteredCategories, categoria]);

  useEffect(() => {
    if (paymentMethods.length > 0 && !paymentMethods.includes(medioPago)) {
      setMedioPago(paymentMethods[0]);
    }
  }, [paymentMethods, medioPago]);

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.name === categoria) || null,
    [categories, categoria]
  );

  const isCash = medioPago.trim().toLowerCase() === "efectivo";

  const allShortcuts = useMemo(
    () =>
      buildConceptShortcuts(
        recentMovements,
        tipo,
        filteredCategories,
        paymentMethods,
        30
      ),
    [recentMovements, tipo, filteredCategories, paymentMethods]
  );

  const shortcuts = useMemo(() => allShortcuts.slice(0, 6), [allShortcuts]);

  const matchingSuggestions = useMemo(() => {
    const query = normalizeText(concepto);
    if (!conceptFocused || !query) return [];
    return allShortcuts
      .filter((s) => {
        const candidate = normalizeText(s.concepto);
        return candidate.includes(query) && candidate !== query;
      })
      .slice(0, 5);
  }, [allShortcuts, concepto, conceptFocused]);

  const selectedBalanceHint = useMemo(() => {
    if (!selectedCategoryObj) return null;
    const targetCat = selectedCategoryObj.name.trim().toLowerCase();

    if (selectedCategoryObj.applicable_type === "ahorro") {
      let contributed = 0;
      let spent = 0;
      for (const m of recentMovements) {
        if (m.categoria.trim().toLowerCase() !== targetCat) continue;
        const amount = Number(m.importe) || 0;
        if (m.tipo === "ahorro") contributed += amount;
        else if (m.tipo === "gasto") spent += amount;
      }
      const available = contributed - spent;
      return {
        isNegative: available < 0,
        text: `Disponible en hucha: ${formatCurrency(available, currency)}${
          tipo === "gasto" ? " · Descuenta de esta hucha" : ""
        }`,
      };
    }

    const activeCycle = fecha.slice(0, 7);
    let budget = Number(selectedCategoryObj.monthly_budget) || 0;
    let spentInCycle = 0;

    if (targetCat === "tarjeta") {
      const catByKey = new Map(
        categories.map((c) => [c.name.trim().toLowerCase(), c])
      );
      let transferredUpToCycle = 0;
      let spentBeforeCycle = 0;
      for (const m of recentMovements) {
        if (m.tipo !== "gasto") continue;
        const amount = Number(m.importe) || 0;
        const mCat = m.categoria.trim().toLowerCase();
        if (mCat === "tarjeta") {
          if (m.ciclo < activeCycle) spentBeforeCycle += amount;
          else if (m.ciclo === activeCycle) spentInCycle += amount;
          continue;
        }
        const srcCfg = catByKey.get(mCat);
        if (
          m.ciclo <= activeCycle &&
          m.sobre_ajustado &&
          srcCfg?.is_physical_envelope &&
          normalizeText(m.medio_pago) === "tarjeta comun"
        ) {
          transferredUpToCycle += amount;
        }
      }
      budget = budget + transferredUpToCycle - spentBeforeCycle;
    } else {
      for (const m of recentMovements) {
        if (
          m.tipo === "gasto" &&
          m.ciclo === activeCycle &&
          m.categoria.trim().toLowerCase() === targetCat
        ) {
          spentInCycle += Number(m.importe) || 0;
        }
      }
    }

    if (budget > 0 || targetCat === "tarjeta") {
      const remaining = budget - spentInCycle;
      const base =
        remaining < 0
          ? `Sobre excedido en ${formatCurrency(Math.abs(remaining), currency)} (de ${formatCurrency(budget, currency)})`
          : `Disponible en el sobre: ${formatCurrency(remaining, currency)} de ${formatCurrency(budget, currency)}`;
      return {
        isNegative: remaining < 0,
        text: `${base}${
          showPhysicalCash && selectedCategoryObj.is_physical_envelope
            ? " · Sobre físico"
            : ""
        }`,
      };
    }

    return {
      isNegative: false,
      text: `Gastado en ${activeCycle}: ${formatCurrency(spentInCycle, currency)}${
        showPhysicalCash && selectedCategoryObj.is_physical_envelope
          ? " · Sobre físico"
          : ""
      }`,
    };
  }, [
    selectedCategoryObj,
    categories,
    recentMovements,
    fecha,
    tipo,
    currency,
    showPhysicalCash,
  ]);

  function applyShortcut(shortcut: ConceptShortcut) {
    setConcepto(shortcut.concepto);
    setCategoria(shortcut.categoria);
    if (paymentMethods.includes(shortcut.medioPago)) {
      setMedioPago(shortcut.medioPago);
    }
    setConceptFocused(false);
    setActiveSuggestionIndex(-1);
    if (!importeStr.trim()) {
      amountInputRef.current?.focus();
    }
  }

  useEffect(() => {
    if (!isCash) {
      setAdelantadoBolsillo(false);
    }
  }, [isCash]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const normalizedAmount = Number(importeStr.replace(",", ".").trim());
    if (
      !importeStr.trim() ||
      Number.isNaN(normalizedAmount) ||
      normalizedAmount <= 0
    ) {
      setFormError("Introduce un importe válido mayor que 0.");
      return;
    }
    if (!concepto.trim()) {
      setFormError("Escribe un concepto breve (ej. Café o Supermercado).");
      return;
    }
    if (!categoria) {
      setFormError("Selecciona una categoría o sobre.");
      return;
    }

    localStorage.setItem(LAST_PAYMENT_KEY, medioPago);

    try {
      await onSubmit({
        fecha,
        tipo,
        importe: Number(normalizedAmount.toFixed(2)),
        concepto: concepto.trim(),
        categoria,
        pagado_por: showCoupleMode ? pagadoPor : defaultPerson,
        medio_pago: medioPago,
        adelantado_bolsillo: showPhysicalCash && isCash ? adelantadoBolsillo : false,
        notas: notas.trim() ? notas.trim() : null,
      });

      setImporteStr("");
      setConcepto("");
      setNotas("");
      setAdelantadoBolsillo(false);
      setFecha(todayIso());
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar");
    }
  }

  return (
    <form className="card form-card" onSubmit={handleSubmit} noValidate>
      <div
        className="segmented-control"
        role="group"
        aria-label="Tipo de movimiento"
      >
        {(["gasto", "ahorro"] as MovementType[]).map((t) => (
          <button
            key={t}
            type="button"
            className={`seg-btn ${tipo === t ? "active" : ""}`}
            onClick={() => setTipo(t)}
          >
            {t === "gasto" ? "Gasto" : "Ahorro"}
          </button>
        ))}
      </div>

      <div className="field">
        <label htmlFor="importe">Importe (€)</label>
        <input
          ref={amountInputRef}
          id="importe"
          type="text"
          inputMode="decimal"
          placeholder="0,00"
          value={importeStr}
          onChange={(e) => setImporteStr(e.target.value)}
          className="input-amount"
          autoFocus
        />
      </div>

      {shortcuts.length > 0 && (
        <div className="shortcuts-section">
          <span className="shortcuts-label">Frecuentes</span>
          <div className="shortcuts-row" role="group" aria-label="Conceptos frecuentes">
            {shortcuts.map((s) => {
              const isSelected =
                normalizeText(concepto) === normalizeText(s.concepto);
              return (
                <button
                  key={s.concepto}
                  type="button"
                  className={`shortcut-chip ${isSelected ? "active" : ""}`}
                  onClick={() => applyShortcut(s)}
                  title={`${s.categoria} · ${s.medioPago}`}
                >
                  {s.concepto}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="field">
        <label htmlFor="concepto">Concepto</label>
        <input
          id="concepto"
          type="text"
          autoComplete="off"
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={matchingSuggestions.length > 0}
          aria-controls="concepto-listbox"
          aria-activedescendant={
            activeSuggestionIndex >= 0 && matchingSuggestions[activeSuggestionIndex]
              ? `concepto-opt-${activeSuggestionIndex}`
              : undefined
          }
          placeholder="Ej. Compra supermercado, café, gasolina..."
          value={concepto}
          onFocus={() => setConceptFocused(true)}
          onBlur={() => {
            window.setTimeout(() => {
              setConceptFocused(false);
              setActiveSuggestionIndex(-1);
            }, 180);
          }}
          onKeyDown={(e) => {
            if (matchingSuggestions.length === 0) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActiveSuggestionIndex((prev) =>
                prev < matchingSuggestions.length - 1 ? prev + 1 : 0
              );
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActiveSuggestionIndex((prev) =>
                prev > 0 ? prev - 1 : matchingSuggestions.length - 1
              );
            } else if (e.key === "Enter" && activeSuggestionIndex >= 0) {
              e.preventDefault();
              const chosen = matchingSuggestions[activeSuggestionIndex];
              if (chosen) applyShortcut(chosen);
            } else if (e.key === "Escape") {
              e.preventDefault();
              setConceptFocused(false);
              setActiveSuggestionIndex(-1);
            }
          }}
          onChange={(e) => {
            setConcepto(e.target.value);
            setConceptFocused(true);
            setActiveSuggestionIndex(-1);
          }}
        />
        {matchingSuggestions.length > 0 && (
          <ul
            id="concepto-listbox"
            className="autocomplete-list"
            role="listbox"
            aria-label="Sugerencias de concepto"
          >
            {matchingSuggestions.map((s, idx) => (
              <li
                key={s.concepto}
                id={`concepto-opt-${idx}`}
                role="option"
                aria-selected={idx === activeSuggestionIndex}
              >
                <button
                  type="button"
                  tabIndex={-1}
                  className={`autocomplete-item ${
                    idx === activeSuggestionIndex ? "active" : ""
                  }`}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => applyShortcut(s)}
                >
                  <span>{s.concepto}</span>
                  <span className="autocomplete-meta">
                    {s.categoria} · {s.medioPago}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="field">
        <label htmlFor="categoria">
          {tipo === "ahorro" ? "Sobre de ahorro" : "Categoría / Sobre"}
        </label>
        <select
          id="categoria"
          value={categoria}
          onChange={(e) => setCategoria(e.target.value)}
        >
          {filteredCategories.map((c) => (
            <option key={c.name} value={c.name}>
              {c.name}
              {showPhysicalCash && c.is_physical_envelope ? " [Sobre físico]" : ""}
            </option>
          ))}
        </select>
        {selectedBalanceHint && (
          <small
            className={`hint ${selectedBalanceHint.isNegative ? "text-danger" : ""}`}
          >
            {selectedBalanceHint.text}
          </small>
        )}
      </div>

      {showCoupleMode ? (
        <div className="grid-2">
          <div className="field">
            <label htmlFor="medio-pago">Medio de pago</label>
            <select
              id="medio-pago"
              value={medioPago}
              onChange={(e) => setMedioPago(e.target.value)}
            >
              {paymentMethods.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="pagado-por">Quién paga / anota</label>
            <select
              id="pagado-por"
              value={pagadoPor}
              onChange={(e) => setPagadoPor(e.target.value as Person)}
            >
              {partnerNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </div>
        </div>
      ) : (
        <div className="field">
          <label htmlFor="medio-pago">Medio de pago</label>
          <select
            id="medio-pago"
            value={medioPago}
            onChange={(e) => setMedioPago(e.target.value)}
          >
            {paymentMethods.map((pm) => (
              <option key={pm} value={pm}>
                {pm}
              </option>
            ))}
          </select>
        </div>
      )}

      {showPhysicalCash &&
        isCash &&
        tipo === "gasto" &&
        selectedCategoryObj?.is_physical_envelope &&
        selectedCategoryObj.name.trim().toLowerCase() !== "tarjeta" && (
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={adelantadoBolsillo}
              onChange={(e) => setAdelantadoBolsillo(e.target.checked)}
            />
            <span>Lo adelanté de mi bolsillo (recordar sacar del sobre)</span>
          </label>
        )}

      <div className="grid-2 compact-row">
        <div className="field">
          <label htmlFor="fecha">Fecha</label>
          <input
            id="fecha"
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
          />
        </div>

        <div className="field align-end">
          <button
            type="button"
            className="btn-link"
            onClick={() => setShowNotes((prev) => !prev)}
          >
            {showNotes ? "Ocultar nota" : "+ Añadir nota"}
          </button>
        </div>
      </div>

      {showNotes && (
        <div className="field">
          <label htmlFor="notas">Nota opcional</label>
          <input
            id="notas"
            type="text"
            placeholder="Detalle adicional..."
            value={notas}
            onChange={(e) => setNotas(e.target.value)}
          />
        </div>
      )}

      {formError && <p className="error-text">{formError}</p>}

      <button type="submit" className="btn-primary" disabled={isSubmitting}>
        {isSubmitting ? "Guardando..." : "Guardar movimiento"}
      </button>
    </form>
  );
}
