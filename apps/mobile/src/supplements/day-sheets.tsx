import { useState } from 'react';
import { View } from 'react-native';

import { useMobileApi } from '@/api';
import type { DaySupplement, SupplementEvent } from '@/api/supplements-day';
import { AppIcon, AppText, Button, InlineNotice, ListGroup, ListRow, SectionHeader, SheetHeader, spacing, TextField, useOwnlevelTheme } from '@/design-system';
import { useNutritionDayResource } from '@/nutrition/day-resource';
import type { SupplementController, SupplementState } from './controller';
import {
  additionalItem, amountInput, consumeItem, eventNutritionText, eventTimeText, mealValuesText, parseAmount, parseTimeInput, previewMealValues, stateLabels, unitLabelFor,
  type DayRow,
} from './day-model';
import { doseText, supplementIcon } from './model';
import { WriteStatus } from './shared';

/** What a sheet starts from: the occurrence (or the supplement, for an extra take) as the user saw it. Never refreshed under their hands. */
export type ConsumeTarget = { supplement: DaySupplement; row: DayRow | null; quantity: number };
type Choice = 'none' | 'create' | 'link' | null;

/** The sheet itself is one AppSheet owned by the day sheet; each step below is a body inside it, going back with `onBack`. */
type Common = { controller: SupplementController | null; state: SupplementState; date: string; origin: string; onBack: () => void };

function Selectable({ title, subtitle, selected, onPress, disabled, testID }: { title: string; subtitle?: string; selected: boolean; onPress: () => void; disabled?: boolean; testID?: string }) {
  const { colors } = useOwnlevelTheme();
  return (
    <ListRow accessibilityLabel={`${title}${selected ? ', elegida' : ''}`} chevron={false} disabled={disabled} onPress={onPress} subtitle={subtitle} testID={testID} title={title}
      trailing={selected ? <AppIcon color={colors.primary} name="check" size={20} /> : undefined} />
  );
}

/** The user's own meals of that day, from Nutrición's shared reading (one GET for the day, reused). Linking is by id, never by name. */
function LinkMeals({ date, mealId, onPick }: { date: string; mealId: string | null; onPick: (id: string) => void }) {
  const { client } = useMobileApi();
  const { state, refresh } = useNutritionDayResource(client, date);
  const current = state.status === 'ready' ? state.current : state.status === 'unavailable' ? state.previous : undefined;
  if (!current) {
    return state.status === 'loading'
      ? <AppText muted variant="footnote">Cargando tus comidas del día…</AppText>
      : <InlineNotice message="No pudimos cargar tus comidas de ese día."><Button label="Reintentar" onPress={() => void refresh()} variant="quiet" /></InlineNotice>;
  }
  const nutrition = current.data.nutrition;
  if (nutrition.status !== 'ok') return <InlineNotice message="No pudimos leer tus comidas de ese día, así que no podemos vincular una."><Button label="Reintentar" onPress={() => void refresh()} variant="quiet" /></InlineNotice>;
  const meals = nutrition.data.meals.filter(meal => meal.entryKind === 'meal');
  if (meals.length === 0) return <AppText muted variant="footnote">Ese día no tiene comidas tuyas para vincular.</AppText>;
  return (
    <ListGroup>
      {meals.map(meal => (
        <Selectable key={meal.id} onPress={() => onPick(meal.id)} selected={mealId === meal.id} subtitle={meal.calories === null ? undefined : `${Math.round(meal.calories)} kcal`}
          testID={`supplement-meal-${meal.id}`} title={meal.title || meal.description || 'Comida'} />
      ))}
    </ListGroup>
  );
}

/** A day with an imported historical summary does not admit detailed meals: the choice is supplement only. */
function useSummaryDay(date: string, enabled: boolean) {
  const { client } = useMobileApi();
  const { state } = useNutritionDayResource(enabled ? client : null, date);
  const current = state.status === 'ready' ? state.current : state.status === 'unavailable' ? state.previous : undefined;
  const nutrition = current?.data.nutrition;
  return nutrition?.status === 'ok' && nutrition.data.meals.some(meal => meal.entryKind === 'legacy_daily_summary');
}

// -------------------------------------------------------------------------------------------------------- consume

export function ConsumeBody({ controller, state, date, origin, onBack, target, past, changed, onReview, row, supplement }: Common & {
  target: ConsumeTarget; past: boolean; /** The occurrence changed after the sheet opened. */ changed: boolean; onReview: () => void; row: DayRow | null; supplement: DaySupplement;
}) {
  const version = supplement.version;
  const link = version?.nutrition ?? null;
  const unit = row?.occurrence.unit ?? version?.unit ?? 'serving', label = row?.occurrence.customUnitLabel ?? version?.customUnitLabel ?? null;
  const [quantity, setQuantity] = useState(amountInput(target.quantity));
  const [time, setTime] = useState('');
  const [choice, setChoice] = useState<Choice>(null);
  const [mealId, setMealId] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const historical = useSummaryDay(date, link !== null);
  const amount = parseAmount(quantity), declared = parseTimeInput(time);
  const preview = link && amount !== null ? previewMealValues(link.food, link.quantityPerUnit, amount) : null;
  const busy = state.write !== 'idle';
  const needsChoice = link !== null;
  const ready = amount !== null && declared !== undefined && (!needsChoice || choice === 'none' || (choice === 'create' && preview !== null && !historical) || (choice === 'link' && mealId !== null && !historical));
  const save = () => {
    setSubmitted(true);
    if (!ready || amount === null || declared === undefined || changed) return;
    const nutrition = choice === 'create' ? { mode: 'create' as const } : choice === 'link' && mealId ? { mode: 'link' as const, mealId } : undefined;
    const item = row ? consumeItem(row, amount, declared, nutrition) : additionalItem(supplement, amount, declared, nutrition);
    if (item) void controller?.submit({ operation: 'register', date, items: [item] }, origin);
  };
  const where = row ? `${doseText(row.occurrence.dose, row.occurrence.unit, row.occurrence.customUnitLabel)} previstos` : 'Fuera de tu pauta';
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={where} title={supplement.name} />
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      {changed ? (
        <InlineNotice message="Esta toma cambió mientras la registrabas. Revisá lo último antes de guardar.">
          <Button label="Ver lo actual" onPress={onReview} testID="supplement-review-take" variant="quiet" />
        </InlineNotice>
      ) : null}
      <TextField disabled={busy} error={submitted && amount === null ? 'Poné una cantidad mayor que cero.' : undefined} keyboardType="decimal-pad" label="Cantidad"
        numeric onChangeText={setQuantity} unit={unitLabelFor(unit, label, amount ?? 2)} value={quantity} />
      <TextField disabled={busy} error={submitted && declared === undefined ? 'Escribila como 08:30.' : undefined} hint={past ? 'Este día ya pasó: sin hora queda como hora no registrada.' : 'Sin hora se guarda la del registro.'}
        keyboardType="numbers-and-punctuation" label="Hora (opcional)" numeric onChangeText={setTime} placeholder="08:30" value={time} />
      {link ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader subtitle={`Tiene ${link.food.name} vinculado. Elegí qué pasa con tu día: por defecto no suma nada.`} title="Nutrición" />
          <ListGroup>
            <Selectable disabled={busy} onPress={() => setChoice('none')} selected={choice === 'none'} testID="supplement-choice-none" title="Solo suplemento" subtitle="No cambia tus comidas." />
            <Selectable disabled={busy || preview === null || historical} onPress={() => setChoice('create')} selected={choice === 'create'} testID="supplement-choice-create"
              title="Registrar también como comida" subtitle={preview ? `Suma ${mealValuesText(preview)}` : 'Con esa cantidad no suma calorías.'} />
            <Selectable disabled={busy || historical} onPress={() => setChoice('link')} selected={choice === 'link'} testID="supplement-choice-link"
              title="Ya lo registré en una comida" subtitle="La vinculás, sin sumar de nuevo." />
          </ListGroup>
          {historical ? <AppText muted variant="footnote">Ese día tiene un resumen histórico: solo se puede registrar como suplemento.</AppText> : null}
          {choice === 'link' && !historical ? <LinkMeals date={date} mealId={mealId} onPick={setMealId} /> : null}
          {submitted && needsChoice && choice === null ? <AppText accessibilityRole="alert" variant="footnote">Elegí una opción antes de registrar.</AppText> : null}
        </View>
      ) : null}
      <Button disabled={busy || changed} label="Registrar" loading={state.write === 'pending'} onPress={save} testID="supplement-consume-save" />
    </View>
  );
}

// -------------------------------------------------------------------------------------------------------- correct

export function CorrectBody({ controller, state, date, origin, onBack, supplement, event, changed, onReview }: Common & { supplement: DaySupplement; event: SupplementEvent; changed: boolean; onReview: () => void }) {
  const [quantity, setQuantity] = useState(amountInput(event.quantity ?? 0));
  const [time, setTime] = useState(event.declaredTime ?? '');
  const [submitted, setSubmitted] = useState(false);
  const amount = parseAmount(quantity), declared = parseTimeInput(time);
  const nutrition = event.nutrition;
  // A meal this take created and that was edited elsewhere cannot be rescaled from here: the server refuses it and changes nothing.
  const blockedMeal = nutrition?.mode === 'created' && nutrition.mealAvailable && nutrition.mealChangedElsewhere;
  const busy = state.write !== 'idle';
  const save = () => {
    setSubmitted(true);
    if (amount === null || declared === undefined || changed || blockedMeal) return;
    void controller?.submit({ operation: 'correct', date, eventId: event.id, expectedUpdatedAt: event.updatedAt, quantity: amount, declaredTime: declared }, origin);
  };
  const unit = event.unit ?? 'serving';
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={`${doseText(event.quantity ?? 0, unit, event.customUnitLabel)} · ${eventTimeText(event)}`} title={`Corregir ${supplement.name}`} />
      {controller ? <WriteStatus controller={controller} state={state} /> : null}
      {changed ? (
        <InlineNotice message="Este registro cambió mientras lo corregías. Revisá lo último antes de guardar.">
          <Button label="Ver lo actual" onPress={onReview} testID="supplement-review-event" variant="quiet" />
        </InlineNotice>
      ) : null}
      <TextField disabled={busy} error={submitted && amount === null ? 'Poné una cantidad mayor que cero.' : undefined} keyboardType="decimal-pad" label="Cantidad" numeric
        onChangeText={setQuantity} unit={unitLabelFor(unit, event.customUnitLabel, amount ?? 2)} value={quantity} />
      <TextField disabled={busy} error={submitted && declared === undefined ? 'Escribila como 08:30.' : undefined} hint="Vacío quita la hora declarada." keyboardType="numbers-and-punctuation"
        label="Hora (opcional)" numeric onChangeText={setTime} placeholder="08:30" value={time} />
      {nutrition ? (
        <AppText muted variant="footnote">
          {nutrition.mode === 'linked' ? 'Está vinculado a una de tus comidas: la comida no cambia.'
            : blockedMeal ? 'La comida que creó esta toma cambió en Nutrición, así que no se puede corregir desde acá.'
            : !nutrition.mealAvailable ? 'La comida que creó ya no está disponible: se corrige solo el registro.'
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
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle={subtitle} title={title} />
      {controller && state.write !== 'idle' ? <WriteStatus controller={controller} state={state} /> : null}
      <ListGroup>
        {actions.map(action => (
          <ListRow key={action.key} chevron={false} disabled={action.disabled || state.write !== 'idle'} onPress={action.onPress} subtitle={action.subtitle} testID={`supplement-action-${action.key}`} title={action.label} />
        ))}
      </ListGroup>
    </View>
  );
}

/** Choosing the supplement of an extra take (outside the schedule); only active ones with a configuration. */
export function AdditionalBody({ supplements, onPick, onBack }: { supplements: DaySupplement[]; onPick: (supplement: DaySupplement) => void; onBack: () => void }) {
  return (
    <View style={{ gap: spacing.lg, padding: spacing.lg, paddingBottom: spacing.xl }}>
      <SheetHeader backLabel="Volver" inset={false} onBack={onBack} subtitle="Fuera de tu pauta: no suma a las tomas previstas del día." title="Registrar otra toma" />
      <ListGroup>
        {supplements.map(s => (
          <ListRow key={s.id} icon={supplementIcon(s.iconKey)} onPress={() => onPick(s)} testID={`supplement-pick-${s.id}`} title={s.name} />
        ))}
      </ListGroup>
    </View>
  );
}
export { stateLabels };
