import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { useMobileApi } from '@/api';
import { SUPPLEMENT_UNITS, type SupplementUnit } from '@/api/supplements';
import type { NutritionDayMeal } from '@/api/nutrition-day';
import type { DaySupplement, SupplementEvent } from '@/api/supplements-day';
import { AppIcon, AppText, BlockError, Button, ChipGroup, FieldRow, FormGroup, InlineNotice, ListRow, SectionHeader, SheetHeader, spacing, useOwnlevelTheme } from '@/design-system';
import { useNutritionDayResource } from '@/nutrition/day-resource';
import type { SupplementController, SupplementState } from './controller';
import {
  additionalItem, amountInput, consumeItem, eventNutritionText, eventTimeText, mealValuesText, parseAmount, parseTimeInput, previewMealValues, stateLabels, unitLabelFor,
  type DayRow, type ExplicitUnit,
} from './day-model';
import { doseText, supplementIcon, unitOptionLabel } from './model';
import { WriteStatus } from './shared';
import { TimeField } from './time-field';

/** What a sheet starts from: the occurrence (or the supplement, for an extra take) as the user saw it. Never refreshed under their hands. */
export type ConsumeTarget = { supplement: DaySupplement; row: DayRow | null; quantity: number };
type Choice = 'none' | 'create' | 'link' | null;

/** The sheet itself is one AppSheet owned by the day sheet; each step below is a body inside it, going back with `onBack`. */
type Common = { controller: SupplementController | null; state: SupplementState; date: string; /** The day in words, unmistakable («Hoy · 15/12/2026»). */ dateText: string; origin: string; onBack: () => void };

function Selectable({ title, subtitle, selected, onPress, disabled, testID }: { title: string; subtitle?: string; selected: boolean; onPress: () => void; disabled?: boolean; testID?: string }) {
  const { colors } = useOwnlevelTheme();
  return (
    <ListRow accessibilityLabel={`${title}${selected ? ', elegida' : ''}`} chevron={false} disabled={disabled} onPress={onPress} subtitle={subtitle} testID={testID} title={title}
      trailing={selected ? <AppIcon color={colors.primary} name="check" size={20} /> : undefined} />
  );
}

/**
 * The Nutrición reading of the day, in one place: meals to link and the historical-summary check. Only a CONFIRMED reading counts as
 * available: a failed refresh that still holds an old one (or none at all) is «unavailable», never an apt day, and the server stays the
 * authority either way. Same retained read as the Nutrición screen (one GET per day).
 */
type NutritionGate =
  | { status: 'off' | 'loading' | 'unavailable'; meals: NutritionDayMeal[]; historical: false; retry: () => void }
  | { status: 'ready'; meals: NutritionDayMeal[]; historical: boolean; retry: () => void };
function useNutritionGate(date: string, enabled: boolean): NutritionGate {
  const { client } = useMobileApi();
  const { state, refresh } = useNutritionDayResource(enabled ? client : null, date);
  const retry = () => { void refresh(); };
  if (!enabled) return { status: 'off', meals: [], historical: false, retry };
  if (state.status === 'loading') return { status: 'loading', meals: [], historical: false, retry };
  if (state.status !== 'ready' || state.current.data.nutrition.status !== 'ok') return { status: 'unavailable', meals: [], historical: false, retry };
  const all = state.current.data.nutrition.data.meals;
  return { status: 'ready', meals: all.filter(meal => meal.entryKind === 'meal'), historical: all.some(meal => meal.entryKind === 'legacy_daily_summary'), retry };
}

/** The user's own meals of that day. Linking is by id, never by name. */
function LinkMeals({ meals, mealId, onPick }: { meals: NutritionDayMeal[]; mealId: string | null; onPick: (id: string) => void }) {
  if (meals.length === 0) return <AppText muted variant="footnote">Ese día no tiene comidas tuyas para vincular.</AppText>;
  return (
    <FormGroup>
      {meals.map(meal => (
        <Selectable key={meal.id} onPress={() => onPick(meal.id)} selected={mealId === meal.id} subtitle={meal.calories === null ? undefined : `${Math.round(meal.calories)} kcal`}
          testID={`supplement-meal-${meal.id}`} title={meal.title || meal.description || 'Comida'} />
      ))}
    </FormGroup>
  );
}

const normalizeLabel = (label: string) => label.trim().replace(/\s+/g, ' ');

// -------------------------------------------------------------------------------------------------------- consume

export function ConsumeBody({ controller, state, date, dateText, origin, onBack, target, past, changed, onReview, row, supplement, suggestedUnit }: Common & {
  target: ConsumeTarget; past: boolean; /** The occurrence changed after the sheet opened. */ changed: boolean; onReview: () => void; row: DayRow | null; supplement: DaySupplement;
  /** Only a starting point for a day with no schedule in force (never a dose, equivalence or food). */ suggestedUnit?: ExplicitUnit | null;
}) {
  const version = supplement.version;
  const link = version?.nutrition ?? null;
  // No schedule in force that day (before the first one): the unit is chosen explicitly, never taken from a future schedule.
  const needsUnit = row === null && version === null;
  const [unitChoice, setUnitChoice] = useState<SupplementUnit>(suggestedUnit?.unit ?? 'serving');
  const [customLabel, setCustomLabel] = useState(suggestedUnit?.customUnitLabel ?? '');
  const explicit: ExplicitUnit | null = !needsUnit ? null
    : unitChoice === 'custom' ? (normalizeLabel(customLabel).length >= 1 && normalizeLabel(customLabel).length <= 24 ? { unit: 'custom', customUnitLabel: normalizeLabel(customLabel) } : null)
    : { unit: unitChoice, customUnitLabel: null };
  const unit = row?.occurrence.unit ?? version?.unit ?? unitChoice, label = row?.occurrence.customUnitLabel ?? version?.customUnitLabel ?? (unitChoice === 'custom' ? normalizeLabel(customLabel) || null : null);
  const [quantity, setQuantity] = useState(amountInput(target.quantity));
  const [time, setTime] = useState('');
  const [choice, setChoice] = useState<Choice>(null);
  const [mealId, setMealId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const gate = useNutritionGate(date, link !== null);
  const amount = parseAmount(quantity), declared = parseTimeInput(time);
  const preview = link && amount !== null ? previewMealValues(link.food, link.quantityPerUnit, amount) : null;
  const busy = state.write !== 'idle';
  const needsChoice = link !== null;
  // Creating or linking needs a CONFIRMED reading of that day's meals (and not a historical summary); a choice made on a reading that is
  // gone, or a meal that is no longer in it, does not stand. «Solo suplemento» is always available.
  const nutritionOk = gate.status === 'ready' && !gate.historical;
  const mealPresent = mealId !== null && gate.meals.some(meal => meal.id === mealId);
  const standing: Choice = (choice === 'create' || choice === 'link') && !nutritionOk ? null : choice;
  const ready = amount !== null && declared !== undefined && (!needsUnit || explicit !== null)
    && (!needsChoice || standing === 'none' || (standing === 'create' && preview !== null) || (standing === 'link' && mealPresent));
  const save = () => {
    setSubmitted(true);
    if (!ready || amount === null || declared === undefined || changed) return;
    const nutrition = standing === 'create' ? { mode: 'create' as const } : standing === 'link' && mealId ? { mode: 'link' as const, mealId } : undefined;
    const item = row ? consumeItem(row, amount, declared, nutrition) : additionalItem(supplement, amount, declared, nutrition, explicit);
    if (item) void controller?.submit({ operation: 'register', date, items: [item] }, origin);
  };
  const where = row ? `${doseText(row.occurrence.dose, row.occurrence.unit, row.occurrence.customUnitLabel)} previstos` : needsUnit ? 'Antes de tu primera pauta' : 'Fuera de tu pauta';
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={`${dateText} · ${where}`} title={supplement.name} />
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      {changed ? (
        <InlineNotice message="Esta toma cambió mientras la registrabas. Revisá lo último antes de guardar.">
          <Button label="Ver lo actual" onPress={onReview} testID="supplement-review-take" variant="quiet" />
        </InlineNotice>
      ) : null}
      {needsUnit ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader subtitle="Este día es anterior a su primera pauta: elegí en qué lo medís. No crea tomas pendientes." title="Unidad" />
          <ChipGroup accessibilityLabel="Unidad" disabled={busy} onChange={next => setUnitChoice(next)} options={SUPPLEMENT_UNITS.map(value => ({ value, label: unitOptionLabel(value) }))} value={unitChoice} />
          {unitChoice === 'custom' ? (
            <FormGroup><FieldRow disabled={busy} error={submitted && explicit === null ? 'Escribí la unidad, hasta 24 caracteres.' : undefined} label="Nombre de la unidad" maxLength={24} onChangeText={setCustomLabel} placeholder="Ej.: sobre, medida" value={customLabel} wide /></FormGroup>
          ) : null}
        </View>
      ) : null}
      <FormGroup>
        <FieldRow disabled={busy} error={submitted && amount === null ? 'Poné una cantidad mayor que cero.' : undefined} keyboardType="decimal-pad" label="Cantidad"
          numeric onChangeText={setQuantity} unit={unitLabelFor(unit, label, amount ?? 2)} value={quantity} />
        <TimeField disabled={busy} value={time || null} onChange={next => setTime(next ?? '')} />
        <AppText muted variant="footnote">{past ? 'Este día ya pasó: sin hora queda como hora no registrada.' : 'Sin hora se guarda la del registro.'}</AppText>
      </FormGroup>
      {link ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader subtitle={`Tiene ${link.food.name} vinculado. Elegí qué pasa con tu día: por defecto no suma nada.`} title="Nutrición" />
          <FormGroup>
            <Selectable disabled={busy} onPress={() => setChoice('none')} selected={standing === 'none'} testID="supplement-choice-none" title="Solo suplemento" subtitle="No cambia tus comidas." />
            <Selectable disabled={busy || !nutritionOk || preview === null} onPress={() => setChoice('create')} selected={standing === 'create'} testID="supplement-choice-create"
              title="Registrar también como comida" subtitle={preview ? `Suma aprox. ${mealValuesText(preview)}. El valor final lo confirma el servidor.` : 'Con esa cantidad no suma calorías.'} />
            <Selectable disabled={busy || !nutritionOk} onPress={() => setChoice('link')} selected={standing === 'link' && mealPresent} testID="supplement-choice-link"
              title="Ya lo registré en una comida" subtitle="La vinculás, sin sumar de nuevo." />
          </FormGroup>
          {gate.status === 'loading' ? <AppText muted variant="footnote">Revisando tus comidas del día…</AppText> : null}
          {gate.status === 'unavailable' ? (
            <BlockError message="No pudimos leer tus comidas de ese día, así que por ahora solo podés registrarlo como suplemento." onRetry={gate.retry} testID="supplement-nutrition-retry" />
          ) : null}
          {gate.historical ? <AppText muted variant="footnote">Ese día tiene un resumen histórico: solo se puede registrar como suplemento.</AppText> : null}
          {choice === 'link' && nutritionOk ? <LinkMeals meals={gate.meals} mealId={mealPresent ? mealId : null} onPick={setMealId} /> : null}
          {submitted && needsChoice && standing === null ? <AppText accessibilityRole="alert" variant="footnote">Elegí una opción antes de registrar.</AppText> : null}
        </View>
      ) : null}
      <Button disabled={busy || changed} label="Registrar" loading={state.write === 'pending'} onPress={save} testID="supplement-consume-save" />
    </View>
  );
}

// -------------------------------------------------------------------------------------------------------- correct

export function CorrectBody({ controller, state, date, dateText, origin, onBack, supplement, event, changed, onReview }: Common & { supplement: DaySupplement; event: SupplementEvent; changed: boolean; onReview: () => void }) {
  const [quantity, setQuantity] = useState(amountInput(event.quantity ?? 0));
  const [time, setTime] = useState(event.declaredTime ?? '');
  const [submitted, setSubmitted] = useState(false);
  const amount = parseAmount(quantity), declared = parseTimeInput(time);
  const nutrition = event.nutrition;
  // A meal this take created, still in its day and edited elsewhere, cannot be rescaled from here: the server refuses it (409) and changes
  // nothing. A meal that is not available may be deleted (the server corrects only the record) or moved to another day while still active
  // (the server refuses): the contract does not say which, so nothing is promised and the server decides.
  const blockedMeal = nutrition?.mode === 'created' && nutrition.mealAvailable && nutrition.mealChangedElsewhere;
  const busy = state.write !== 'idle';
  const save = () => {
    setSubmitted(true);
    if (amount === null || declared === undefined || changed || blockedMeal) return;
    void controller?.submit({ operation: 'correct', date, eventId: event.id, expectedUpdatedAt: event.updatedAt, quantity: amount, declaredTime: declared,
      target: { supplementId: event.supplementId, slotKey: event.slotKey, unit: event.unit, customUnitLabel: event.customUnitLabel } }, origin);
  };
  const unit = event.unit ?? 'serving';
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={`${dateText} · ${doseText(event.quantity ?? 0, unit, event.customUnitLabel)} · ${eventTimeText(event)}`} title={`Corregir ${supplement.name}`} />
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      {changed ? (
        <InlineNotice message="Este registro cambió mientras lo corregías. Revisá lo último antes de guardar.">
          <Button label="Ver lo actual" onPress={onReview} testID="supplement-review-event" variant="quiet" />
        </InlineNotice>
      ) : null}
      <FormGroup>
        <FieldRow disabled={busy} error={submitted && amount === null ? 'Poné una cantidad mayor que cero.' : undefined} keyboardType="decimal-pad" label="Cantidad" numeric
          onChangeText={setQuantity} unit={unitLabelFor(unit, event.customUnitLabel, amount ?? 2)} value={quantity} />
        <TimeField disabled={busy} value={time || null} onChange={next => setTime(next ?? '')} />
        <AppText muted variant="footnote">Sin hora se quita la hora declarada.</AppText>
      </FormGroup>
      {nutrition ? (
        <AppText muted variant="footnote">
          {nutrition.mode === 'linked' ? 'Está vinculado a una de tus comidas: la comida no cambia.'
            : blockedMeal ? 'La comida que creó esta toma cambió en Nutrición, así que no se puede corregir desde acá.'
            : !nutrition.mealAvailable ? 'La comida que creó ya no está disponible en este día. Probamos corregir el registro: si la comida está en otro día, no se cambia nada y te avisamos.'
            : `Creó una comida (${eventNutritionText(nutrition)}): se actualiza con la nueva cantidad.`}
        </AppText>
      ) : null}
      <Button disabled={busy || changed || blockedMeal} label="Guardar corrección" loading={state.write === 'pending'} onPress={save} testID="supplement-correct-save" />
    </View>
  );
}

// -------------------------------------------------------------------------------------------------------- actions

export type RowAction = { key: string; label: string; subtitle?: string; disabled?: boolean; onPress: () => void };

/** The menu of one take: everything that is not a one-tap registration. Nothing here runs without choosing it. */
export function ActionsBody({ title, subtitle, actions, onBack, state, controller }: {
  title: string; subtitle: string; actions: RowAction[]; onBack: () => void; state: SupplementState; controller: SupplementController | null;
}) {
  const { colors } = useOwnlevelTheme();
  const [pressed, setPressed] = useState<string | null>(null);
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={subtitle} title={title} />
      {controller && state.write !== 'idle' ? <WriteStatus controller={controller} state={state} /> : null}
      <FormGroup>
        {actions.map(action => (
          <ListRow key={action.key} chevron={false} disabled={action.disabled || state.write !== 'idle'} onPress={() => { setPressed(action.key); action.onPress(); }}
            trailing={pressed === action.key && state.write === 'pending' ? <ActivityIndicator color={colors.primary} size="small" /> : undefined} subtitle={action.subtitle} testID={`supplement-action-${action.key}`} title={action.label} />
        ))}
      </FormGroup>
    </View>
  );
}

/** Choosing the supplement of an extra take (outside the schedule). A supplement archived for this day and later is not offered. */
export function AdditionalBody({ supplements, dateText, onPick, onBack }: { supplements: DaySupplement[]; dateText: string; onPick: (supplement: DaySupplement) => void; onBack: () => void }) {
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={`${dateText} · Fuera de tu pauta: no suma a las tomas previstas del día.`} title="Registrar otra toma" />
      <FormGroup>
        {supplements.map(s => (
          <ListRow key={s.id} icon={supplementIcon(s.iconKey)} onPress={() => onPick(s)} testID={`supplement-pick-${s.id}`} title={s.name}
            subtitle={s.archivedAt !== null ? 'Archivado' : s.version === null ? 'Sin pauta ese día' : undefined} />
        ))}
      </FormGroup>
    </View>
  );
}
export { stateLabels };
