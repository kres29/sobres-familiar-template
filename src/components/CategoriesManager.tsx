import { FormEvent, useEffect, useRef, useState } from "react";
import type {
  CategoryApplicableType,
  CategoryConfig,
  CategoryUpsertPayload,
} from "../types/finance";
import { formatCurrency } from "../utils/format";

interface Props {
  categories: CategoryConfig[];
  currency: string;
  loading: boolean;
  showPhysicalCash?: boolean;
  onCreateCategory: (payload: CategoryUpsertPayload) => Promise<void>;
  onUpdateCategory: (
    originalName: string,
    payload: CategoryUpsertPayload
  ) => Promise<void>;
}

interface FormState {
  name: string;
  applicable_type: CategoryApplicableType;
  monthly_budget: string;
  is_physical_envelope: boolean;
  active: boolean;
  order: string;
}

const VALID_TYPES: CategoryApplicableType[] = ["gasto", "ahorro"];

function normalizeType(raw: string): CategoryApplicableType {
  const lower = raw.trim().toLowerCase() as CategoryApplicableType;
  return VALID_TYPES.includes(lower) ? lower : "gasto";
}

function emptyForm(nextOrder: number): FormState {
  return {
    name: "",
    applicable_type: "gasto",
    monthly_budget: "0",
    is_physical_envelope: false,
    active: true,
    order: String(nextOrder),
  };
}

function formFromCategory(cat: CategoryConfig): FormState {
  return {
    name: cat.name,
    applicable_type: normalizeType(cat.applicable_type),
    monthly_budget: String(Number(cat.monthly_budget)),
    is_physical_envelope: cat.is_physical_envelope,
    active: cat.active,
    order: String(cat.order),
  };
}

export function CategoriesManager({
  categories,
  currency,
  loading,
  showPhysicalCash = true,
  onCreateCategory,
  onUpdateCategory,
}: Props) {
  const [editingOriginalName, setEditingOriginalName] = useState<string | null>(
    null
  );
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [form, setForm] = useState<FormState>(() => emptyForm(1));
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const showForm = isCreating || editingOriginalName !== null;
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (showForm && !dialog.open) {
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      dialog.showModal();
    } else if (!showForm && dialog.open) {
      dialog.close();
      previousFocusRef.current?.focus();
      previousFocusRef.current = null;
    }
  }, [showForm]);

  function openCreate() {
    const maxOrder = categories.reduce(
      (max, c) => (c.order > max ? c.order : max),
      0
    );
    setEditingOriginalName(null);
    setIsCreating(true);
    setForm(emptyForm(maxOrder + 1));
    setFormError(null);
  }

  function openEdit(cat: CategoryConfig) {
    setIsCreating(false);
    setEditingOriginalName(cat.name);
    setForm(formFromCategory(cat));
    setFormError(null);
  }

  function closeForm() {
    setIsCreating(false);
    setEditingOriginalName(null);
    setFormError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const name = form.name.trim();
    if (!name) {
      setFormError("El nombre de la categoría es obligatorio.");
      return;
    }

    const budget =
      form.applicable_type === "ahorro"
        ? 0
        : Number(form.monthly_budget.replace(",", ".").trim() || "0");
    if (Number.isNaN(budget) || budget < 0) {
      setFormError("El presupuesto mensual debe ser 0 o mayor.");
      return;
    }

    const order = Number.parseInt(form.order.trim(), 10);
    if (Number.isNaN(order) || order < 1 || order > 999) {
      setFormError("El orden debe ser un número entre 1 y 999.");
      return;
    }

    const payload: CategoryUpsertPayload = {
      name,
      applicable_type: form.applicable_type,
      monthly_budget: Number(budget.toFixed(2)),
      is_physical_envelope: form.is_physical_envelope,
      active: form.active,
      order,
    };

    setSaving(true);
    try {
      if (isCreating) {
        await onCreateCategory(payload);
      } else if (editingOriginalName !== null) {
        await onUpdateCategory(editingOriginalName, payload);
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="panel-stack">
      <section className="card">
        <div className="panel-header-row no-margin">
          <div>
            <h2 className="section-title no-margin">Categorías y sobres</h2>
            <p className="muted small no-margin">
              Edita presupuestos, orden o activa/desactiva sobres en Google Sheets.
            </p>
          </div>
          <button
            type="button"
            className="btn-mint"
            onClick={openCreate}
          >
            + Nueva
          </button>
        </div>
      </section>

      {showForm && (
        <dialog
          ref={dialogRef}
          className="modal-dialog"
          aria-labelledby="category-modal-title"
          onCancel={(e) => {
            e.preventDefault();
            if (!saving) closeForm();
          }}
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) closeForm();
          }}
        >
          <div className="modal-card">
            <div className="sheet-handle" aria-hidden="true" />
            <div className="panel-header-row">
              <h2 id="category-modal-title" className="section-title no-margin">
                {isCreating
                  ? "Nueva categoría"
                  : `Editar: ${editingOriginalName}`}
              </h2>
              <button
                type="button"
                className="btn-close-circle"
                onClick={closeForm}
                disabled={saving}
                aria-label="Cerrar"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} noValidate>
              <div className="field">
                <label htmlFor="cat-name">Nombre</label>
                <input
                  id="cat-name"
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. Comida y supermercado"
                  autoFocus={isCreating}
                />
                {editingOriginalName &&
                  form.name.trim() &&
                  form.name.trim() !== editingOriginalName && (
                    <small className="hint">
                      Si cambias el nombre, se actualizarán también sus movimientos previos.
                    </small>
                  )}
              </div>

              <div className="grid-2">
                <div className="field">
                  <label htmlFor="cat-type">Tipo</label>
                  <select
                    id="cat-type"
                    value={form.applicable_type}
                    onChange={(e) => {
                      const nextType = e.target.value as CategoryApplicableType;
                      setForm({
                        ...form,
                        applicable_type: nextType,
                        monthly_budget:
                          nextType === "ahorro" ? "0" : form.monthly_budget,
                      });
                    }}
                  >
                    <option value="gasto">Gasto</option>
                    <option value="ahorro">Ahorro</option>
                  </select>
                </div>

                {form.applicable_type === "gasto" && (
                  <div className="field">
                    <label htmlFor="cat-budget">Presupuesto mensual (€)</label>
                    <input
                      id="cat-budget"
                      type="text"
                      inputMode="decimal"
                      value={form.monthly_budget}
                      onChange={(e) =>
                        setForm({ ...form, monthly_budget: e.target.value })
                      }
                      placeholder="0.00"
                    />
                  </div>
                )}
              </div>

              <div className="grid-2 compact-row">
                <div className="field">
                  <label htmlFor="cat-order">Orden</label>
                  <input
                    id="cat-order"
                    type="number"
                    min={1}
                    max={999}
                    value={form.order}
                    onChange={(e) => setForm({ ...form, order: e.target.value })}
                  />
                </div>
              </div>

              {showPhysicalCash && (
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.is_physical_envelope}
                    onChange={(e) =>
                      setForm({ ...form, is_physical_envelope: e.target.checked })
                    }
                  />
                  <span>Tiene sobre físico en efectivo</span>
                </label>
              )}

              <label className="checkbox-row">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                <span>Categoría activa (visible al registrar)</span>
              </label>

              {formError && <p className="error-text">{formError}</p>}

              <div className="modal-actions">
                <button type="submit" className="btn-primary" disabled={saving}>
                  {saving ? "Guardando..." : "Guardar categoría"}
                </button>
              </div>
            </form>
          </div>
        </dialog>
      )}

      <section className="card">
        {loading && categories.length === 0 ? (
          <p className="muted">Cargando categorías...</p>
        ) : categories.length === 0 ? (
          <p className="muted">No hay categorías configuradas.</p>
        ) : (
          <ul className="movement-list">
            {categories.map((cat) => (
              <li
                key={cat.name}
                className={`category-row ${cat.active ? "" : "inactive"}`}
              >
                <div className="movement-main">
                  <div className="envelope-title-wrap">
                    <span className="movement-concept">{cat.name}</span>
                    {showPhysicalCash && cat.is_physical_envelope && (
                      <span className="tag-physical">Sobre físico</span>
                    )}
                    {!cat.active && (
                      <span className="tag-inactive">Inactiva</span>
                    )}
                  </div>
                  <span className="movement-meta">
                    Tipo: {cat.applicable_type} · Orden #{cat.order}
                    {cat.applicable_type === "gasto" &&
                    Number(cat.monthly_budget) > 0
                      ? ` · Presupuesto ${formatCurrency(cat.monthly_budget, currency)}`
                      : cat.applicable_type === "gasto"
                      ? " · Sin presupuesto"
                      : " · Hucha acumulada"}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn-secondary small"
                  onClick={() => openEdit(cat)}
                >
                  Editar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
