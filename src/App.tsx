import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AuthExpiredError,
  clearAccessToken,
  fetchGoogleUserProfile,
  isGoogleAuthConfigured,
  isTokenExpiringSoon,
  requestGoogleAccessToken,
} from "./api/googleAuth";
import {
  clearStoredSpreadsheetId,
  findExistingSpreadsheet,
  provisionSpreadsheet,
} from "./api/sheetProvisioner";
import { CategoriesManager } from "./components/CategoriesManager";
import { EnvelopeFeedbackCard } from "./components/EnvelopeFeedbackCard";
import { EnvelopesPanel } from "./components/EnvelopesPanel";
import { MovementEditModal } from "./components/MovementEditModal";
import { MovementForm } from "./components/MovementForm";
import {
  DEFAULT_HISTORY_FILTERS,
  MovementsHistory,
} from "./components/MovementsHistory";
import { NotesPanel } from "./components/NotesPanel";
import { OnboardingView } from "./components/OnboardingView";
import { RecentMovementsList } from "./components/RecentMovementsList";
import {
  calculateCycleEnvelopes,
  calculatePendingAdjustments,
  calculateSavingsJars,
} from "./domain/envelopes";
import {
  createCategoryAction,
  createDemoWorkspace,
  createMovementAction,
  createNoteAction,
  deleteMovementAction,
  deleteNoteAction,
  loadSheetsWorkspace,
  markAdjustedAction,
  updateCategoryAction,
  updateMovementAction,
  updateNoteAction,
  type WorkspaceState,
} from "./store/appStore";
import type {
  AuthUser,
  CategoryUpsertPayload,
  EnvelopeStatus,
  HistoryFilters,
  MovementCreatePayload,
  MovementItem,
  NoteCreatePayload,
  PresetId,
} from "./types/finance";
import { currentCycleIso } from "./utils/format";

type AppTab = "registrar" | "historial" | "sobres" | "notas" | "categorias";

const TAB_TITLES: Record<AppTab, string> = {
  registrar: "Registrar",
  historial: "Historial",
  sobres: "Sobres",
  notas: "Notas",
  categorias: "Categorías",
};

const VALID_TABS: AppTab[] = [
  "registrar",
  "historial",
  "sobres",
  "notas",
  "categorias",
];

function TabIcon({ tab }: { tab: AppTab }) {
  switch (tab) {
    case "registrar":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    case "historial":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
          <path d="M12 7v5l3 2" />
        </svg>
      );
    case "sobres":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="6" width="18" height="13" rx="3" />
          <path d="M3 10h18" />
          <path d="M16 14.5h2" />
        </svg>
      );
    case "notas":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="4" y="4" width="16" height="16" rx="3" />
          <path d="M8.5 9.5h7M8.5 13.5h5M8.5 17h3" />
        </svg>
      );
    case "categorias":
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.8" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.8" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.8" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.8" />
        </svg>
      );
  }
}

function readTabFromHash(): AppTab {
  const raw = window.location.hash.replace(/^#/, "");
  if (VALID_TABS.includes(raw as AppTab)) {
    return raw as AppTab;
  }
  return "registrar";
}

function scrollToTopRespectingMotion() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
}

function hasDemoQueryParam(): boolean {
  try {
    return new URLSearchParams(window.location.search).get("demo") === "1";
  } catch {
    return false;
  }
}

function readDemoPresetParam(): PresetId {
  try {
    const raw = new URLSearchParams(window.location.search).get("preset");
    if (raw === "huchas" || raw === "pareja" || raw === "personal") return raw;
  } catch {
    // Ignorar.
  }
  return "personal";
}

export function App() {
  const [user, setUser] = useState<AuthUser | null>(() =>
    hasDemoQueryParam()
      ? { email: "demo@local", name: "Demo", person: "Yo" }
      : null
  );
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(() =>
    hasDemoQueryParam() ? createDemoWorkspace(readDemoPresetParam()) : null
  );
  const [needsOnboarding, setNeedsOnboarding] = useState<boolean>(false);
  const [showDemoPicker, setShowDemoPicker] = useState<boolean>(false);
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [tokenExpiredBanner, setTokenExpiredBanner] = useState<boolean>(false);

  const [activeTab, setActiveTabState] = useState<AppTab>(readTabFromHash);
  const [selectedCycle, setSelectedCycle] = useState<string>(currentCycleIso);
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [lastCreated, setLastCreated] = useState<{
    movement: MovementItem;
    envelope: EnvelopeStatus | null;
  } | null>(null);
  const [editingMovement, setEditingMovement] = useState<MovementItem | null>(
    null
  );
  const [historyFilters, setHistoryFilters] = useState<HistoryFilters>(
    DEFAULT_HISTORY_FILTERS
  );
  const [confirmSwitchSheet, setConfirmSwitchSheet] = useState<boolean>(false);

  const googleConfigured = isGoogleAuthConfigured();

  const setActiveTab = useCallback((nextTab: AppTab) => {
    setActiveTabState(nextTab);
    const nextHash = `#${nextTab}`;
    if (window.location.hash !== nextHash) {
      window.history.pushState(null, "", nextHash);
    }
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const raw = window.location.hash.replace(/^#/, "");
      if (VALID_TABS.includes(raw as AppTab)) {
        setActiveTabState(raw as AppTab);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Si se desactiva la pestaña Notas vía feature flag, volver a Registrar.
  useEffect(() => {
    if (workspace && !workspace.config.flags.usar_notas && activeTab === "notas") {
      setActiveTab("registrar");
    }
  }, [workspace, activeTab, setActiveTab]);

  // Avisar proactivamente cuando el token OAuth esté por caducar (~1 h).
  useEffect(() => {
    if (!workspace || workspace.mode !== "sheets") return;
    const timer = window.setInterval(() => {
      if (isTokenExpiringSoon(90_000)) {
        setTokenExpiredBanner(true);
      }
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [workspace]);

  const handleApiError = useCallback((err: unknown, fallbackMsg: string) => {
    if (err instanceof AuthExpiredError) {
      setTokenExpiredBanner(true);
      setGlobalError(null);
      return;
    }
    setGlobalError(err instanceof Error ? err.message : fallbackMsg);
  }, []);

  const refreshWorkspace = useCallback(async () => {
    if (!workspace || workspace.mode !== "sheets" || !workspace.spreadsheetId) {
      return;
    }
    setLoadingData(true);
    setGlobalError(null);
    try {
      const next = await loadSheetsWorkspace(workspace.spreadsheetId);
      setWorkspace(next);
      setTokenExpiredBanner(false);
    } catch (err) {
      handleApiError(err, "Error actualizando datos de Google Sheets");
    } finally {
      setLoadingData(false);
    }
  }, [workspace, handleApiError]);

  async function handleGoogleLogin() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const token = await requestGoogleAccessToken("");
      const profile = await fetchGoogleUserProfile(token);
      setUser(profile);
      setTokenExpiredBanner(false);

      const existingId = await findExistingSpreadsheet();
      if (existingId) {
        const ws = await loadSheetsWorkspace(existingId);
        setWorkspace(ws);
        setNeedsOnboarding(false);
      } else {
        setNeedsOnboarding(true);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "No se pudo completar el acceso con Google."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleReconnectGoogle() {
    setAuthLoading(true);
    setAuthError(null);
    try {
      await requestGoogleAccessToken("");
      setTokenExpiredBanner(false);
      if (workspace?.mode === "sheets" && workspace.spreadsheetId) {
        const next = await loadSheetsWorkspace(workspace.spreadsheetId);
        setWorkspace(next);
      }
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : "No se pudo renovar la sesión con Google."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSelectPreset(presetId: PresetId) {
    if (showDemoPicker || (!user && !needsOnboarding)) {
      const demoWs = createDemoWorkspace(presetId);
      setUser({ email: "demo@local", name: "Demo", person: demoWs.config.partner_names[0] });
      setWorkspace(demoWs);
      setShowDemoPicker(false);
      setNeedsOnboarding(false);
      setLastCreated(null);
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    try {
      const spreadsheetId = await provisionSpreadsheet(presetId);
      const ws = await loadSheetsWorkspace(spreadsheetId);
      setWorkspace(ws);
      setNeedsOnboarding(false);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "No se pudo crear la hoja en tu Google Drive."
      );
    } finally {
      setAuthLoading(false);
    }
  }

  function handleLogout() {
    clearAccessToken();
    setUser(null);
    setWorkspace(null);
    setNeedsOnboarding(false);
    setShowDemoPicker(false);
    setTokenExpiredBanner(false);
    setGlobalError(null);
    setLastCreated(null);
    setEditingMovement(null);
    setHistoryFilters(DEFAULT_HISTORY_FILTERS);
    // Conservamos spreadsheetId para el próximo login; si es demo, limpiamos ?demo=1.
    if (hasDemoQueryParam()) {
      window.history.replaceState(null, "", window.location.pathname);
    }
  }

  function handleSwitchSheet() {
    clearStoredSpreadsheetId();
    setConfirmSwitchSheet(false);
    setWorkspace(null);
    setNeedsOnboarding(true);
  }

  const activeCategories = useMemo(
    () => (workspace ? workspace.categories.filter((c) => c.active) : []),
    [workspace]
  );

  const envelopesSummary = useMemo(
    () =>
      workspace
        ? calculateCycleEnvelopes(
            selectedCycle,
            workspace.categories,
            workspace.movements
          )
        : null,
    [workspace, selectedCycle]
  );

  const savingsJars = useMemo(
    () =>
      workspace
        ? calculateSavingsJars(workspace.categories, workspace.movements)
        : null,
    [workspace]
  );

  const pendingAdjustments = useMemo(
    () =>
      workspace
        ? calculatePendingAdjustments(
            workspace.categories,
            workspace.movements,
            workspace.config.flags.usar_efectivo_fisico
          )
        : [],
    [workspace]
  );

  const visibleTabs = useMemo<AppTab[]>(() => {
    const showNotes = workspace?.config.flags.usar_notas ?? true;
    return VALID_TABS.filter((t) => t !== "notas" || showNotes);
  }, [workspace]);

  function openCategoryHistory(
    category: string,
    cycle: string,
    tipo: HistoryFilters["tipo"]
  ) {
    setHistoryFilters({
      ...DEFAULT_HISTORY_FILTERS,
      category,
      cycle,
      tipo,
    });
    setActiveTab("historial");
    scrollToTopRespectingMotion();
  }

  async function handleCreateMovement(payload: MovementCreatePayload) {
    if (!workspace || !user) return;
    setSubmitting(true);
    setGlobalError(null);
    try {
      const { nextState, result } = await createMovementAction(
        workspace,
        payload,
        user.email
      );
      setWorkspace(nextState);
      setLastCreated({
        movement: result.movement,
        envelope: result.envelope_status,
      });
    } catch (err) {
      handleApiError(err, "Error guardando movimiento");
      throw err;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateMovement(
    movementId: string,
    payload: MovementCreatePayload
  ) {
    if (!workspace) return;
    try {
      const { nextState, result } = await updateMovementAction(
        workspace,
        movementId,
        payload
      );
      setWorkspace(nextState);
      setLastCreated((prev) =>
        prev && prev.movement.id === movementId
          ? { movement: result.movement, envelope: result.envelope_status }
          : prev
      );
    } catch (err) {
      handleApiError(err, "Error actualizando movimiento");
      throw err;
    }
  }

  async function handleDeleteMovement(movementId: string) {
    if (!workspace) return;
    try {
      const nextState = await deleteMovementAction(workspace, movementId);
      setWorkspace(nextState);
      setLastCreated((prev) =>
        prev && prev.movement.id === movementId ? null : prev
      );
    } catch (err) {
      handleApiError(err, "Error eliminando movimiento");
      throw err;
    }
  }

  async function handleMarkAdjusted(movementId: string) {
    if (!workspace) return;
    try {
      const nextState = await markAdjustedAction(workspace, movementId);
      setWorkspace(nextState);
    } catch (err) {
      handleApiError(err, "Error marcando retirada");
      throw err;
    }
  }

  async function handleCreateCategory(payload: CategoryUpsertPayload) {
    if (!workspace) return;
    try {
      const nextState = await createCategoryAction(workspace, payload);
      setWorkspace(nextState);
    } catch (err) {
      handleApiError(err, "Error creando categoría");
      throw err;
    }
  }

  async function handleUpdateCategory(
    originalName: string,
    payload: CategoryUpsertPayload
  ) {
    if (!workspace) return;
    try {
      const nextState = await updateCategoryAction(
        workspace,
        originalName,
        payload
      );
      setWorkspace(nextState);
    } catch (err) {
      handleApiError(err, "Error actualizando categoría");
      throw err;
    }
  }

  async function handleCreateNote(payload: NoteCreatePayload) {
    if (!workspace || !user) return;
    const actor = workspace.config.flags.modo_pareja
      ? workspace.config.partner_names[0]
      : user.name || "Yo";
    try {
      const nextState = await createNoteAction(workspace, payload, actor);
      setWorkspace(nextState);
    } catch (err) {
      handleApiError(err, "Error creando nota");
      throw err;
    }
  }

  async function handleUpdateNote(noteId: string, payload: NoteCreatePayload) {
    if (!workspace || !user) return;
    const actor = workspace.config.flags.modo_pareja
      ? workspace.config.partner_names[0]
      : user.name || "Yo";
    try {
      const nextState = await updateNoteAction(
        workspace,
        noteId,
        payload,
        actor
      );
      setWorkspace(nextState);
    } catch (err) {
      handleApiError(err, "Error actualizando nota");
      throw err;
    }
  }

  async function handleDeleteNote(noteId: string) {
    if (!workspace) return;
    try {
      const nextState = await deleteNoteAction(workspace, noteId);
      setWorkspace(nextState);
    } catch (err) {
      handleApiError(err, "Error eliminando nota");
      throw err;
    }
  }

  if (showDemoPicker || (needsOnboarding && !workspace)) {
    return (
      <OnboardingView
        isDemo={showDemoPicker}
        creating={authLoading}
        error={authError}
        onSelectPreset={handleSelectPreset}
        onCancel={() => {
          setShowDemoPicker(false);
          setNeedsOnboarding(false);
          setAuthError(null);
        }}
      />
    );
  }

  if (!user || !workspace) {
    return (
      <main className="app-shell login-shell">
        <div className="card login-card">
          <div className="brand-pill">Sobres Personal</div>
          <h1>Tus sobres en tu propio Drive</h1>
          <p className="muted">
            Sin servidores ni suscripciones. La app crea un Google Sheet en tu
            cuenta y solo accede a esa hoja para que únicamente tú veas tus datos.
          </p>

          <div className="login-btn-wrap">
            <button
              type="button"
              className="btn-google"
              onClick={() => void handleGoogleLogin()}
              disabled={authLoading || !googleConfigured}
            >
              <svg
                className="google-g-icon"
                viewBox="0 0 24 24"
                aria-hidden="true"
              >
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>
                {authLoading ? "Conectando..." : "Continuar con Google"}
              </span>
            </button>

            <button
              type="button"
              className="btn-secondary demo-entry-btn"
              onClick={() => {
                setAuthError(null);
                setShowDemoPicker(true);
              }}
              disabled={authLoading}
            >
              Probar modo demo (sin cuenta)
            </button>
          </div>

          {!googleConfigured && (
            <p className="hint center">
              Falta <code>VITE_GOOGLE_CLIENT_ID</code> en <code>.env</code>. Puedes
              explorar todo en modo demo ahora mismo.
            </p>
          )}
          {authError && <p className="error-text center">{authError}</p>}
        </div>
      </main>
    );
  }

  const { config } = workspace;
  const showCoupleMode = config.flags.modo_pareja;
  const showPhysicalCash = config.flags.usar_efectivo_fisico;
  const showNotes = config.flags.usar_notas;
  const currency = config.currency || "EUR";
  const defaultPerson = showCoupleMode ? config.partner_names[0] : "Yo";

  return (
    <>
      <main className="app-shell">
        <header className="top-bar">
          <div>
            <h1 className="app-title">{TAB_TITLES[activeTab]}</h1>
            <span className="app-subtitle">
              {workspace.mode === "demo"
                ? "Sobres Personal · Demo"
                : "Sobres Personal · Google Sheets"}
            </span>
          </div>
          <div className="top-actions">
            {workspace.mode === "demo" ? (
              <button
                type="button"
                className="btn-refresh-pill"
                onClick={() => setShowDemoPicker(true)}
              >
                Plantilla
              </button>
            ) : (
              <button
                type="button"
                className="btn-refresh-pill"
                onClick={() => void refreshWorkspace()}
                disabled={loadingData}
              >
                {loadingData ? "..." : "Actualizar"}
              </button>
            )}
            <button
              type="button"
              className="btn-icon-ghost"
              onClick={handleLogout}
              title="Salir"
              aria-label="Salir"
            >
              <svg
                width="17"
                height="17"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
            </button>
          </div>
        </header>

        {tokenExpiredBanner && workspace.mode === "sheets" && (
          <div className="reconnect-banner" role="alert">
            <span>Tu sesión de Google ha caducado.</span>
            <button
              type="button"
              className="btn-mint"
              onClick={() => void handleReconnectGoogle()}
              disabled={authLoading}
            >
              {authLoading ? "Reconectando..." : "Reconectar con Google"}
            </button>
          </div>
        )}

        {globalError && <div className="error-banner">{globalError}</div>}

        {activeTab === "registrar" && (
          <>
            {lastCreated && (
              <EnvelopeFeedbackCard
                movement={lastCreated.movement}
                envelope={lastCreated.envelope}
                currency={currency}
                showCoupleMode={showCoupleMode}
                onDismiss={() => setLastCreated(null)}
              />
            )}

            <MovementForm
              categories={activeCategories}
              paymentMethods={config.payment_methods}
              recentMovements={workspace.movements}
              currency={currency}
              defaultPerson={defaultPerson}
              partnerNames={config.partner_names}
              showCoupleMode={showCoupleMode}
              showPhysicalCash={showPhysicalCash}
              isSubmitting={submitting}
              onSubmit={handleCreateMovement}
            />

            <RecentMovementsList
              movements={workspace.movements.slice(0, 15)}
              currency={currency}
              hasError={Boolean(globalError)}
              showCoupleMode={showCoupleMode}
              showPhysicalCash={showPhysicalCash}
              onSelectMovement={setEditingMovement}
              onOpenHistory={() => {
                setHistoryFilters(DEFAULT_HISTORY_FILTERS);
                setActiveTab("historial");
              }}
            />
          </>
        )}

        {activeTab === "historial" && (
          <MovementsHistory
            movements={workspace.movements}
            currency={currency}
            loading={loadingData}
            hasError={Boolean(globalError)}
            partnerNames={config.partner_names}
            showCoupleMode={showCoupleMode}
            showPhysicalCash={showPhysicalCash}
            filters={historyFilters}
            onFiltersChange={setHistoryFilters}
            onSelectMovement={setEditingMovement}
          />
        )}

        {activeTab === "sobres" && (
          <EnvelopesPanel
            summary={envelopesSummary}
            savingsJars={savingsJars}
            pendingAdjustments={pendingAdjustments}
            cycle={selectedCycle}
            currency={currency}
            loading={loadingData}
            hasError={Boolean(globalError)}
            showCoupleMode={showCoupleMode}
            showPhysicalCash={showPhysicalCash}
            onCycleChange={setSelectedCycle}
            onEditCategories={() => setActiveTab("categorias")}
            onMarkAdjusted={handleMarkAdjusted}
            onSelectEnvelope={(category, cycle) =>
              openCategoryHistory(category, cycle, "gasto")
            }
            onSelectSavingsJar={(category) =>
              openCategoryHistory(category, "all", "all")
            }
          />
        )}

        {activeTab === "notas" && showNotes && (
          <NotesPanel
            notes={workspace.notes}
            loading={loadingData}
            hasError={Boolean(globalError)}
            onCreateNote={handleCreateNote}
            onUpdateNote={handleUpdateNote}
            onDeleteNote={handleDeleteNote}
          />
        )}

        {activeTab === "categorias" && (
          <>
            <CategoriesManager
              categories={workspace.categories}
              currency={currency}
              loading={loadingData}
              showPhysicalCash={showPhysicalCash}
              onCreateCategory={handleCreateCategory}
              onUpdateCategory={handleUpdateCategory}
            />

            <section className="card">
              <div className="panel-header-row">
                <div>
                  <h3 className="section-title no-margin">
                    Ajustes activos (Configuracion)
                  </h3>
                  <p className="muted small no-margin">
                    En tu Google Sheet puedes editar la pestaña{" "}
                    <code>Configuracion</code> para activar o desactivar opciones.
                  </p>
                </div>
                {workspace.mode === "sheets" && !confirmSwitchSheet && (
                  <button
                    type="button"
                    className="btn-link"
                    onClick={() => setConfirmSwitchSheet(true)}
                  >
                    Cambiar de hoja
                  </button>
                )}
              </div>
              <div className="flags-strip">
                <span className={`flag-pill ${showCoupleMode ? "on" : ""}`}>
                  Pareja: {showCoupleMode ? "Sí" : "No"}
                </span>
                <span className={`flag-pill ${showPhysicalCash ? "on" : ""}`}>
                  Efectivo físico: {showPhysicalCash ? "Sí" : "No"}
                </span>
                <span className={`flag-pill ${showNotes ? "on" : ""}`}>
                  Notas: {showNotes ? "Sí" : "No"}
                </span>
              </div>
              {workspace.mode === "sheets" && confirmSwitchSheet && (
                <div className="confirm-delete-box switch-sheet-confirm">
                  <span className="small">
                    Esto desvinculará la hoja actual en este navegador (no la borra de Drive) y abrirá el selector de plantilla.
                  </span>
                  <div className="grid-2">
                    <button
                      type="button"
                      className="btn-danger"
                      onClick={handleSwitchSheet}
                    >
                      Sí, cambiar
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      onClick={() => setConfirmSwitchSheet(false)}
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </section>
          </>
        )}

        {editingMovement && (
          <MovementEditModal
            movement={editingMovement}
            categories={
              workspace.categories.length > 0
                ? workspace.categories
                : activeCategories
            }
            paymentMethods={
              config.payment_methods.length > 0
                ? config.payment_methods
                : [editingMovement.medio_pago]
            }
            partnerNames={config.partner_names}
            showCoupleMode={showCoupleMode}
            showPhysicalCash={showPhysicalCash}
            onSave={handleUpdateMovement}
            onDelete={handleDeleteMovement}
            onClose={() => setEditingMovement(null)}
          />
        )}
      </main>

      <div className="bottom-nav-wrap">
        <nav className="bottom-nav" aria-label="Secciones">
          {visibleTabs.map((tab) => (
            <button
              key={tab}
              type="button"
              className={`bottom-nav-btn ${activeTab === tab ? "active" : ""}`}
              aria-current={activeTab === tab ? "page" : undefined}
              onClick={() => {
                setActiveTab(tab);
                window.scrollTo({ top: 0 });
              }}
            >
              <TabIcon tab={tab} />
              <span>{TAB_TITLES[tab]}</span>
              {tab === "sobres" &&
                showPhysicalCash &&
                pendingAdjustments.length > 0 && (
                  <span
                    className="nav-badge"
                    aria-label={`${pendingAdjustments.length} retiradas pendientes`}
                  >
                    {pendingAdjustments.length}
                  </span>
                )}
            </button>
          ))}
        </nav>
      </div>
    </>
  );
}
