import { useEffect, useState, type ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useMobileApi } from '@/api';
import { fetchFoods, type PersonalFood } from '@/api/nutrition-food';
import { EQUIVALENCE_UNITS, SUPPLEMENT_FREQUENCIES, SUPPLEMENT_MOMENTS, SUPPLEMENT_UNITS } from '@/api/supplements';
import {
  AppText, brandTokens, Button, Chip, FieldRow, FormGroup, InlineNotice, LinkRow, ListGroup, ListRow, SearchField, SectionHeader, SegmentedControl, Skeleton, SkeletonRows, spacing,
} from '@/design-system';
import { chipCell } from '@/design-system/selection';
import {
  addDays, draftTotalText, frequencyLabels, momentLabels, newSlotId, toggleWeekday, unitOptionLabel, unitText, weekdayLabels,
  type NutritionDraft, type ScheduleDraft, type ScheduleErrors, type SlotDraft,
} from './model';
import { ChoiceMenu } from './choice-menu';
import { FormCard } from './form-card';
import { NativeDate } from './native-date';
import { QuantityField } from './quantity-field';
import { TimeField } from './time-field';
import { TakeAction } from './take-action';

type Props = { draft: ScheduleDraft; errors: ScheduleErrors; disabled: boolean; onChange: (draft: ScheduleDraft) => void; replacedNote?: string | null;
  /** The row that says when the schedule starts, first in the same group. */
  start?: ReactNode;
};

const options = <T extends string>(list: readonly T[], label: (v: T) => string) => list.map(value => ({ value, label: label(value) }));

/**
 * Schedule editor shared by creation and «Cambiar pauta» (#1017): when and in what unit, one group per take with its moment, dose and
 * time, and the two optional parts folded behind «Más opciones». Layout only: the draft, its validation and what is sent are the model's.
 */
export function ScheduleForm({ draft, errors, disabled, onChange, replacedNote = null, start }: Props) {
  const set = (patch: Partial<ScheduleDraft>) => onChange({ ...draft, ...patch });
  const [more, setMore] = useState(false);
  const fontScale = useWindowDimensions().fontScale;
  const stacked = fontScale > 1.3;
  const customLabel = draft.customUnitLabel.trim() || null;
  const occasional = draft.frequency === 'occasional';
  const open = more || Boolean(errors.equivalence || errors.nutrition);
  const setSlot = (id: string, patch: Partial<SlotDraft>) => set({ slots: draft.slots.map(s => s.id === id ? { ...s, ...patch } : s) });
  const canRemove = occasional || draft.slots.length > 1;
  return (
    <View style={{ gap: spacing.xl }}>
      <FormCard testID="supplement-schedule-card">
        {start}
        <ChoiceMenu label="Frecuencia" disabled={disabled} onChange={frequency => set({ frequency })} choices={options(SUPPLEMENT_FREQUENCIES, v => frequencyLabels[v])} value={draft.frequency} />
        {draft.frequency === 'weekdays' ? (
          <View style={{ gap: spacing.sm, paddingVertical: spacing.md }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xs, rowGap: spacing.sm }}>
              {weekdayLabels.map((day, bit) => (
                <Chip key={day} disabled={disabled} kind="toggle" label={day} onPress={() => set({ weekdays: toggleWeekday(draft.weekdays, bit) })} selected={(draft.weekdays & (1 << bit)) !== 0}
                  style={{ ...chipCell(stacked ? 3 : 7), flexBasis: stacked ? '30%' : '12%', paddingHorizontal: spacing.xs }} />
              ))}
            </View>
            {errors.weekdays ? <AppText accessibilityRole="alert" variant="footnote">{errors.weekdays}</AppText> : null}
          </View>
        ) : null}
        <ChoiceMenu label="Unidad" disabled={disabled} onChange={unit => set({ unit })} choices={options(SUPPLEMENT_UNITS, unitOptionLabel)} value={draft.unit} />
        {draft.unit === 'custom' ? (
          <FieldRow disabled={disabled} error={errors.customUnitLabel} label="Nombre de la unidad" maxLength={24} onChangeText={customUnitLabel => set({ customUnitLabel })} placeholder="Ej.: sobre, medida" value={draft.customUnitLabel} wide />
        ) : null}
      </FormCard>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Tomas" subtitle={draftTotalText(draft) ?? undefined} />
        {draft.slots.map((slot, index) => (
          <FormCard key={slot.id} testID={`supplement-take-${index + 1}`}>
            <View style={{ alignItems: 'center', flexDirection: 'row', gap: spacing.md, justifyContent: 'space-between', minHeight: brandTokens.layout.minTouch }}>
              <AppText accessibilityRole="header" numeric variant="headline">{`Toma ${index + 1}`}</AppText>
              {/* The only take of a fixed schedule cannot be removed: it shows no menu instead of a dead one. */}
              {canRemove ? <TakeAction index={index + 1} disabled={disabled} onRemove={() => set({ slots: draft.slots.filter(s => s.id !== slot.id) })} /> : null}
            </View>
            <ChoiceMenu label="Momento" disabled={disabled} onChange={moment => setSlot(slot.id, { moment })} choices={options(SUPPLEMENT_MOMENTS, v => momentLabels[v])} value={slot.moment} />
            <QuantityField disabled={disabled} error={errors.doses[slot.id]} index={index + 1} onChange={dose => setSlot(slot.id, { dose })} unit={unitText(draft.unit, customLabel, 2)} value={slot.dose} />
            <TimeField disabled={disabled} value={slot.localTime} onChange={localTime => setSlot(slot.id, { localTime })} />
          </FormCard>
        ))}
        {errors.slots ? <AppText accessibilityRole="alert" variant="footnote">{errors.slots}</AppText> : null}
        <Button disabled={disabled || draft.slots.length >= 12} icon="plus" label="Agregar toma" variant="secondary"
          onPress={() => set({ slots: [...draft.slots, { id: newSlotId(), slotKey: null, moment: 'morning', localTime: null, dose: '1' }] })} />
      </View>

      <FormCard testID="supplement-more-options">
        <LinkRow expanded={open} kind="disclosure" label="Más opciones" onPress={() => setMore(!more)} />
        {open ? <EquivalenceSection disabled={disabled} draft={draft} error={errors.equivalence} onChange={set} /> : null}
        {open ? <NutritionSection disabled={disabled} draft={draft} error={errors.nutrition} note={replacedNote} onChange={nutrition => set({ nutrition })} /> : null}
      </FormCard>
    </View>
  );
}

/**
 * An optional part of the form behind a disclosure row. It starts open when it already has a value and stays as the user
 * left it; an error always opens it. Closed, the row shows what it holds.
 */
function useFold(hasValue: boolean, error?: string) {
  const [chosen, setChosen] = useState<boolean | null>(null);
  const open = Boolean(error) || (chosen ?? hasValue);
  return { open, toggle: () => setChosen(!open), keepOpen: () => setChosen(true) };
}

function EquivalenceSection({ draft, error, disabled, onChange }: { draft: ScheduleDraft; error?: string; disabled: boolean; onChange: (patch: Partial<ScheduleDraft>) => void }) {
  const fold = useFold(draft.equivalenceOn, error);
  const customLabel = draft.customUnitLabel.trim() || null;
  const unit = unitText(draft.unit, customLabel, 1) || 'unidad';
  const quantity = draft.equivalenceQuantity.trim();
  const summary = !draft.equivalenceOn ? 'Sin equivalencia'
    : quantity ? `1 ${unit} = ${quantity} ${unitText(draft.equivalenceUnit, null, 2)}` : 'Falta la cantidad';
  return (
    <View>
      <LinkRow expanded={fold.open} kind="disclosure" label="Equivalencia" numeric onPress={fold.toggle} testID="supplement-equivalence-section" value={fold.open ? undefined : summary} />
      {fold.open ? (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
          <AppText muted variant="footnote">Opcional: cuánto trae cada unidad, por ejemplo 1 cápsula = 500 mg.</AppText>
          <View style={{ flexDirection: 'row' }}>
            <Chip disabled={disabled} kind="toggle" label="Agregar equivalencia" onPress={() => { fold.keepOpen(); onChange({ equivalenceOn: !draft.equivalenceOn }); }} selected={draft.equivalenceOn} />
          </View>
          {draft.equivalenceOn ? (
            <View style={{ gap: spacing.sm }}>
              <FormGroup>
                <FieldRow disabled={disabled} error={error} keyboardType="decimal-pad" label={`1 ${unit} equivale a`} numeric onChangeText={equivalenceQuantity => onChange({ equivalenceQuantity })} value={draft.equivalenceQuantity} />
              </FormGroup>
              <ChoiceMenu label="Unidad de la equivalencia" disabled={disabled} onChange={equivalenceUnit => onChange({ equivalenceUnit })} choices={options(EQUIVALENCE_UNITS, unitOptionLabel)} value={draft.equivalenceUnit} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Optional link to an own food of the Nutrition library (calories and macros from that food, with an explicit factor).
 * Keep needs the same unit and label; replacing or removing is an explicit choice. A note about the link (a scheduled food
 * being replaced, a link to choose again) stays visible with the section closed.
 */
function NutritionSection({ draft, error, disabled, note, onChange }: { draft: ScheduleDraft; error?: string; disabled: boolean; note: string | null; onChange: (n: NutritionDraft) => void }) {
  const n = draft.nutrition;
  const fold = useFold(n.mode !== 'none', error);
  const [picking, setPicking] = useState(false);
  const customLabel = draft.customUnitLabel.trim() || null;
  const modes = [
    { value: 'none' as const, label: 'Sin alimento' },
    ...(n.mode === 'keep' ? [{ value: 'keep' as const, label: 'Conservar' }] : []),
    { value: 'food' as const, label: 'Elegir alimento' },
  ];
  const summary = n.mode === 'none' ? 'Sin alimento' : n.food.name || 'Falta elegirlo';
  return (
    <View>
      <LinkRow expanded={fold.open} kind="disclosure" label="Alimento vinculado" onPress={fold.toggle} testID="supplement-nutrition-section" value={fold.open ? undefined : summary} />
      {note ? <AppText muted style={{ paddingBottom: spacing.md }} variant="footnote">{note}</AppText> : null}
      {fold.open ? (
        <View style={{ gap: spacing.sm, paddingBottom: spacing.lg }}>
          <AppText muted variant="footnote">Opcional: al registrar una toma vas a poder elegir si aporta calorías y macros a tu día.</AppText>
          <SegmentedControl accessibilityLabel="Alimento vinculado" disabled={disabled} options={modes} value={n.mode}
            onChange={mode => {
              fold.keepOpen();
              if (mode === 'none') { setPicking(false); onChange({ mode: 'none' }); }
              else if (mode === 'food') { setPicking(true); if (n.mode !== 'food') onChange({ mode: 'food', food: { foodId: '', name: '', servingUnit: '', version: '' }, quantityPerUnit: '' }); }
            }} />
          {n.mode === 'keep' ? (
            <ListGroup><ListRow subtitle={`${n.quantityPerUnit} ${n.food.servingUnit} por 1 ${unitText(draft.unit, customLabel, 1) || 'unidad'} · el mismo que tenía esa pauta`} title={n.food.name} /></ListGroup>
          ) : null}
          {n.mode === 'food' && n.food.foodId ? (
            <View style={{ gap: spacing.sm }}>
              <FormGroup>
                <ListRow chevron icon="nutrition" onPress={() => setPicking(true)} subtitle="Tocá para cambiarlo" title={n.food.name} />
                <FieldRow disabled={disabled} error={error} keyboardType="decimal-pad" label={`Alimento por 1 ${unitText(draft.unit, customLabel, 1) || 'unidad'}`} numeric
                  onChangeText={quantityPerUnit => onChange({ ...n, quantityPerUnit })} unit={n.food.servingUnit} value={n.quantityPerUnit} />
              </FormGroup>
            </View>
          ) : null}
          {error && !(n.mode === 'food' && n.food.foodId) ? <AppText accessibilityRole="alert" variant="footnote">{error}</AppText> : null}
          {picking && n.mode === 'food' ? (
            <FoodPicker onPick={food => { setPicking(false); onChange({ mode: 'food', food: { foodId: food.id, name: food.name, servingUnit: food.servingUnit, version: food.version }, quantityPerUnit: n.quantityPerUnit }); }} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function FoodPicker({ onPick }: { onPick: (food: PersonalFood) => void }) {
  const { client } = useMobileApi();
  const [query, setQuery] = useState('');
  const [state, setState] = useState<{ status: 'loading' } | { status: 'error' } | { status: 'ready'; foods: PersonalFood[] }>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!client) return undefined;
    const life = new AbortController();
    fetchFoods(client, 'active', '', life.signal).then(
      result => { if (!life.signal.aborted) setState(result.status === 'ok' ? { status: 'ready', foods: result.data.foods } : { status: 'error' }); },
      () => { if (!life.signal.aborted) setState({ status: 'error' }); },
    );
    return () => life.abort();
  }, [client, attempt]);
  if (state.status === 'loading') return <Skeleton label="Cargando tus alimentos" testID="supplement-food-loading"><SkeletonRows count={4} /></Skeleton>;
  if (state.status === 'error') return <InlineNotice message="No pudimos cargar tus alimentos."><Button label="Reintentar" onPress={() => { setState({ status: 'loading' }); setAttempt(a => a + 1); }} variant="quiet" /></InlineNotice>;
  const needle = query.trim().toLowerCase();
  // The server rejects a food without calories (FOOD_WITHOUT_CALORIES): it is not offered.
  const foods = state.foods.filter(food => (food.calories ?? 0) > 0 && (needle === '' || food.name.toLowerCase().includes(needle)));
  return (
    <View style={{ gap: spacing.sm }}>
      <SearchField label="Buscar alimento" onChange={setQuery} value={query} />
      {foods.length === 0
        ? <AppText muted variant="subheadline">{state.foods.length === 0 ? 'Todavía no tenés alimentos propios. Podés crearlos desde Nutrición.' : 'No hay alimentos con ese nombre.'}</AppText>
        : <ListGroup>{foods.map(food => <ListRow key={food.id} chevron onPress={() => onPick(food)} subtitle={`${food.servingQuantity} ${food.servingUnit}`} title={food.name} />)}</ListGroup>}
    </View>
  );
}

const DAY_OPTIONS = [{ value: 'today' as const, label: 'Hoy' }, { value: 'tomorrow' as const, label: 'Mañana' }, { value: 'other' as const, label: 'Otra fecha' }];

/**
 * Effective date of a schedule: today, tomorrow or a later date. The date is an absolute civil date chosen once: it never
 * slides when midnight passes (a stale one is reported by validation instead of silently moved).
 */
export function EffectiveDateField({ today, value, disabled, error, onChange }: { today: string; value: string; disabled: boolean; error?: string; onChange: (date: string) => void }) {
  const tomorrow = addDays(today, 1);
  const [picker, setPicker] = useState(false);
  const mode = value === today ? 'today' : value === tomorrow ? 'tomorrow' : 'other';
  return (
    <View style={{ gap: spacing.sm }}>
      <ChoiceMenu label="Empieza" disabled={disabled} choices={DAY_OPTIONS} value={mode}
        onChange={next => {
          if (next === 'today') onChange(today); else if (next === 'tomorrow') onChange(tomorrow);
          else setPicker(true);
        }} />
      {picker ? <NativeDate value={value} minimum={today} onChange={onChange} onClose={() => setPicker(false)} /> : null}
      {error ? <AppText accessibilityRole="alert" variant="footnote">{error}</AppText> : null}
    </View>
  );
}
