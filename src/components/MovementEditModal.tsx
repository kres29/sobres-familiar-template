import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import type {
  CategoryConfig,
  MovementCreatePayload,
  MovementItem,
  MovementType,
  Person,
} from "../types/finance";

interface Props {
  movement: MovementItem;
  categories: CategoryConfig[];
  paymentMethods: string[];
  partnerNames: [string, string];
  showCoupleMode: boolean;
  showPhysicalCash: boolean;
  onSave: (movementId: string, payload: MovementCreatePayload) => Promise<void>;
  onDelete: (movementId: string) => Promise<void>;
  onClose: () => void;
}

function getFilteredCategories(
  categories: CategoryConfig[],
  tipo: MovementType
): CategoryConfig[] {
  const active = categories.filter((c) => c.active);
  const matches =
    tipo === "gasto"
      ? active.filter(
          (c) => c.applicable_type === "gasto" || c.applicable_type === "ahorro"
        )
      : active.filter((c) => c.applicable_type === "ahorro");
  return matches.length > 0 ? matches : active;
}

export function MovementEditModal({
  movement,
  categories,
  paymentMethods,
  partnerNames,
  showCoupleMode,
  showPhysicalCash,
  onSave,
  onDelete,
  onClose,
}: Props) {
  const [tipo, setTipo] = useState<MovementType>(movement.tipo);
  const [importeStr, setImporteStr] = useState<string>(
    String(Number(movement.importe))
  );
  const [concepto, setConcepto] = useState<string>(movement.concepto);
  const [categoria, setCategoria] = useState<string>(movement.categoria);
  const [pagadoPor, setPagadoPor] = useState<Person>(movement.pagado_por);
  const [medioPago, setMedioPago] = useState<string>(movement.medio_pago);
  const [fecha, setFecha] = useState<string>(movement.fecha);
  const [adelantadoBolsillo, setAdelantadoBolsillo] = useState<boolean>(
    movement.adelantado_bolsillo
  );
  const [notas, setNotas] = useState<string>(movement.notas || "");
  const [saving, setSaving] = useState<boolean>(false);
  const [confirmDelete, setConfirmDelete] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    const prevFocus = document.activeElement as HTMLElement | null;
    if (dialog && !dialog.open) {
      dialog.showModal();
    }
    return () => {
      if (dialog && dialog.open) {
        dialog.close();
      }
      prevFocus?.focus();
    };
  }, []);

  const filteredCategories = useMemo(
    () => getFilteredCategories(categories, tipo),
    [categories, tipo]
  );

  const categoryOptions = useMemo(() => {
    const names = filteredCategories.map((c) => c.name);
    if (categoria && !names.includes(categoria)) {
      return [
        ...filteredCategories,
        {
          name: categoria,
          applicable_type: tipo,
          monthly_budget: "0",
          is_physical_envelope: false,
          active: false,
          order: 999,
        } satisfies CategoryConfig,
      ];
    }
    return filteredCategories;
  }, [filteredCategories, categoria, tipo]);

  function handleTipoChange(nextTipo: MovementType) {
    if (nextTipo === tipo) return;
    const nextFiltered = getFilteredCategories(categories, nextTipo);
    setTipo(nextTipo);
    const matchesOriginal =
      nextTipo === movement.tipo && categoria === movement.categoria;
    if (
      !matchesOriginal &&
      nextFiltered.length > 0 &&
      !nextFiltered.some((c) => c.name === categoria)
    ) {
      setCategoria(nextFiltered[0].name);
    }
  }

  const paymentOptions = useMemo(() => {
    if (medioPago && !paymentMethods.includes(medioPago)) {
      return [...paymentMethods, medioPago];
    }
    return paymentMethods;
  }, [paymentMethods, medioPago]);

  const selectedCategoryObj = useMemo(
    () => categories.find((c) => c.name === categoria) || null,
    [categories, categoria]
  );

  const isCash = medioPago.trim().toLowerCase() === "efectivo";

  useEffect(() => {
    if (!isCash) {
      setAdelantadoBolsillo(false);
    }
  }, [isCash]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const normalizedAmount = Number(importeStr.replace(",", ".").trim());
    if (
      !importeStr.trim() ||
      Number.isNaN(normalizedAmount) ||
      normalizedAmount <= 0
    ) {
      setError("Introduce un importe válido mayor que 0.");
      return;
    }
    if (!concepto.trim()) {
      setError("Escribe un concepto breve.");
      return;
    }
    if (!categoria) {
      setError("Selecciona una categoría.");
      return;
    }

    setSaving(true);
    try {
      await onSave(movement.id, {
        fecha,
        tipo,
        importe: Number(normalizedAmount.toFixed(2)),
        concepto: concepto.trim(),
        categoria,
        subcategoria: movement.subcategoria ?? null,
        pagado_por: showCoupleMode ? pagadoPor : movement.pagado_por,
        medio_pago: medioPago,
        adelantado_bolsillo:
          showPhysicalCash && isCash ? adelantadoBolsillo : false,
        notas: notas.trim() ? notas.trim() : null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    setError(null);
    setSaving(true);
    try {
      await onDelete(movement.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al eliminar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialogRef}
      className="modal-dialog"
      aria-labelledby="edit-movement-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!saving) onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-card">
        <div className="sheet-handle" aria-hidden="true" />
        <div className="panel-header-row">
          <h2 id="edit-movement-title" className="section-title no-margin">
            Editar movimiento
          </h2>
          <button
            type="button"
            className="btn-close-circle"
            onClick={onClose}
            disabled={saving}
            aria-label="Cerrar"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate>
          <div className="segmented-control" role="group" aria-label="Tipo">
            {(["gasto", "ahorro"] as MovementType[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`seg-btn ${tipo === t ? "active" : ""}`}
                onClick={() => handleTipoChange(t)}
              >
                {t === "gasto" ? "Gasto" : "Ahorro"}
              </button>
            ))}
          </div>

          <div className="field">
            <label htmlFor="edit-importe">Importe (€)</label>
            <input
              id="edit-importe"
              type="text"
              inputMode="decimal"
              value={importeStr}
              onChange={(e) => setImporteStr(e.target.value)}
              className="input-amount"
            />
          </div>

          <div className="field">
            <label htmlFor="edit-concepto">Concepto</label>
            <input
              id="edit-concepto"
              type="text"
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
            />
          </div>

          <div className="field">
            <label htmlFor="edit-categoria">Categoría / Sobre</label>
            <select
              id="edit-categoria"
              value={categoria}
              onChange={(e) => setCategoria(e.target.value)}
            >
              {categoryOptions.map((c) => (
                <option key={c.name} value={c.name}>
                  {c.name}
                  {showPhysicalCash && c.is_physical_envelope
                    ? " [Sobre físico]"
                    : ""}
                  {!c.active ? " (Inactiva)" : ""}
                </option>
              ))}
            </select>
          </div>

          {showCoupleMode ? (
            <div className="grid-2">
              <div className="field">
                <label htmlFor="edit-medio-pago">Medio de pago</label>
                <select
                  id="edit-medio-pago"
                  value={medioPago}
                  onChange={(e) => setMedioPago(e.target.value)}
                >
                  {paymentOptions.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="edit-pagado-por">Quién paga / anota</label>
                <select
                  id="edit-pagado-por"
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
              <label htmlFor="edit-medio-pago">Medio de pago</label>
              <select
                id="edit-medio-pago"
                value={medioPago}
                onChange={(e) => setMedioPago(e.target.value)}
              >
                {paymentOptions.map((pm) => (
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
                <span>Lo adelanté de mi bolsillo</span>
              </label>
            )}

          <div className="grid-2">
            <div className="field">
              <label htmlFor="edit-fecha">Fecha</label>
              <input
                id="edit-fecha"
                type="date"
                value={fecha}
                onChange={(e) => setFecha(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="edit-notas">Notas</label>
              <input
                id="edit-notas"
                type="text"
                value={notas}
                onChange={(e) => setNotas(e.target.value)}
                placeholder="Opcional"
              />
            </div>
          </div>

          {error && <p className="error-text">{error}</p>}

          <div className="modal-actions">
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Guardando..." : "Guardar cambios"}
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                className="btn-danger-outline"
                onClick={() => setConfirmDelete(true)}
                disabled={saving}
              >
                Eliminar movimiento
              </button>
            ) : (
              <div className="confirm-delete-box">
                <span className="small">
                  ¿Eliminar definitivamente de Google Sheets?
                </span>
                <div className="grid-2">
                  <button
                    type="button"
                    className="btn-danger"
                    onClick={() => void handleDelete()}
                    disabled={saving}
                  >
                    Sí, eliminar
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setConfirmDelete(false)}
                    disabled={saving}
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
          </div>
        </form>
      </div>
    </dialog>
  );
}
