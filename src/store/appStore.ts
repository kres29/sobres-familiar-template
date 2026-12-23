import {
  appendCategoryRow,
  appendMovementRow,
  appendNoteRow,
  batchGetAll,
  batchRenameCategoryInMovements,
  deleteSheetRow,
  updateCategoryRow,
  updateMovementRow,
  updateNoteRow,
  type SheetWorkspaceSnapshot,
} from "../api/sheetsClient";
import {
  buildMovementFromCreate,
  buildMovementFromUpdate,
  calculateEnvelopeStatus,
  sortMovementsDesc,
} from "../domain/envelopes";
import { makeUuid } from "../domain/normalize";
import { buildDemoSeedData } from "../domain/presets";
import type {
  AppConfig,
  CategoryConfig,
  CategoryUpsertPayload,
  MovementCreatePayload,
  MovementCreatedResponse,
  MovementItem,
  NoteCreatePayload,
  NoteItem,
  PresetId,
} from "../types/finance";

export type AppMode = "demo" | "sheets";

export interface WorkspaceState {
  mode: AppMode;
  spreadsheetId: string | null;
  config: AppConfig;
  categories: CategoryConfig[];
  movements: MovementItem[];
  notes: NoteItem[];
  sheetMeta: Pick<
    SheetWorkspaceSnapshot,
    "sheetIds" | "movementRowById" | "categoryRowByKey" | "noteRowById"
  > | null;
}

export function sortNotesList(items: NoteItem[]): NoteItem[] {
  return [...items].sort((a, b) => {
    if (a.fijada !== b.fijada) return a.fijada ? -1 : 1;
    return `${b.updated_at}|${b.created_at}`.localeCompare(
      `${a.updated_at}|${a.created_at}`
    );
  });
}

export function createDemoWorkspace(presetId: PresetId): WorkspaceState {
  const seed = buildDemoSeedData(presetId);
  return {
    mode: "demo",
    spreadsheetId: null,
    config: seed.config,
    categories: seed.categories,
    movements: sortMovementsDesc(seed.movements),
    notes: sortNotesList(seed.notes),
    sheetMeta: null,
  };
}

export async function loadSheetsWorkspace(
  spreadsheetId: string
): Promise<WorkspaceState> {
  const snap = await batchGetAll(spreadsheetId);
  return {
    mode: "sheets",
    spreadsheetId,
    config: snap.config,
    categories: snap.categories,
    movements: sortMovementsDesc(snap.movements),
    notes: sortNotesList(snap.notes),
    sheetMeta: {
      sheetIds: snap.sheetIds,
      movementRowById: snap.movementRowById,
      categoryRowByKey: snap.categoryRowByKey,
      noteRowById: snap.noteRowById,
    },
  };
}

export async function createMovementAction(
  state: WorkspaceState,
  payload: MovementCreatePayload,
  userEmail: string
): Promise<{ nextState: WorkspaceState; result: MovementCreatedResponse }> {
  const movement = buildMovementFromCreate(payload, userEmail);
  if (state.mode === "sheets" && state.spreadsheetId) {
    await appendMovementRow(state.spreadsheetId, movement);
    const nextState = await loadSheetsWorkspace(state.spreadsheetId);
    const catCfg = nextState.categories.find(
      (c) => c.name.trim().toLowerCase() === movement.categoria.trim().toLowerCase()
    );
    const envelope = calculateEnvelopeStatus(
      movement,
      catCfg,
      nextState.movements,
      nextState.categories,
      nextState.config.flags.usar_efectivo_fisico
    );
    return { nextState, result: { movement, envelope_status: envelope } };
  }

  const nextMovements = sortMovementsDesc([movement, ...state.movements]);
  const catCfg = state.categories.find(
    (c) => c.name.trim().toLowerCase() === movement.categoria.trim().toLowerCase()
  );
  const envelope = calculateEnvelopeStatus(
    movement,
    catCfg,
    nextMovements,
    state.categories,
    state.config.flags.usar_efectivo_fisico
  );
  return {
    nextState: { ...state, movements: nextMovements },
    result: { movement, envelope_status: envelope },
  };
}

export async function updateMovementAction(
  state: WorkspaceState,
  movementId: string,
  payload: MovementCreatePayload
): Promise<{ nextState: WorkspaceState; result: MovementCreatedResponse }> {
  const existing = state.movements.find((m) => m.id === movementId);
  if (!existing) throw new Error("No se encontró el movimiento.");
  const catCfg = state.categories.find(
    (c) => c.name.trim().toLowerCase() === payload.categoria.trim().toLowerCase()
  );
  const updated = buildMovementFromUpdate(existing, payload, catCfg);

  if (state.mode === "sheets" && state.spreadsheetId) {
    const rowNumber = state.sheetMeta?.movementRowById.get(movementId);
    if (!rowNumber) throw new Error("No se encontró la fila del movimiento.");
    await updateMovementRow(state.spreadsheetId, rowNumber, updated);
    const nextState = await loadSheetsWorkspace(state.spreadsheetId);
    const envelope = calculateEnvelopeStatus(
      updated,
      catCfg,
      nextState.movements,
      nextState.categories,
      nextState.config.flags.usar_efectivo_fisico
    );
    return {
      nextState,
      result: { movement: updated, envelope_status: envelope },
    };
  }

  const nextMovements = sortMovementsDesc(
    state.movements.map((m) => (m.id === movementId ? updated : m))
  );
  const envelope = calculateEnvelopeStatus(
    updated,
    catCfg,
    nextMovements,
    state.categories,
    state.config.flags.usar_efectivo_fisico
  );
  return {
    nextState: { ...state, movements: nextMovements },
    result: { movement: updated, envelope_status: envelope },
  };
}

export async function deleteMovementAction(
  state: WorkspaceState,
  movementId: string
): Promise<WorkspaceState> {
  if (state.mode === "sheets" && state.spreadsheetId) {
    const rowNumber = state.sheetMeta?.movementRowById.get(movementId);
    const sheetId = state.sheetMeta?.sheetIds["Movimientos"];
    if (rowNumber === undefined || sheetId === undefined) {
      throw new Error("No se encontró la fila para borrar en Google Sheets.");
    }
    await deleteSheetRow(state.spreadsheetId, sheetId, rowNumber);
    return loadSheetsWorkspace(state.spreadsheetId);
  }
  return {
    ...state,
    movements: state.movements.filter((m) => m.id !== movementId),
  };
}

export async function markAdjustedAction(
  state: WorkspaceState,
  movementId: string
): Promise<WorkspaceState> {
  const existing = state.movements.find((m) => m.id === movementId);
  if (!existing) throw new Error("No se encontró el movimiento.");
  const updated: MovementItem = { ...existing, sobre_ajustado: true };

  if (state.mode === "sheets" && state.spreadsheetId) {
    const rowNumber = state.sheetMeta?.movementRowById.get(movementId);
    if (!rowNumber) throw new Error("No se encontró la fila del movimiento.");
    await updateMovementRow(state.spreadsheetId, rowNumber, updated);
    return loadSheetsWorkspace(state.spreadsheetId);
  }

  return {
    ...state,
    movements: state.movements.map((m) => (m.id === movementId ? updated : m)),
  };
}

export async function createCategoryAction(
  state: WorkspaceState,
  payload: CategoryUpsertPayload
): Promise<WorkspaceState> {
  const category: CategoryConfig = {
    name: payload.name.trim(),
    applicable_type: payload.applicable_type,
    monthly_budget:
      payload.applicable_type === "ahorro"
        ? "0.00"
        : payload.monthly_budget.toFixed(2),
    is_physical_envelope: payload.is_physical_envelope,
    active: payload.active,
    order: payload.order,
  };

  if (state.mode === "sheets" && state.spreadsheetId) {
    await appendCategoryRow(state.spreadsheetId, category);
    return loadSheetsWorkspace(state.spreadsheetId);
  }

  return {
    ...state,
    categories: [...state.categories, category].sort((a, b) => a.order - b.order),
  };
}

export async function updateCategoryAction(
  state: WorkspaceState,
  originalName: string,
  payload: CategoryUpsertPayload
): Promise<WorkspaceState> {
  const newName = payload.name.trim();
  const updated: CategoryConfig = {
    name: newName,
    applicable_type: payload.applicable_type,
    monthly_budget:
      payload.applicable_type === "ahorro"
        ? "0.00"
        : payload.monthly_budget.toFixed(2),
    is_physical_envelope: payload.is_physical_envelope,
    active: payload.active,
    order: payload.order,
  };
  const oldKey = originalName.trim().toLowerCase();
  const renamed = oldKey !== newName.toLowerCase();

  if (state.mode === "sheets" && state.spreadsheetId) {
    const rowNumber = state.sheetMeta?.categoryRowByKey.get(oldKey);
    if (!rowNumber) throw new Error("No se encontró la fila de la categoría.");
    await updateCategoryRow(state.spreadsheetId, rowNumber, updated);

    if (renamed && state.sheetMeta) {
      const rowsToUpdate: number[] = [];
      for (const m of state.movements) {
        if (m.categoria.trim().toLowerCase() === oldKey) {
          const movRow = state.sheetMeta.movementRowById.get(m.id);
          if (movRow !== undefined) rowsToUpdate.push(movRow);
        }
      }
      await batchRenameCategoryInMovements(
        state.spreadsheetId,
        rowsToUpdate,
        newName
      );
    }
    return loadSheetsWorkspace(state.spreadsheetId);
  }

  const nextCategories = state.categories
    .map((c) => (c.name.trim().toLowerCase() === oldKey ? updated : c))
    .sort((a, b) => a.order - b.order);
  const nextMovements = renamed
    ? state.movements.map((m) =>
        m.categoria.trim().toLowerCase() === oldKey
          ? { ...m, categoria: newName }
          : m
      )
    : state.movements;

  return {
    ...state,
    categories: nextCategories,
    movements: nextMovements,
  };
}

export async function createNoteAction(
  state: WorkspaceState,
  payload: NoteCreatePayload,
  actor: string
): Promise<WorkspaceState> {
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const note: NoteItem = {
    id: makeUuid(),
    created_at: now,
    updated_at: now,
    actualizado_por: actor,
    ...payload,
  };

  if (state.mode === "sheets" && state.spreadsheetId) {
    await appendNoteRow(state.spreadsheetId, note);
    return loadSheetsWorkspace(state.spreadsheetId);
  }

  return {
    ...state,
    notes: sortNotesList([note, ...state.notes]),
  };
}

export async function updateNoteAction(
  state: WorkspaceState,
  noteId: string,
  payload: NoteCreatePayload,
  actor: string
): Promise<WorkspaceState> {
  const existing = state.notes.find((n) => n.id === noteId);
  if (!existing) throw new Error("No se encontró la nota.");
  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const updated: NoteItem = {
    ...existing,
    ...payload,
    updated_at: now,
    actualizado_por: actor,
  };

  if (state.mode === "sheets" && state.spreadsheetId) {
    const rowNumber = state.sheetMeta?.noteRowById.get(noteId);
    if (!rowNumber) throw new Error("No se encontró la fila de la nota.");
    await updateNoteRow(state.spreadsheetId, rowNumber, updated);
    return loadSheetsWorkspace(state.spreadsheetId);
  }

  return {
    ...state,
    notes: sortNotesList(
      state.notes.map((n) => (n.id === noteId ? updated : n))
    ),
  };
}

export async function deleteNoteAction(
  state: WorkspaceState,
  noteId: string
): Promise<WorkspaceState> {
  if (state.mode === "sheets" && state.spreadsheetId) {
    const rowNumber = state.sheetMeta?.noteRowById.get(noteId);
    const sheetId = state.sheetMeta?.sheetIds["Notas"];
    if (rowNumber === undefined || sheetId === undefined) {
      throw new Error("No se encontró la fila de la nota.");
    }
    await deleteSheetRow(state.spreadsheetId, sheetId, rowNumber);
    return loadSheetsWorkspace(state.spreadsheetId);
  }

  return {
    ...state,
    notes: state.notes.filter((n) => n.id !== noteId),
  };
}
