import type {
  AppConfig,
  CategoryConfig,
  MovementItem,
  NoteItem,
  PresetId,
} from "../types/finance";
import { makeUuid } from "./normalize";

export interface OnboardingPreset {
  id: PresetId;
  title: string;
  badge: string;
  description: string;
  highlights: string[];
  config: AppConfig;
  categories: CategoryConfig[];
}

export const ONBOARDING_PRESETS: OnboardingPreset[] = [
  {
    id: "personal",
    title: "Personal básico",
    badge: "Recomendado",
    description:
      "Empieza ligero: sobres mensuales claros sin efectivo físico ni campos de pareja.",
    highlights: [
      "Sin campos de pareja",
      "6 sobres mensuales listos",
      "Sin conciliación de efectivo",
    ],
    config: {
      currency: "EUR",
      payment_methods: ["Tarjeta", "Bizum", "Efectivo", "Transferencia"],
      partner_names: ["Yo", "Pareja"],
      flags: {
        modo_pareja: false,
        usar_efectivo_fisico: false,
        usar_notas: true,
      },
    },
    categories: [
      {
        name: "Supermercado",
        applicable_type: "gasto",
        monthly_budget: "300.00",
        is_physical_envelope: false,
        active: true,
        order: 1,
      },
      {
        name: "Ocio y cafés",
        applicable_type: "gasto",
        monthly_budget: "150.00",
        is_physical_envelope: false,
        active: true,
        order: 2,
      },
      {
        name: "Transporte",
        applicable_type: "gasto",
        monthly_budget: "80.00",
        is_physical_envelope: false,
        active: true,
        order: 3,
      },
      {
        name: "Hogar y facturas",
        applicable_type: "gasto",
        monthly_budget: "220.00",
        is_physical_envelope: false,
        active: true,
        order: 4,
      },
      {
        name: "Salud y cuidado",
        applicable_type: "gasto",
        monthly_budget: "60.00",
        is_physical_envelope: false,
        active: true,
        order: 5,
      },
      {
        name: "Imprevistos",
        applicable_type: "gasto",
        monthly_budget: "90.00",
        is_physical_envelope: false,
        active: true,
        order: 6,
      },
    ],
  },
  {
    id: "huchas",
    title: "Con huchas",
    badge: "Ahorro + físico",
    description:
      "Añade huchas de ahorro acumuladas y seguimiento opcional de sobres en efectivo.",
    highlights: [
      "3 huchas de ahorro acumuladas",
      "Sobres físicos con alertas",
      "Notas y listas activas",
    ],
    config: {
      currency: "EUR",
      payment_methods: ["Tarjeta", "Efectivo", "Bizum", "Transferencia"],
      partner_names: ["Yo", "Pareja"],
      flags: {
        modo_pareja: false,
        usar_efectivo_fisico: true,
        usar_notas: true,
      },
    },
    categories: [
      {
        name: "Supermercado",
        applicable_type: "gasto",
        monthly_budget: "350.00",
        is_physical_envelope: true,
        active: true,
        order: 1,
      },
      {
        name: "Ocio y restaurantes",
        applicable_type: "gasto",
        monthly_budget: "180.00",
        is_physical_envelope: true,
        active: true,
        order: 2,
      },
      {
        name: "Transporte",
        applicable_type: "gasto",
        monthly_budget: "90.00",
        is_physical_envelope: false,
        active: true,
        order: 3,
      },
      {
        name: "Suministros y hogar",
        applicable_type: "gasto",
        monthly_budget: "200.00",
        is_physical_envelope: false,
        active: true,
        order: 4,
      },
      {
        name: "Ropa y personal",
        applicable_type: "gasto",
        monthly_budget: "80.00",
        is_physical_envelope: false,
        active: true,
        order: 5,
      },
      {
        name: "Fondo emergencia (Ahorro)",
        applicable_type: "ahorro",
        monthly_budget: "0.00",
        is_physical_envelope: false,
        active: true,
        order: 10,
      },
      {
        name: "Viajes (Ahorro)",
        applicable_type: "ahorro",
        monthly_budget: "0.00",
        is_physical_envelope: true,
        active: true,
        order: 11,
      },
      {
        name: "Coche y regalos (Ahorro)",
        applicable_type: "ahorro",
        monthly_budget: "0.00",
        is_physical_envelope: false,
        active: true,
        order: 12,
      },
    ],
  },
  {
    id: "pareja",
    title: "En pareja",
    badge: "Compartido",
    description:
      "Activa quién paga cada gasto, sobres físicos, tarjeta común y listas compartidas.",
    highlights: [
      "Selector de persona (Persona 1 / 2)",
      "Efectivo físico + Sobre Tarjeta",
      "Notas y compra compartidas",
    ],
    config: {
      currency: "EUR",
      payment_methods: [
        "Efectivo",
        "Tarjeta Común",
        "Tarjeta personal",
        "Bizum",
        "Transferencia",
      ],
      partner_names: ["Persona 1", "Persona 2"],
      flags: {
        modo_pareja: true,
        usar_efectivo_fisico: true,
        usar_notas: true,
      },
    },
    categories: [
      {
        name: "Comida y supermercado",
        applicable_type: "gasto",
        monthly_budget: "450.00",
        is_physical_envelope: true,
        active: true,
        order: 1,
      },
      {
        name: "Ocio y planes",
        applicable_type: "gasto",
        monthly_budget: "220.00",
        is_physical_envelope: true,
        active: true,
        order: 2,
      },
      {
        name: "Suministros y servicios",
        applicable_type: "gasto",
        monthly_budget: "200.00",
        is_physical_envelope: false,
        active: true,
        order: 3,
      },
      {
        name: "Tarjeta",
        applicable_type: "gasto",
        monthly_budget: "0.00",
        is_physical_envelope: false,
        active: true,
        order: 4,
      },
      {
        name: "Viajes y vacaciones (Ahorro)",
        applicable_type: "ahorro",
        monthly_budget: "0.00",
        is_physical_envelope: false,
        active: true,
        order: 10,
      },
      {
        name: "Coche y mantenimiento (Ahorro)",
        applicable_type: "ahorro",
        monthly_budget: "0.00",
        is_physical_envelope: true,
        active: true,
        order: 11,
      },
    ],
  },
];

export function getPresetById(id: PresetId): OnboardingPreset {
  return (
    ONBOARDING_PRESETS.find((p) => p.id === id) || ONBOARDING_PRESETS[0]
  );
}

export function buildDemoSeedData(presetId: PresetId): {
  config: AppConfig;
  categories: CategoryConfig[];
  movements: MovementItem[];
  notes: NoteItem[];
} {
  const preset = getPresetById(presetId);
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const prevDate = new Date(y, now.getMonth() - 1, 20);
  const prevCycle = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}`;
  const currentCycle = `${y}-${m}`;
  const isoDay = (day: number) =>
    `${currentCycle}-${String(Math.min(day, now.getDate() || 1)).padStart(2, "0")}`;
  const nowIso = now.toISOString().replace(/\.\d{3}Z$/, "Z");

  const firstExpense = preset.categories.find(
    (c) => c.applicable_type === "gasto"
  )?.name;
  const secondExpense = preset.categories.filter(
    (c) => c.applicable_type === "gasto"
  )[1]?.name;
  const firstSaving = preset.categories.find(
    (c) => c.applicable_type === "ahorro"
  )?.name;

  const p1 = preset.config.flags.modo_pareja
    ? preset.config.partner_names[0]
    : "Yo";
  const p2 = preset.config.flags.modo_pareja
    ? preset.config.partner_names[1]
    : "Yo";

  const movements: MovementItem[] = [];

  if (firstExpense) {
    movements.push({
      id: "demo-mov-1",
      created_at: nowIso,
      fecha: isoDay(2),
      ciclo: currentCycle,
      tipo: "gasto",
      importe: 48.6,
      concepto: "Compra semanal",
      categoria: firstExpense,
      subcategoria: null,
      pagado_por: p1,
      medio_pago: preset.config.flags.modo_pareja ? "Tarjeta Común" : "Tarjeta",
      adelantado_bolsillo: false,
      notas: "Fruta, verduras y básicos",
      registrado_por_email: "demo@local",
      sobre_ajustado: false,
    });
  }

  if (secondExpense) {
    movements.push({
      id: "demo-mov-2",
      created_at: nowIso,
      fecha: isoDay(4),
      ciclo: currentCycle,
      tipo: "gasto",
      importe: 24.5,
      concepto: "Cena tapeo",
      categoria: secondExpense,
      subcategoria: null,
      pagado_por: p2,
      medio_pago: "Efectivo",
      adelantado_bolsillo: false,
      notas: null,
      registrado_por_email: "demo@local",
      sobre_ajustado: false,
    });
  }

  if (firstExpense) {
    movements.push({
      id: "demo-mov-3",
      created_at: nowIso,
      fecha: `${prevCycle}-20`,
      ciclo: prevCycle,
      tipo: "gasto",
      importe: 36.2,
      concepto: "Supermercado mes anterior",
      categoria: firstExpense,
      subcategoria: null,
      pagado_por: p1,
      medio_pago: "Tarjeta",
      adelantado_bolsillo: false,
      notas: null,
      registrado_por_email: "demo@local",
      sobre_ajustado: true,
    });
  }

  if (firstSaving) {
    movements.push({
      id: "demo-mov-4",
      created_at: nowIso,
      fecha: isoDay(3),
      ciclo: currentCycle,
      tipo: "ahorro",
      importe: 150,
      concepto: "Aporte mensual hucha",
      categoria: firstSaving,
      subcategoria: null,
      pagado_por: p1,
      medio_pago: "Transferencia",
      adelantado_bolsillo: false,
      notas: "Transferencia automática",
      registrado_por_email: "demo@local",
      sobre_ajustado: false,
    });
  }

  const notes: NoteItem[] = [
    {
      id: makeUuid(),
      created_at: nowIso,
      updated_at: nowIso,
      tipo: "compra",
      titulo: "Lista rápida súper",
      contenido: "",
      items: [
        { id: makeUuid(), text: "Café en grano", done: false },
        { id: makeUuid(), text: "Leche y yogures", done: false },
        { id: makeUuid(), text: "Aceite de oliva", done: true },
      ],
      fijada: true,
      actualizado_por: p1,
    },
    {
      id: makeUuid(),
      created_at: nowIso,
      updated_at: nowIso,
      tipo: "nota",
      titulo: "Idea de uso",
      contenido:
        "En modo real, todos estos datos viven en tu propio Google Sheets dentro de tu Drive. Puedes activar o desactivar pareja, efectivo físico y notas desde la pestaña Configuracion.",
      items: [],
      fijada: false,
      actualizado_por: p1,
    },
  ];

  return {
    config: {
      currency: preset.config.currency,
      payment_methods: [...preset.config.payment_methods],
      partner_names: [...preset.config.partner_names] as [string, string],
      flags: { ...preset.config.flags },
    },
    categories: preset.categories.map((c) => ({ ...c })),
    movements,
    notes,
  };
}
