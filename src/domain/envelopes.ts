import type {
  CategoryConfig,
  CycleEnvelopesSummary,
  EnvelopeStatus,
  MovementCreatePayload,
  MovementItem,
  PendingEnvelopeAdjustment,
  SavingsJarStatus,
  SavingsJarsSummary,
} from "../types/finance";
import { fromCents, makeUuid, normalizeText, toCents } from "./normalize";

export const CARD_ENVELOPE_CATEGORY_KEY = "tarjeta";
export const SHARED_CARD_PAYMENT_KEY = "tarjeta comun";

export function resolveCycle(fecha: string): string {
  return fecha.slice(0, 7);
}

export function buildMovementFromCreate(
  payload: MovementCreatePayload,
  userEmail: string,
  nowIso = new Date().toISOString()
): MovementItem {
  return {
    id: makeUuid(),
    created_at: nowIso.replace(/\.\d{3}Z$/, "Z"),
    ciclo: resolveCycle(payload.fecha),
    registrado_por_email: userEmail,
    sobre_ajustado: false,
    fecha: payload.fecha,
    tipo: payload.tipo,
    importe: Number(payload.importe.toFixed(2)),
    concepto: payload.concepto.trim(),
    categoria: payload.categoria.trim(),
    subcategoria: payload.subcategoria ?? null,
    pagado_por: payload.pagado_por.trim() || "yo",
    medio_pago: payload.medio_pago.trim(),
    adelantado_bolsillo: Boolean(payload.adelantado_bolsillo),
    notas: payload.notas?.trim() ? payload.notas.trim() : null,
  };
}

export function movementRequiresPhysicalWithdrawal(
  movement: MovementItem,
  categoryCfg: CategoryConfig | null | undefined,
  usePhysicalCash = true
): boolean {
  if (!usePhysicalCash) return false;
  if (movement.tipo !== "gasto" || !categoryCfg) return false;
  if (movement.categoria.trim().toLowerCase() === CARD_ENVELOPE_CATEGORY_KEY) {
    return false;
  }
  if (!categoryCfg.is_physical_envelope || movement.sobre_ajustado) {
    return false;
  }
  const isCash = movement.medio_pago.trim().toLowerCase() === "efectivo";
  return !isCash || movement.adelantado_bolsillo;
}

export function buildMovementFromUpdate(
  existing: MovementItem,
  payload: MovementCreatePayload,
  categoryCfg?: CategoryConfig | null
): MovementItem {
  const candidate: MovementItem = {
    id: existing.id,
    created_at: existing.created_at,
    ciclo: resolveCycle(payload.fecha),
    registrado_por_email: existing.registrado_por_email,
    sobre_ajustado: false,
    fecha: payload.fecha,
    tipo: payload.tipo,
    importe: Number(payload.importe.toFixed(2)),
    concepto: payload.concepto.trim(),
    categoria: payload.categoria.trim(),
    subcategoria: payload.subcategoria ?? null,
    pagado_por: payload.pagado_por.trim() || "yo",
    medio_pago: payload.medio_pago.trim(),
    adelantado_bolsillo: Boolean(payload.adelantado_bolsillo),
    notas: payload.notas?.trim() ? payload.notas.trim() : null,
  };

  let keepAdjusted = false;
  if (existing.sobre_ajustado) {
    const stillRequiresWithdrawal = categoryCfg
      ? movementRequiresPhysicalWithdrawal(candidate, categoryCfg, true)
      : payload.tipo === "gasto" &&
        payload.categoria.trim().toLowerCase() !== CARD_ENVELOPE_CATEGORY_KEY &&
        (payload.medio_pago.trim().toLowerCase() !== "efectivo" ||
          payload.adelantado_bolsillo);

    if (stillRequiresWithdrawal) {
      keepAdjusted =
        toCents(existing.importe) === toCents(payload.importe) &&
        existing.categoria.trim().toLowerCase() ===
          payload.categoria.trim().toLowerCase() &&
        existing.medio_pago.trim().toLowerCase() ===
          payload.medio_pago.trim().toLowerCase() &&
        Boolean(existing.adelantado_bolsillo) ===
          Boolean(payload.adelantado_bolsillo);
    }
  }

  return { ...candidate, sobre_ajustado: keepAdjusted };
}

function sumCategorySpentCents(
  movements: MovementItem[],
  categoryName: string,
  cycle: string
): number {
  const target = categoryName.trim().toLowerCase();
  let sum = 0;
  for (const m of movements) {
    if (
      m.tipo === "gasto" &&
      m.ciclo === cycle &&
      m.categoria.trim().toLowerCase() === target
    ) {
      sum += toCents(m.importe);
    }
  }
  return sum;
}

function calculateTarjetaCycleBudgetAndSpentCents(
  cycle: string,
  categories: CategoryConfig[],
  movements: MovementItem[],
  baseBudgetCents: number
): { budgetCents: number; spentCents: number } {
  const categoriesByKey = new Map(
    categories.map((c) => [c.name.trim().toLowerCase(), c])
  );
  let transferredUpToCycle = 0;
  let spentBeforeCycle = 0;
  let spentInCycle = 0;

  for (const m of movements) {
    if (m.tipo !== "gasto") continue;
    const catKey = m.categoria.trim().toLowerCase();
    const amount = toCents(m.importe);
    if (catKey === CARD_ENVELOPE_CATEGORY_KEY) {
      if (m.ciclo < cycle) spentBeforeCycle += amount;
      else if (m.ciclo === cycle) spentInCycle += amount;
      continue;
    }

    const srcCfg = categoriesByKey.get(catKey);
    if (
      m.ciclo <= cycle &&
      m.sobre_ajustado &&
      srcCfg?.is_physical_envelope &&
      normalizeText(m.medio_pago) === SHARED_CARD_PAYMENT_KEY
    ) {
      transferredUpToCycle += amount;
    }
  }

  return {
    budgetCents: baseBudgetCents + transferredUpToCycle - spentBeforeCycle,
    spentCents: spentInCycle,
  };
}

export function calculateEnvelopeStatus(
  movement: MovementItem,
  categoryCfg: CategoryConfig | null | undefined,
  allMovements: MovementItem[],
  allCategories?: CategoryConfig[],
  usePhysicalCash = true,
  currencySymbol = "€"
): EnvelopeStatus | null {
  if (movement.tipo !== "gasto" || !categoryCfg) return null;

  let budgetCents: number;
  let spentCents: number;

  if (categoryCfg.name.trim().toLowerCase() === CARD_ENVELOPE_CATEGORY_KEY) {
    const res = calculateTarjetaCycleBudgetAndSpentCents(
      movement.ciclo,
      allCategories && allCategories.length > 0 ? allCategories : [categoryCfg],
      allMovements,
      toCents(categoryCfg.monthly_budget)
    );
    budgetCents = res.budgetCents;
    spentCents = res.spentCents;
  } else {
    budgetCents = toCents(categoryCfg.monthly_budget);
    spentCents = sumCategorySpentCents(
      allMovements,
      categoryCfg.name,
      movement.ciclo
    );
  }

  const remainingCents = budgetCents - spentCents;
  const isCash = movement.medio_pago.trim().toLowerCase() === "efectivo";
  const needsPhysicalWithdrawal = movementRequiresPhysicalWithdrawal(
    movement,
    categoryCfg,
    usePhysicalCash
  );

  let actionMsg: string | null = null;
  if (needsPhysicalWithdrawal) {
    const amountStr = fromCents(toCents(movement.importe)).replace(".", ",");
    if (isCash && movement.adelantado_bolsillo) {
      actionMsg = `Pagado de tu bolsillo · Retira ${amountStr} ${currencySymbol} del sobre físico de ${categoryCfg.name}.`;
    } else {
      actionMsg = `Pagado con ${movement.medio_pago} · Retira ${amountStr} ${currencySymbol} del sobre físico de ${categoryCfg.name}.`;
    }
  }

  return {
    category: categoryCfg.name,
    cycle: movement.ciclo,
    monthly_budget: fromCents(budgetCents),
    spent_in_cycle: fromCents(spentCents),
    remaining_in_cycle: fromCents(remainingCents),
    is_physical_envelope: categoryCfg.is_physical_envelope,
    physical_action_required: needsPhysicalWithdrawal,
    physical_action_message: actionMsg,
  };
}

export function calculateCycleEnvelopes(
  cycle: string,
  categories: CategoryConfig[],
  movements: MovementItem[]
): CycleEnvelopesSummary {
  const cycleMovements = movements.filter((m) => m.ciclo === cycle);
  let totalSavingsCents = 0;
  for (const m of cycleMovements) {
    if (m.tipo === "ahorro") totalSavingsCents += toCents(m.importe);
  }

  const savingsKeys = new Set(
    categories
      .filter((c) => c.applicable_type.trim().toLowerCase() === "ahorro")
      .map((c) => c.name.trim().toLowerCase())
  );

  const spentByCat = new Map<string, number>();
  const displayNameByCat = new Map<string, string>();
  for (const m of cycleMovements) {
    if (m.tipo !== "gasto") continue;
    const key = m.categoria.trim().toLowerCase();
    if (savingsKeys.has(key)) continue;
    spentByCat.set(key, (spentByCat.get(key) || 0) + toCents(m.importe));
    if (!displayNameByCat.has(key)) {
      displayNameByCat.set(key, m.categoria.trim());
    }
  }

  const envelopes: EnvelopeStatus[] = [];
  const seenKeys = new Set<string>();
  const orderedCategories = [...categories].sort((a, b) => a.order - b.order);

  for (const cat of orderedCategories) {
    if (!cat.active) continue;
    if (cat.applicable_type.trim().toLowerCase() !== "gasto") continue;
    const key = cat.name.trim().toLowerCase();
    seenKeys.add(key);

    let budgetCents: number;
    let spentCents: number;
    if (key === CARD_ENVELOPE_CATEGORY_KEY) {
      const res = calculateTarjetaCycleBudgetAndSpentCents(
        cycle,
        orderedCategories,
        movements,
        toCents(cat.monthly_budget)
      );
      budgetCents = res.budgetCents;
      spentCents = res.spentCents;
    } else {
      budgetCents = toCents(cat.monthly_budget);
      spentCents = spentByCat.get(key) || 0;
    }

    envelopes.push({
      category: cat.name,
      cycle,
      monthly_budget: fromCents(budgetCents),
      spent_in_cycle: fromCents(spentCents),
      remaining_in_cycle: fromCents(budgetCents - spentCents),
      is_physical_envelope: cat.is_physical_envelope,
      physical_action_required: false,
      physical_action_message: null,
    });
  }

  for (const [key, spentCents] of spentByCat.entries()) {
    if (seenKeys.has(key)) continue;
    envelopes.push({
      category: displayNameByCat.get(key) || key,
      cycle,
      monthly_budget: "0.00",
      spent_in_cycle: fromCents(spentCents),
      remaining_in_cycle: fromCents(-spentCents),
      is_physical_envelope: false,
      physical_action_required: false,
      physical_action_message: null,
    });
  }

  const totalBudgetCents = envelopes.reduce(
    (sum, e) => sum + toCents(e.monthly_budget),
    0
  );
  const totalSpentCents = envelopes.reduce(
    (sum, e) => sum + toCents(e.spent_in_cycle),
    0
  );

  return {
    cycle,
    total_budget: fromCents(totalBudgetCents),
    total_spent: fromCents(totalSpentCents),
    total_remaining: fromCents(totalBudgetCents - totalSpentCents),
    total_savings: fromCents(totalSavingsCents),
    envelopes,
  };
}

export function calculateSavingsJars(
  categories: CategoryConfig[],
  movements: MovementItem[]
): SavingsJarsSummary {
  const contributedByKey = new Map<string, number>();
  const spentByKey = new Map<string, number>();
  const extraNamesByKey = new Map<string, string>();

  const savingsCategories = [...categories]
    .sort((a, b) => a.order - b.order)
    .filter((c) => c.applicable_type.trim().toLowerCase() === "ahorro");

  const savingsByKey = new Map(
    savingsCategories.map((c) => [c.name.trim().toLowerCase(), c])
  );
  const jarCategories = savingsCategories.filter((c) => c.active);
  const jarKeys = new Set(jarCategories.map((c) => c.name.trim().toLowerCase()));

  for (const m of movements) {
    const key = m.categoria.trim().toLowerCase();
    const amount = toCents(m.importe);
    if (m.tipo === "ahorro") {
      contributedByKey.set(key, (contributedByKey.get(key) || 0) + amount);
      if (!jarKeys.has(key) && !extraNamesByKey.has(key)) {
        extraNamesByKey.set(
          key,
          savingsByKey.get(key)?.name || m.categoria.trim()
        );
      }
    } else if (m.tipo === "gasto" && savingsByKey.has(key)) {
      spentByKey.set(key, (spentByKey.get(key) || 0) + amount);
      if (!jarKeys.has(key) && !extraNamesByKey.has(key)) {
        extraNamesByKey.set(key, savingsByKey.get(key)!.name);
      }
    }
  }

  const jars: SavingsJarStatus[] = [];
  for (const cat of jarCategories) {
    const key = cat.name.trim().toLowerCase();
    const contributed = contributedByKey.get(key) || 0;
    const spent = spentByKey.get(key) || 0;
    jars.push({
      category: cat.name,
      accumulated_balance: fromCents(contributed - spent),
      total_contributed: fromCents(contributed),
      total_spent: fromCents(spent),
      is_physical_envelope: cat.is_physical_envelope,
    });
  }

  for (const [key, extraName] of extraNamesByKey.entries()) {
    const contributed = contributedByKey.get(key) || 0;
    const spent = spentByKey.get(key) || 0;
    jars.push({
      category: extraName,
      accumulated_balance: fromCents(contributed - spent),
      total_contributed: fromCents(contributed),
      total_spent: fromCents(spent),
      is_physical_envelope: savingsByKey.get(key)?.is_physical_envelope || false,
    });
  }

  const totalContributed = jars.reduce(
    (sum, j) => sum + toCents(j.total_contributed),
    0
  );
  const totalSpent = jars.reduce((sum, j) => sum + toCents(j.total_spent), 0);
  const totalAccumulated = jars.reduce(
    (sum, j) => sum + toCents(j.accumulated_balance),
    0
  );

  return {
    total_accumulated: fromCents(totalAccumulated),
    total_contributed: fromCents(totalContributed),
    total_spent: fromCents(totalSpent),
    jars,
  };
}

export function calculatePendingAdjustments(
  categories: CategoryConfig[],
  movements: MovementItem[],
  usePhysicalCash = true
): PendingEnvelopeAdjustment[] {
  if (!usePhysicalCash) return [];
  const catByKey = new Map(
    categories.map((c) => [c.name.trim().toLowerCase(), c])
  );
  const pending: PendingEnvelopeAdjustment[] = [];
  for (const m of movements) {
    const cfg = catByKey.get(m.categoria.trim().toLowerCase());
    if (movementRequiresPhysicalWithdrawal(m, cfg, usePhysicalCash)) {
      pending.push({
        movement_id: m.id,
        fecha: m.fecha,
        ciclo: m.ciclo,
        concepto: m.concepto,
        categoria: m.categoria,
        importe: m.importe,
        pagado_por: m.pagado_por,
        medio_pago: m.medio_pago,
        adelantado_bolsillo: m.adelantado_bolsillo,
      });
    }
  }
  return pending.sort((a, b) => b.fecha.localeCompare(a.fecha));
}

export function sortMovementsDesc(items: MovementItem[]): MovementItem[] {
  return [...items].sort((a, b) =>
    `${b.fecha}|${b.created_at}`.localeCompare(`${a.fecha}|${a.created_at}`)
  );
}
