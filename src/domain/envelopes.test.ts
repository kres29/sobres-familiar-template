import { describe, expect, it } from "vitest";
import type { CategoryConfig, MovementItem } from "../types/finance";
import {
  buildMovementFromCreate,
  buildMovementFromUpdate,
  calculateCycleEnvelopes,
  calculateEnvelopeStatus,
  calculatePendingAdjustments,
  calculateSavingsJars,
} from "./envelopes";
import { ONBOARDING_PRESETS } from "./presets";

const baseCategories: CategoryConfig[] = [
  {
    name: "Comida y supermercado",
    applicable_type: "gasto",
    monthly_budget: "450.00",
    is_physical_envelope: true,
    active: true,
    order: 1,
  },
  {
    name: "Suministros y servicios",
    applicable_type: "gasto",
    monthly_budget: "200.00",
    is_physical_envelope: false,
    active: true,
    order: 2,
  },
  {
    name: "Tarjeta",
    applicable_type: "gasto",
    monthly_budget: "0.00",
    is_physical_envelope: false,
    active: true,
    order: 3,
  },
  {
    name: "Viajes y vacaciones (Ahorro)",
    applicable_type: "ahorro",
    monthly_budget: "0.00",
    is_physical_envelope: false,
    active: true,
    order: 10,
  },
];

describe("domain/envelopes", () => {
  it("marca retirada pendiente al pagar con tarjeta en sobre físico", () => {
    const mov = buildMovementFromCreate(
      {
        fecha: "2026-12-04",
        tipo: "gasto",
        importe: 35.5,
        concepto: "Compra semanal",
        categoria: "Comida y supermercado",
        pagado_por: "Persona 1",
        medio_pago: "Tarjeta",
        adelantado_bolsillo: false,
      },
      "user@example.com"
    );

    const status = calculateEnvelopeStatus(
      mov,
      baseCategories[0],
      [mov],
      baseCategories,
      true
    );

    expect(mov.ciclo).toBe("2026-12");
    expect(status?.remaining_in_cycle).toBe("414.50");
    expect(status?.physical_action_required).toBe(true);
    expect(status?.physical_action_message).toContain("Retira 35,50 €");
  });

  it("no pide retirada si el gasto físico se paga en efectivo sin adelantar", () => {
    const mov = buildMovementFromCreate(
      {
        fecha: "2026-12-04",
        tipo: "gasto",
        importe: 12,
        concepto: "Panadería",
        categoria: "Comida y supermercado",
        pagado_por: "Persona 2",
        medio_pago: "Efectivo",
        adelantado_bolsillo: false,
      },
      "user@example.com"
    );

    const status = calculateEnvelopeStatus(
      mov,
      baseCategories[0],
      [mov],
      baseCategories,
      true
    );

    expect(status?.physical_action_required).toBe(false);
    expect(status?.physical_action_message).toBeNull();
  });

  it("desactiva retiradas físicas cuando usar_efectivo_fisico está en false", () => {
    const mov = buildMovementFromCreate(
      {
        fecha: "2026-12-04",
        tipo: "gasto",
        importe: 50,
        concepto: "Compra",
        categoria: "Comida y supermercado",
        pagado_por: "Yo",
        medio_pago: "Tarjeta",
        adelantado_bolsillo: false,
      },
      "user@example.com"
    );

    expect(calculatePendingAdjustments(baseCategories, [mov], false)).toHaveLength(0);
    const status = calculateEnvelopeStatus(
      mov,
      baseCategories[0],
      [mov],
      baseCategories,
      false
    );
    expect(status?.physical_action_required).toBe(false);
  });

  it("calcula resumen mensual excluyendo gastos de hucha y meses previos", () => {
    const movements: MovementItem[] = [
      buildMovementFromCreate(
        {
          fecha: "2026-12-04",
          tipo: "gasto",
          importe: 100,
          concepto: "Compra semanal",
          categoria: "Comida y supermercado",
          pagado_por: "Persona 1",
          medio_pago: "Tarjeta",
          adelantado_bolsillo: false,
        },
        "user@example.com"
      ),
      buildMovementFromCreate(
        {
          fecha: "2026-12-05",
          tipo: "ahorro",
          importe: 300,
          concepto: "Aporte viajes",
          categoria: "Viajes y vacaciones (Ahorro)",
          pagado_por: "Persona 2",
          medio_pago: "Transferencia",
          adelantado_bolsillo: false,
        },
        "user@example.com"
      ),
      buildMovementFromCreate(
        {
          fecha: "2026-12-06",
          tipo: "gasto",
          importe: 80,
          concepto: "Vuelos escapada",
          categoria: "Viajes y vacaciones (Ahorro)",
          pagado_por: "Persona 1",
          medio_pago: "Tarjeta",
          adelantado_bolsillo: false,
        },
        "user@example.com"
      ),
      buildMovementFromCreate(
        {
          fecha: "2026-11-28",
          tipo: "gasto",
          importe: 50,
          concepto: "Mes anterior",
          categoria: "Comida y supermercado",
          pagado_por: "Persona 1",
          medio_pago: "Efectivo",
          adelantado_bolsillo: false,
        },
        "user@example.com"
      ),
    ];

    const summary = calculateCycleEnvelopes("2026-12", baseCategories, movements);
    expect(summary.total_budget).toBe("650.00");
    expect(summary.total_spent).toBe("100.00");
    expect(summary.total_remaining).toBe("550.00");
    expect(summary.total_savings).toBe("300.00");

    const jars = calculateSavingsJars(baseCategories, movements);
    expect(jars.total_contributed).toBe("300.00");
    expect(jars.total_spent).toBe("80.00");
    expect(jars.total_accumulated).toBe("220.00");
  });

  it("acumula traspasos al sobre Tarjeta cuando se concilia un pago con Tarjeta Común", () => {
    const mov: MovementItem = {
      ...buildMovementFromCreate(
        {
          fecha: "2026-12-05",
          tipo: "gasto",
          importe: 42.5,
          concepto: "Compra",
          categoria: "Comida y supermercado",
          pagado_por: "Persona 1",
          medio_pago: "Tarjeta Común",
          adelantado_bolsillo: false,
        },
        "user@example.com"
      ),
      sobre_ajustado: true,
    };

    const summary = calculateCycleEnvelopes("2026-12", baseCategories, [mov]);
    const tarjetaEnv = summary.envelopes.find((e) => e.category === "Tarjeta");
    expect(tarjetaEnv?.monthly_budget).toBe("42.50");
    expect(tarjetaEnv?.remaining_in_cycle).toBe("42.50");
  });

  it("conserva sobre_ajustado solo si no cambian importe, categoría ni medio de pago", () => {
    const original: MovementItem = {
      ...buildMovementFromCreate(
        {
          fecha: "2026-12-05",
          tipo: "gasto",
          importe: 30,
          concepto: "Compra",
          categoria: "Comida y supermercado",
          pagado_por: "Persona 1",
          medio_pago: "Tarjeta",
          adelantado_bolsillo: false,
        },
        "user@example.com"
      ),
      sobre_ajustado: true,
    };

    const renamedOnly = buildMovementFromUpdate(
      original,
      {
        fecha: "2026-12-05",
        tipo: "gasto",
        importe: 30,
        concepto: "Compra Mercadona",
        categoria: "Comida y supermercado",
        pagado_por: "Persona 1",
        medio_pago: "Tarjeta",
        adelantado_bolsillo: false,
      },
      baseCategories[0]
    );
    expect(renamedOnly.sobre_ajustado).toBe(true);

    const changedAmount = buildMovementFromUpdate(
      original,
      {
        fecha: "2026-12-05",
        tipo: "gasto",
        importe: 35,
        concepto: "Compra Mercadona",
        categoria: "Comida y supermercado",
        pagado_por: "Persona 1",
        medio_pago: "Tarjeta",
        adelantado_bolsillo: false,
      },
      baseCategories[0]
    );
    expect(changedAmount.sobre_ajustado).toBe(false);
  });

  it("incluye los 3 presets de onboarding esperados", () => {
    expect(ONBOARDING_PRESETS.map((p) => p.id)).toEqual([
      "personal",
      "huchas",
      "pareja",
    ]);
  });
});
