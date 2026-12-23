import { FormEvent, KeyboardEvent, useMemo, useState } from "react";
import type {
  ChecklistItem,
  NoteCreatePayload,
  NoteItem,
  NoteType,
} from "../types/finance";

interface Props {
  notes: NoteItem[];
  loading: boolean;
  hasError?: boolean;
  onCreateNote: (payload: NoteCreatePayload) => Promise<void>;
  onUpdateNote: (noteId: string, payload: NoteCreatePayload) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
}

function makeItemId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function noteTypeLabel(tipo: NoteType): string {
  if (tipo === "compra") return "Compra";
  if (tipo === "tareas") return "Tareas";
  return "Nota";
}

function toPayload(note: NoteItem): NoteCreatePayload {
  return {
    tipo: note.tipo,
    titulo: note.titulo,
    contenido: note.contenido,
    items: note.items,
    fijada: note.fijada,
  };
}

export function NotesPanel({
  notes,
  loading,
  hasError = false,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
}: Props) {
  const [filterType, setFilterType] = useState<"all" | NoteType>("all");
  const [isCreating, setIsCreating] = useState<boolean>(false);
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);

  const [tipo, setTipo] = useState<NoteType>("compra");
  const [titulo, setTitulo] = useState<string>("");
  const [contenido, setContenido] = useState<string>("");
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [newItemText, setNewItemText] = useState<string>("");
  const [fijada, setFijada] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [quickAddByNote, setQuickAddByNote] = useState<Record<string, string>>(
    {}
  );
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyNoteId, setBusyNoteId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const showForm = isCreating || editingNoteId !== null;

  const visibleNotes = useMemo(() => {
    if (filterType === "all") return notes;
    return notes.filter((n) => n.tipo === filterType);
  }, [notes, filterType]);

  function openCreate() {
    setEditingNoteId(null);
    setIsCreating(true);
    setTipo(filterType === "all" ? "compra" : filterType);
    setTitulo("");
    setContenido("");
    setItems([]);
    setNewItemText("");
    setFijada(false);
    setFormError(null);
  }

  function openEdit(note: NoteItem) {
    setIsCreating(false);
    setEditingNoteId(note.id);
    setTipo(note.tipo);
    setTitulo(note.titulo);
    setContenido(note.contenido);
    setItems(note.items.map((item) => ({ ...item })));
    setNewItemText("");
    setFijada(note.fijada);
    setFormError(null);
  }

  function closeForm() {
    setIsCreating(false);
    setEditingNoteId(null);
    setFormError(null);
  }

  function appendDraftItem() {
    const clean = newItemText.trim();
    if (!clean) return;
    setItems((prev) => [
      ...prev,
      { id: makeItemId(), text: clean, done: false },
    ]);
    setNewItemText("");
  }

  function handleDraftKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      appendDraftItem();
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setFormError(null);

    const cleanTitle = titulo.trim();
    if (!cleanTitle) {
      setFormError("Escribe un título para la nota o lista.");
      return;
    }

    const pendingItem = newItemText.trim();
    const finalItems =
      tipo === "nota"
        ? []
        : [
            ...items.filter((it) => it.text.trim() !== ""),
            ...(pendingItem
              ? [{ id: makeItemId(), text: pendingItem, done: false }]
              : []),
          ];

    const payload: NoteCreatePayload = {
      tipo,
      titulo: cleanTitle,
      contenido: tipo === "nota" ? contenido.trim() : "",
      items: finalItems.map((it) => ({ ...it, text: it.text.trim() })),
      fijada,
    };

    setSaving(true);
    try {
      if (isCreating) {
        await onCreateNote(payload);
      } else if (editingNoteId) {
        await onUpdateNote(editingNoteId, payload);
      }
      closeForm();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Error al guardar");
    } finally {
      setSaving(false);
    }
  }

  async function mutateNote(noteId: string, payload: NoteCreatePayload) {
    setListError(null);
    setBusyNoteId(noteId);
    try {
      await onUpdateNote(noteId, payload);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Error actualizando la nota"
      );
    } finally {
      setBusyNoteId(null);
    }
  }

  async function handleTogglePin(note: NoteItem) {
    await mutateNote(note.id, { ...toPayload(note), fijada: !note.fijada });
  }

  async function handleToggleChecklistItem(note: NoteItem, itemId: string) {
    const nextItems = note.items.map((item) =>
      item.id === itemId ? { ...item, done: !item.done } : item
    );
    await mutateNote(note.id, { ...toPayload(note), items: nextItems });
  }

  async function handleClearChecked(note: NoteItem) {
    const nextItems = note.items.filter((item) => !item.done);
    await mutateNote(note.id, { ...toPayload(note), items: nextItems });
  }

  async function handleQuickAddItem(note: NoteItem) {
    const text = (quickAddByNote[note.id] || "").trim();
    if (!text) return;
    const nextItems: ChecklistItem[] = [
      ...note.items,
      { id: makeItemId(), text, done: false },
    ];
    setQuickAddByNote((prev) => ({ ...prev, [note.id]: "" }));
    await mutateNote(note.id, { ...toPayload(note), items: nextItems });
  }

  async function handleConfirmDelete(noteId: string) {
    setListError(null);
    setBusyNoteId(noteId);
    try {
      await onDeleteNote(noteId);
      setConfirmDeleteId(null);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Error eliminando la nota"
      );
    } finally {
      setBusyNoteId(null);
    }
  }

  return (
    <div className="panel-stack">
      <section className="card">
        <div className="panel-header-row">
          <div>
            <h2 className="section-title no-margin">Notas y listas</h2>
            <p className="muted small no-margin">
              Notas rápidas, tareas y lista de la compra en tu hoja.
            </p>
          </div>
          {!showForm && (
            <button
              type="button"
              className="btn-mint"
              onClick={openCreate}
            >
              + Nueva
            </button>
          )}
        </div>

        <div className="notes-filter-row" role="group" aria-label="Filtrar notas">
          {(
            [
              { id: "all", label: "Todas" },
              { id: "nota", label: "Notas" },
              { id: "tareas", label: "Tareas" },
              { id: "compra", label: "Compra" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              className={`shortcut-chip ${filterType === f.id ? "active" : ""}`}
              onClick={() => setFilterType(f.id)}
            >
              {f.label}
            </button>
          ))}
        </div>

        {showForm && (
          <form className="category-editor" onSubmit={handleSubmit} noValidate>
            <div className="panel-header-row">
              <strong>
                {isCreating ? "Nueva nota / lista" : "Editando nota"}
              </strong>
              <button
                type="button"
                className="btn-link"
                onClick={closeForm}
                disabled={saving}
              >
                Cancelar
              </button>
            </div>

            <div className="segmented-control cols-3" role="group" aria-label="Tipo">
              {(["nota", "tareas", "compra"] as NoteType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`seg-btn ${tipo === t ? "active" : ""}`}
                  onClick={() => setTipo(t)}
                >
                  {noteTypeLabel(t)}
                </button>
              ))}
            </div>

            <div className="field">
              <label htmlFor="note-title">Título</label>
              <input
                id="note-title"
                type="text"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                placeholder={
                  tipo === "compra"
                    ? "Ej. Compra Mercadona"
                    : tipo === "tareas"
                      ? "Ej. Tareas del finde"
                      : "Ej. Teléfonos / Recordatorio"
                }
              />
            </div>

            {tipo === "nota" ? (
              <div className="field">
                <label htmlFor="note-content">Contenido</label>
                <textarea
                  id="note-content"
                  rows={4}
                  value={contenido}
                  onChange={(e) => setContenido(e.target.value)}
                  placeholder="Escribe aquí tu nota..."
                />
              </div>
            ) : (
              <div className="field">
                <label htmlFor="note-new-item">Elementos de la lista</label>
                {items.length > 0 && (
                  <ul className="draft-checklist">
                    {items.map((item) => (
                      <li key={item.id} className="draft-checklist-row">
                        <input
                          type="checkbox"
                          checked={item.done}
                          aria-label={`Marcar "${item.text || "elemento"}"`}
                          onChange={() =>
                            setItems((prev) =>
                              prev.map((it) =>
                                it.id === item.id
                                  ? { ...it, done: !it.done }
                                  : it
                              )
                            )
                          }
                        />
                        <input
                          type="text"
                          value={item.text}
                          aria-label="Texto del elemento"
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((it) =>
                                it.id === item.id
                                  ? { ...it, text: e.target.value }
                                  : it
                              )
                            )
                          }
                        />
                        <button
                          type="button"
                          className="btn-ghost small"
                          onClick={() =>
                            setItems((prev) =>
                              prev.filter((it) => it.id !== item.id)
                            )
                          }
                          aria-label="Quitar elemento"
                        >
                          ✕
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="note-quick-add">
                  <input
                    id="note-new-item"
                    type="text"
                    value={newItemText}
                    onChange={(e) => setNewItemText(e.target.value)}
                    onKeyDown={handleDraftKeyDown}
                    placeholder="Añadir elemento..."
                  />
                  <button
                    type="button"
                    className="btn-secondary small"
                    onClick={appendDraftItem}
                  >
                    Añadir
                  </button>
                </div>
              </div>
            )}

            <label className="checkbox-row">
              <input
                type="checkbox"
                checked={fijada}
                onChange={(e) => setFijada(e.target.checked)}
              />
              <span>Fijar arriba</span>
            </label>

            {formError && <p className="error-text">{formError}</p>}

            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? "Guardando..." : "Guardar"}
            </button>
          </form>
        )}
      </section>

      {listError && <div className="error-banner">{listError}</div>}

      {loading && notes.length === 0 ? (
        <section className="card">
          <p className="muted">Cargando notas...</p>
        </section>
      ) : visibleNotes.length === 0 ? (
        <section className="card">
          <p className="muted no-margin">
            {hasError && notes.length === 0 ? (
              "No se pudieron cargar las notas. Pulsa Actualizar para reintentar."
            ) : (
              <>
                No hay elementos aquí todavía. Pulsa <strong>+ Nueva</strong> para crear uno.
              </>
            )}
          </p>
        </section>
      ) : (
        visibleNotes.map((note) => {
          const isBusy = busyNoteId === note.id;
          const orderedItems = [
            ...note.items.filter((it) => !it.done),
            ...note.items.filter((it) => it.done),
          ];
          const doneCount = note.items.filter((it) => it.done).length;

          return (
            <article
              key={note.id}
              className={`card note-card ${note.fijada ? "pinned" : ""}`}
            >
              <div className="note-card-header">
                <div className="envelope-title-wrap">
                  <span className={`note-type-pill type-${note.tipo}`}>
                    {noteTypeLabel(note.tipo)}
                  </span>
                  {note.fijada && <span className="tag-physical">Fijada</span>}
                </div>
                <div className="note-card-actions">
                  <button
                    type="button"
                    className="btn-link"
                    disabled={isBusy}
                    onClick={() => void handleTogglePin(note)}
                  >
                    {note.fijada ? "Desfijar" : "Fijar"}
                  </button>
                  <button
                    type="button"
                    className="btn-link"
                    disabled={isBusy}
                    onClick={() => openEdit(note)}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    className="btn-ghost small"
                    disabled={isBusy}
                    onClick={() =>
                      setConfirmDeleteId((prev) =>
                        prev === note.id ? null : note.id
                      )
                    }
                  >
                    Borrar
                  </button>
                </div>
              </div>

              <h3 className="note-title">{note.titulo}</h3>

              {note.tipo === "nota" ? (
                <p className="note-body">
                  {note.contenido || (
                    <span className="muted">Sin texto adicional.</span>
                  )}
                </p>
              ) : (
                <>
                  {note.items.length > 0 && (
                    <div className="note-list-meta">
                      <span className="muted small">
                        {note.items.length - doneCount} pendientes · {doneCount}{" "}
                        marcados
                      </span>
                      {doneCount > 0 && (
                        <button
                          type="button"
                          className="btn-link"
                          disabled={isBusy}
                          onClick={() => void handleClearChecked(note)}
                        >
                          Limpiar marcados
                        </button>
                      )}
                    </div>
                  )}

                  {orderedItems.length > 0 && (
                    <ul className="checklist">
                      {orderedItems.map((item) => (
                        <li key={item.id}>
                          <label
                            className={`checklist-row ${item.done ? "done" : ""}`}
                          >
                            <input
                              type="checkbox"
                              checked={item.done}
                              disabled={isBusy}
                              onChange={() =>
                                void handleToggleChecklistItem(note, item.id)
                              }
                            />
                            <span>{item.text}</span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}

                  <form
                    className="note-quick-add"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleQuickAddItem(note);
                    }}
                  >
                    <input
                      type="text"
                      value={quickAddByNote[note.id] || ""}
                      disabled={isBusy}
                      onChange={(e) =>
                        setQuickAddByNote((prev) => ({
                          ...prev,
                          [note.id]: e.target.value,
                        }))
                      }
                      placeholder="+ Añadir elemento rápido..."
                    />
                    <button
                      type="submit"
                      className="btn-mint"
                      disabled={
                        isBusy || !(quickAddByNote[note.id] || "").trim()
                      }
                    >
                      Añadir
                    </button>
                  </form>
                </>
              )}

              {confirmDeleteId === note.id && (
                <div className="confirm-delete-box note-confirm-delete">
                  <span className="small">¿Eliminar esta nota?</span>
                  <div className="grid-2">
                    <button
                      type="button"
                      className="btn-danger"
                      disabled={isBusy}
                      onClick={() => void handleConfirmDelete(note.id)}
                    >
                      Sí, borrar
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      disabled={isBusy}
                      onClick={() => setConfirmDeleteId(null)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}

              <div className="note-footer muted">
                Actualizado por {note.actualizado_por || "usuario"} ·{" "}
                {note.updated_at.slice(0, 10)}
              </div>
            </article>
          );
        })
      )}
    </div>
  );
}
