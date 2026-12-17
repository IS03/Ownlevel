import { useEffect, useState } from 'react';
import { View, useWindowDimensions } from 'react-native';

import { useMobileApi } from '@/api';
import { fetchFoods, type PersonalFood } from '@/api/nutrition-food';
import { EQUIVALENCE_UNITS, SUPPLEMENT_FREQUENCIES, SUPPLEMENT_MOMENTS, SUPPLEMENT_UNITS } from '@/api/supplements';
import {
  AppText, Button, Chip, ChipGroup, FieldRow, FormGroup, InlineNotice, LinkRow, ListGroup, ListRow, SearchField, SectionHeader, SegmentedControl, Separator, Skeleton, SkeletonRows, spacing,
} from '@/design-system';
import { chipCell } from '@/design-system/selection';
import {
  addDays, formatDisplayDate, parseDisplayDate, frequencyHints, frequencyLabels, momentLabels, newSlotId, toggleWeekday, unitOptionLabel, unitText, weekdayLabels,
  type NutritionDraft, type ScheduleDraft, type ScheduleErrors,
} from './model';

type Props = { draft: ScheduleDraft; errors: ScheduleErrors; disabled: boolean; onChange: (draft: ScheduleDraft) => void; replacedNote?: string | null };

const options = <T extends string>(list: readonly T[], label: (v: T) => string) => list.map(value => ({ value, label: label(value) }));

/**
 * Schedule editor shared by creation and «Cambiar pauta». Editorial grouping (IDENTIDAD.md § Vidrio, estilo editorial): frequency,
 * then unit and takes together, then the two optional parts folded behind a row. Hairlines separate the groups; no cards.
 */
export function ScheduleForm({ draft, errors, disabled, onChange, replacedNote = null }: Props) {
  const set = (patch: Partial<ScheduleDraft>) => onChange({ ...draft, ...patch });
  const fontScale = useWindowDimensions().fontScale;
  const stacked = fontScale > 1.3;
  const customLabel = draft.customUnitLabel.trim() || null;
  const occasional = draft.frequency === 'occasional';
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Frecuencia" />
        <ChipGroup accessibilityLabel="Frecuencia" columns={2} disabled={disabled} onChange={frequency => set({ frequency })} options={options(SUPPLEMENT_FREQUENCIES, v => frequencyLabels[v])} value={draft.frequency} />
        <AppText muted variant="footnote">{frequencyHints[draft.frequency]}</AppText>
        {draft.frequency === 'weekdays' ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: spacing.xs, rowGap: spacing.sm }}>
              {weekdayLabels.map((day, bit) => (
                <Chip key={day} disabled={disabled} kind="toggle" label={day} onPress={() => set({ weekdays: toggleWeekday(draft.weekdays, bit) })} selected={(draft.weekdays & (1 << bit)) !== 0}
                  style={{ ...chipCell(stacked ? 3 : 7), flexBasis: stacked ? '30%' : '12%', paddingHorizontal: spacing.xs }} />
              ))}
            </View>
            {errors.weekdays ? <AppText accessibilityRole="alert" variant="footnote">{errors.weekdays}</AppText> : null}
          </View>
        ) : null}
      </View>

      <Separator />

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Unidad" subtitle="En qué se mide cada toma." />
        <ChipGroup accessibilityLabel="Unidad" columns={3} disabled={disabled} onChange={unit => set({ unit })} options={options(SUPPLEMENT_UNITS, unitOptionLabel)} value={draft.unit} />
        {draft.unit === 'custom' ? (
          <FormGroup>
            <FieldRow disabled={disabled} error={errors.customUnitLabel} label="Nombre de la unidad" maxLength={24} onChangeText={customUnitLabel => set({ customUnitLabel })} placeholder="Ej.: sobre, medida" value={draft.customUnitLabel} wide />
          </FormGroup>
        ) : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Tomas" subtitle={occasional ? 'Opcional: podés dejarlo sin tomas fijas.' : 'Cuándo y cuánto tomás.'} />
        {draft.slots.map((slot, index) => (
          <View key={slot.id} style={{ gap: spacing.sm }}>
            <View style={[{ gap: spacing.xs }, !stacked && { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }]}>
              <AppText accessibilityRole="header" variant="headline">{`Toma ${index + 1}`}</AppText>
              <Button disabled={disabled || (!occasional && draft.slots.length === 1)} label="Quitar toma" onPress={() => set({ slots: draft.slots.filter(s => s.id !== slot.id) })} variant="quiet" accessibilityLabel={`Quitar toma ${index + 1}`} />
            </View>
            <ChipGroup accessibilityLabel={`Momento de la toma ${index + 1}`} columns={2} disabled={disabled}
              onChange={moment => set({ slots: draft.slots.map(s => s.id === slot.id ? { ...s, moment } : s) })}
              options={options(SUPPLEMENT_MOMENTS, v => momentLabels[v])} value={slot.moment} />
            <FormGroup>
              <FieldRow disabled={disabled} error={errors.doses[slot.id]} keyboardType="decimal-pad" label="Cantidad" numeric
                onChangeText={dose => set({ slots: draft.slots.map(s => s.id === slot.id ? { ...s, dose } : s) })} unit={unitText(draft.unit, customLabel, 2)} value={slot.dose} />
              <FieldRow disabled={disabled} error={errors.times[slot.id]} keyboardType="numbers-and-punctuation" label="Hora" maxLength={5} numeric placeholder="Opcional"
                onChangeText={text => set({ slots: draft.slots.map(s => s.id === slot.id ? { ...s, localTime: text.trim() === '' ? null : text.trim() } : s) })} value={slot.localTime ?? ''} />
            </FormGroup>
          </View>
        ))}
        {errors.slots ? <AppText accessibilityRole="alert" variant="footnote">{errors.slots}</AppText> : null}
        <Button disabled={disabled || draft.slots.length >= 12} icon="plus" label="Agregar toma" onPress={() => set({ slots: [...draft.slots, { id: newSlotId(), slotKey: null, moment: 'morning', localTime: null, dose: '1' }] })} variant="secondary" />
      </View>

      <View>
        <Separator />
        <EquivalenceSection disabled={disabled} draft={draft} error={errors.equivalence} onChange={set} />
        <Separator />
        <NutritionSection disabled={disabled} draft={draft} error={errors.nutrition} note={replacedNote} onChange={nutrition => set({ nutrition })} />
        <Separator />
      </View>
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
              <ChipGroup accessibilityLabel="Unidad de la equivalencia" columns={3} disabled={disabled} onChange={equivalenceUnit => onChange({ equivalenceUnit })} options={options(EQUIVALENCE_UNITS, unitOptionLabel)} value={draft.equivalenceUnit} />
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
  const [other, setOther] = useState(value !== today && value !== tomorrow);
  const [text, setText] = useState(formatDisplayDate(value));
  const mode = other ? 'other' : value === today ? 'today' : 'tomorrow';
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title="Empieza" subtitle="Lo ya registrado no cambia." />
      <SegmentedControl accessibilityLabel="Empieza" disabled={disabled} options={DAY_OPTIONS} value={mode}
        onChange={next => {
          setOther(next === 'other');
          if (next === 'today') onChange(today); else if (next === 'tomorrow') onChange(tomorrow);
          else { setText(formatDisplayDate(value)); }
        }} />
      {mode === 'other' ? (
        <FormGroup>
          <FieldRow disabled={disabled} error={error} hint="Día/mes/año" keyboardType="numbers-and-punctuation" label="Fecha de inicio" maxLength={10} numeric placeholder="DD/MM/AAAA"
            onChangeText={next => { setText(next); const iso = parseDisplayDate(next); if (iso) onChange(iso); else onChange(''); }} value={text} />
        </FormGroup>
      ) : error ? <AppText accessibilityRole="alert" variant="footnote">{error}</AppText> : null}
    </View>
  );
}
