// Supplement form model (F1.2a): labels, drafts and validation. Pure: no storage, no network.
// The server stays the authority (RPC validation, CAS); this only keeps obviously invalid data from being sent.
import type { AppIconName } from '@/design-system';
import {
  EQUIVALENCE_UNITS, SUPPLEMENT_MOMENTS, SUPPLEMENT_UNITS,
  type EquivalenceUnit, type Supplement, type SupplementCatalog, type SupplementFoodSnapshot, type SupplementFrequency,
  type SupplementIconKey, type SupplementMoment, type SupplementScheduleInput, type SupplementUnit, type SupplementVersion,
} from '@/api/supplements';

export const momentLabels: Record<SupplementMoment, string> = {
  morning: 'Mañana', midday: 'Mediodía', afternoon: 'Tarde', dinner: 'Cena', night: 'Noche',
  pre_workout: 'Antes de entrenar', post_workout: 'Después de entrenar', flexible: 'Flexible',
};
export const frequencyLabels: Record<SupplementFrequency, string> = {
  daily: 'Todos los días', weekdays: 'Días específicos', training: 'Días de entrenamiento', rest: 'Días de descanso', occasional: 'Ocasional',
};
export const frequencyHints: Record<SupplementFrequency, string> = {
  daily: 'Una toma programada cada día.', weekdays: 'Solo los días que elijas.',
  training: 'Solo cuando el día es de entrenamiento.', rest: 'Solo cuando el día es de descanso.',
  occasional: 'Sin tomas pendientes: lo registrás cuando lo tomás.',
};
export const weekdayLabels = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'] as const;

/** Singular / plural per unit: the decimal sentence uses the plural unless the number is exactly 1. */
const unitNames: Record<SupplementUnit, [string, string]> = {
  g: ['g', 'g'], mg: ['mg', 'mg'], mcg: ['µg', 'µg'], ml: ['ml', 'ml'], capsule: ['cápsula', 'cápsulas'], tablet: ['comprimido', 'comprimidos'],
  scoop: ['scoop', 'scoops'], drop: ['gota', 'gotas'], serving: ['porción', 'porciones'], iu: ['UI', 'UI'], custom: ['', ''],
};
export const unitOptionLabel = (unit: SupplementUnit) => {
  if (unit === 'custom') return 'Otra';
  const name = unitNames[unit][1];
  // Symbols keep their case: uppercasing «µg» gives «Μg», which reads exactly like «Mg».
  if (unit === 'g' || unit === 'mg' || unit === 'mcg' || unit === 'ml') return name;
  return name.charAt(0).toUpperCase() + name.slice(1);
};
export const formatAmount = (value: number) => new Intl.NumberFormat('es-AR', { maximumFractionDigits: 4 }).format(value);
export function unitText(unit: SupplementUnit, customLabel: string | null, quantity: number): string {
  if (unit === 'custom') return customLabel ?? '';
  return unitNames[unit][quantity === 1 ? 0 : 1];
}
export const doseText = (quantity: number, unit: SupplementUnit, customLabel: string | null) => `${formatAmount(quantity)} ${unitText(unit, customLabel, quantity)}`.trim();
export const equivalenceText = (e: { quantity: number; unit: EquivalenceUnit }, unit: SupplementUnit, customLabel: string | null) =>
  `1 ${unitText(unit, customLabel, 1)} = ${doseText(e.quantity, e.unit, null)}`;

/** The icon keys of the API are AppIcon names (see design-system/icon-names.ts). */
export const supplementIcon = (key: SupplementIconKey): AppIconName => key;

export function weekdaysText(mask: number): string {
  const days = weekdayLabels.filter((_, bit) => (mask & (1 << bit)) !== 0);
  return days.length === 7 ? 'Todos los días' : days.join(', ');
}
export function scheduleSummary(version: SupplementVersion): string {
  const base = version.frequency === 'weekdays' && version.weekdays ? weekdaysText(version.weekdays) : frequencyLabels[version.frequency];
  const n = version.slots.length;
  return n === 0 ? base : `${base} · ${n === 1 ? '1 toma' : `${n} tomas`}`;
}

/** The version in force today, else the next one, else the last (archived: the one that restoring brings back). */
export function currentVersion(supplement: Supplement, today: string): SupplementVersion | null {
  const sorted = [...supplement.versions].sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
  return sorted.find(v => v.effectiveFrom <= today && (v.effectiveTo === null || v.effectiveTo > today))
    ?? sorted.find(v => v.effectiveFrom > today) ?? sorted[sorted.length - 1] ?? null;
}
/**
 * The version the backend resolves for a schedule change that starts on `date` (and so the one «Conservar» refers to):
 * the one in force that day, which may be a scheduled future one. Not `currentVersion(today)`.
 */
export function versionAt(supplement: Supplement, date: string): SupplementVersion | null {
  return supplement.versions.find(v => v.effectiveFrom <= date && (v.effectiveTo === null || v.effectiveTo > date)) ?? null;
}
/** Scheduled versions that a change starting on `date` replaces (they start after it). */
export const replacedVersions = (supplement: Supplement, date: string) =>
  supplement.versions.filter(v => v.effectiveFrom > date).sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom));
/** Base of the draft for a change on `date`: the version in force that day, else the current one without its food link. */
export function baseVersionFor(supplement: Supplement, date: string, today: string): SupplementVersion | null {
  return versionAt(supplement, date) ?? currentVersion(supplement, today);
}

/**
 * Draft template for a change on `date`. When a version is in force that day it is the effective base (the one `keep`
 * refers to). When none is (the first schedule starts later, or the date precedes it) the current version is only a
 * TEMPLATE for doses and times: the server rejects `keep` without a version in force, so the food link is not carried
 * and has to be chosen again explicitly.
 */
export function draftBaseFor(supplement: Supplement, date: string, today: string): { version: SupplementVersion | null; effective: boolean; draft: ScheduleDraft } {
  const inForce = versionAt(supplement, date);
  const version = inForce ?? currentVersion(supplement, today);
  const draft = scheduleDraftFrom(version);
  return { version, effective: inForce !== null, draft: inForce ? draft : { ...draft, nutrition: { mode: 'none' } } };
}

export const addDays = (date: string, n: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/** `DD/MM/AAAA` as typed by the user, to an ISO civil date (null if it is not a real date). */
export function parseDisplayDate(input: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(input.trim());
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`, d = new Date(`${iso}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}
export const formatDisplayDate = (iso: string) => iso.split('-').reverse().join('/');
/** Same draft content (ids of new slots are not compared): used to know whether the user changed anything. */
export const sameSchedule = (a: ScheduleDraft, b: ScheduleDraft) => JSON.stringify(a) === JSON.stringify(b);

/** The version that starts later than today, if the user already scheduled a change. */
export const upcomingVersion = (supplement: Supplement, today: string) => supplement.versions.find(v => v.effectiveFrom > today) ?? null;

export const activeSupplements = (catalog: SupplementCatalog) =>
  catalog.supplements.filter(s => s.archivedAt === null).sort((a, b) => a.sortOrder - b.sortOrder || a.createdAt.localeCompare(b.createdAt));
export const archivedSupplements = (catalog: SupplementCatalog) =>
  catalog.supplements.filter(s => s.archivedAt !== null).sort((a, b) => (b.archivedAt ?? '').localeCompare(a.archivedAt ?? ''));

// ---------------------------------------------------------------- drafts

export type SlotDraft = { id: string; slotKey: string | null; moment: SupplementMoment; localTime: string | null; dose: string };
export type NutritionDraft =
  | { mode: 'none' }
  /** Same food and factor as the version it replaces; only valid with the same unit and label. */
  | { mode: 'keep'; food: SupplementFoodSnapshot; quantityPerUnit: string }
  | { mode: 'food'; food: Pick<SupplementFoodSnapshot, 'foodId' | 'name' | 'servingUnit' | 'version'>; quantityPerUnit: string };
export type ScheduleDraft = {
  frequency: SupplementFrequency; weekdays: number; unit: SupplementUnit; customUnitLabel: string;
  equivalenceOn: boolean; equivalenceQuantity: string; equivalenceUnit: EquivalenceUnit;
  slots: SlotDraft[]; nutrition: NutritionDraft;
  /** Unit/label of the version the draft starts from: `keep` of the food is valid only while they stay the same. */
  sourceUnit: { unit: SupplementUnit; customUnitLabel: string } | null;
};
export type SupplementDraft = { name: string; iconKey: SupplementIconKey; effectiveFrom: string; schedule: ScheduleDraft };

let slotSeed = 0;
export const newSlotId = () => `slot-${Date.now().toString(36)}-${(slotSeed++).toString(36)}`;
const decimal = (value: number) => String(value).replace('.', ',');

export function emptyScheduleDraft(): ScheduleDraft {
  return {
    frequency: 'daily', weekdays: 0b0011111, unit: 'capsule', customUnitLabel: '', equivalenceOn: false, equivalenceQuantity: '', equivalenceUnit: 'g',
    slots: [{ id: newSlotId(), slotKey: null, moment: 'morning', localTime: null, dose: '1' }], nutrition: { mode: 'none' }, sourceUnit: null,
  };
}
export function scheduleDraftFrom(version: SupplementVersion | null): ScheduleDraft {
  if (!version) return emptyScheduleDraft();
  return {
    frequency: version.frequency, weekdays: version.weekdays ?? 0b0011111, unit: version.unit, customUnitLabel: version.customUnitLabel ?? '',
    equivalenceOn: version.equivalence !== null, equivalenceQuantity: version.equivalence ? decimal(version.equivalence.quantity) : '',
    equivalenceUnit: version.equivalence?.unit ?? 'g',
    slots: [...version.slots].sort((a, b) => a.position - b.position)
      .map(s => ({ id: s.slotKey, slotKey: s.slotKey, moment: s.moment, localTime: s.localTime, dose: decimal(s.dose) })),
    nutrition: version.nutrition ? { mode: 'keep', food: version.nutrition.food, quantityPerUnit: decimal(version.nutrition.quantityPerUnit) } : { mode: 'none' },
    sourceUnit: { unit: version.unit, customUnitLabel: version.customUnitLabel ?? '' },
  };
}
export function newSupplementDraft(today: string): SupplementDraft {
  return { name: '', iconKey: 'pill', effectiveFrom: today, schedule: emptyScheduleDraft() };
}

// ---------------------------------------------------------------- validation

/** Quantity of the contract: > 0, ≤ 1.000.000 and up to four decimals, with comma or dot. */
export function parseAmount(input: string): number | null {
  const t = input.trim();
  if (!/^\d+(?:[,.]\d{1,4})?$/.test(t)) return null;
  const n = Number(t.replace(',', '.'));
  return Number.isFinite(n) && n > 0 && n <= 1_000_000 ? n : null;
}
/** One step of − or +: whole units, never under 0,01 nor over the contract's cap, without the noise of binary decimals. null = no step left. */
export function stepAmount(input: string, by: 1 | -1): string | null {
  const now = Number(input.trim().replace(',', '.')) || 0;
  if (by < 0 && !(now > 0.01)) return null;
  const next = Math.round((now + by) * 10_000) / 10_000;
  return next > 1_000_000 ? null : decimal(Math.max(0.01, next));
}
/** What the takes being edited add up to, once there are several and all of them are valid. */
export function draftTotalText(d: ScheduleDraft): string | null {
  const doses = d.slots.map(slot => parseAmount(slot.dose));
  if (doses.length < 2 || doses.some(dose => dose === null)) return null;
  const total = Math.round(doses.reduce<number>((sum, dose) => sum + dose!, 0) * 10_000) / 10_000;
  return `${doses.length} tomas · ${doseText(total, d.unit, normalizeLabel(d.customUnitLabel) || null)} en total`;
}
export const normalizeName = (name: string) => name.replace(/\s+/g, ' ').trim();
const normalizeLabel = normalizeName;

export type ScheduleErrors = {
  weekdays?: string; customUnitLabel?: string; equivalence?: string; slots?: string; nutrition?: string; doses: Record<string, string>; times: Record<string, string>;
};
export type ScheduleResult = { schedule?: SupplementScheduleInput; errors: ScheduleErrors };

export function validateScheduleDraft(d: ScheduleDraft): ScheduleResult {
  const errors: ScheduleErrors = { doses: {}, times: {} };
  if (d.frequency === 'weekdays' && (d.weekdays < 1 || d.weekdays > 127)) errors.weekdays = 'Elegí al menos un día.';
  const label = normalizeLabel(d.customUnitLabel);
  if (d.unit === 'custom' && (label.length < 1 || label.length > 24)) errors.customUnitLabel = 'Escribí la unidad, hasta 24 caracteres.';
  let equivalence: SupplementScheduleInput['equivalence'] = null;
  if (d.equivalenceOn) {
    const quantity = parseAmount(d.equivalenceQuantity);
    if (quantity === null) errors.equivalence = 'Ingresá una cantidad mayor que cero, con hasta 4 decimales.';
    else if (d.equivalenceUnit === d.unit) errors.equivalence = 'La equivalencia tiene que estar en otra unidad.';
    else equivalence = { quantity, unit: d.equivalenceUnit };
  }
  const occasional = d.frequency === 'occasional';
  if (d.slots.length > 12 || (!occasional && d.slots.length < 1)) errors.slots = occasional ? 'Hasta 12 tomas.' : 'Agregá al menos una toma.';
  const slots: SupplementScheduleInput['slots'] = [];
  for (const slot of d.slots) {
    if (slot.localTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(slot.localTime)) errors.times[slot.id] = 'Escribí la hora como HH:MM, por ejemplo 08:30.';
    const dose = parseAmount(slot.dose);
    if (dose === null) errors.doses[slot.id] = 'Ingresá una cantidad mayor que cero, con hasta 4 decimales.';
    else slots.push({ slotKey: slot.slotKey, moment: slot.moment, localTime: slot.localTime, dose });
  }
  let nutrition: SupplementScheduleInput['nutrition'] = null;
  const n = d.nutrition;
  if (n.mode !== 'none') {
    const sameUnit = d.sourceUnit !== null && d.sourceUnit.unit === d.unit && normalizeLabel(d.sourceUnit.customUnitLabel) === (d.unit === 'custom' ? label : '');
    const factor = n.mode === 'food' ? parseAmount(n.quantityPerUnit) : 1;
    if (n.mode === 'keep') {
      // Same food and factor as the version in force: only valid while the unit and its label stay the same.
      if (!sameUnit) errors.nutrition = 'Cambiaste la unidad: quitá el alimento o elegilo de nuevo con su equivalencia.';
      else nutrition = { keep: true };
    } else if (n.mode === 'food') {
      if (factor === null) errors.nutrition = 'Ingresá cuánto alimento equivale a 1 unidad, con hasta 4 decimales.';
      else nutrition = { foodId: n.food.foodId, foodVersion: n.food.version, quantityPerUnit: factor };
    }
  }
  if (errors.weekdays || errors.customUnitLabel || errors.equivalence || errors.slots || errors.nutrition || Object.keys(errors.doses).length || Object.keys(errors.times).length) return { errors };
  return { errors, schedule: { frequency: d.frequency, weekdays: d.frequency === 'weekdays' ? d.weekdays : null, unit: d.unit,
    customUnitLabel: d.unit === 'custom' ? label : null, equivalence, slots, nutrition } };
}
export type DraftErrors = { name?: string; effectiveFrom?: string; schedule: ScheduleErrors };
export function validateSupplementDraft(d: SupplementDraft, today: string): { fields?: { name: string; iconKey: SupplementIconKey; effectiveFrom: string; schedule: SupplementScheduleInput }; errors: DraftErrors } {
  const name = normalizeName(d.name), result = validateScheduleDraft(d.schedule);
  const errors: DraftErrors = { schedule: result.errors };
  if (name.length < 1 || name.length > 80) errors.name = 'El nombre tiene que tener entre 1 y 80 caracteres.';
  if (d.effectiveFrom < today) errors.effectiveFrom = 'La pauta puede empezar hoy o más adelante.';
  if (errors.name || errors.effectiveFrom || !result.schedule) return { errors };
  return { errors, fields: { name, iconKey: d.iconKey, effectiveFrom: d.effectiveFrom, schedule: result.schedule } };
}

export const units = SUPPLEMENT_UNITS;
export const moments = SUPPLEMENT_MOMENTS;
export const equivalenceUnits = EQUIVALENCE_UNITS;

/** A short weekday mask toggle: bit 0 = Monday. */
export const toggleWeekday = (mask: number, bit: number) => mask ^ (1 << bit);

/** Total of a day when every slot shares the unit, e.g. «2 cápsulas por día». */
export function dailyTotalText(version: SupplementVersion): string | null {
  if (version.slots.length < 2) return null;
  return `${doseText(version.slots.reduce((sum, s) => sum + s.dose, 0), version.unit, version.customUnitLabel)} por día`;
}
