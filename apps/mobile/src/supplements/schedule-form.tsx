import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { useMobileApi } from '@/api';
import { fetchFoods, type PersonalFood } from '@/api/nutrition-food';
import { EQUIVALENCE_UNITS, SUPPLEMENT_FREQUENCIES, SUPPLEMENT_MOMENTS, SUPPLEMENT_UNITS } from '@/api/supplements';
import {
  AppText, Button, Chip, ChipGroup, InlineNotice, ListGroup, ListRow, LoadingState, SearchField, SectionHeader, SegmentedControl, spacing,
  TextField,
} from '@/design-system';
import {
  addDays, formatDisplayDate, parseDisplayDate, frequencyHints, frequencyLabels, momentLabels, newSlotId, toggleWeekday, unitOptionLabel, unitText, weekdayLabels,
  type NutritionDraft, type ScheduleDraft, type ScheduleErrors,
} from './model';

type Props = { draft: ScheduleDraft; errors: ScheduleErrors; disabled: boolean; onChange: (draft: ScheduleDraft) => void; replacedNote?: string | null };

const options = <T extends string>(list: readonly T[], label: (v: T) => string) => list.map(value => ({ value, label: label(value) }));

/** Schedule editor shared by creation and «Cambiar pauta»: frequency, unit, takes, equivalence and the linked own food. */
export function ScheduleForm({ draft, errors, disabled, onChange, replacedNote = null }: Props) {
  const set = (patch: Partial<ScheduleDraft>) => onChange({ ...draft, ...patch });
  const customLabel = draft.customUnitLabel.trim() || null;
  const occasional = draft.frequency === 'occasional';
  return (
    <View style={{ gap: spacing.xl }}>
      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Frecuencia" />
        <ChipGroup accessibilityLabel="Frecuencia" disabled={disabled} onChange={frequency => set({ frequency })} options={options(SUPPLEMENT_FREQUENCIES, v => frequencyLabels[v])} value={draft.frequency} />
        <AppText muted variant="footnote">{frequencyHints[draft.frequency]}</AppText>
        {draft.frequency === 'weekdays' ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {weekdayLabels.map((day, bit) => (
                <Chip key={day} disabled={disabled} kind="toggle" label={day} onPress={() => set({ weekdays: toggleWeekday(draft.weekdays, bit) })} selected={(draft.weekdays & (1 << bit)) !== 0} />
              ))}
            </View>
            {errors.weekdays ? <AppText accessibilityRole="alert" variant="footnote">{errors.weekdays}</AppText> : null}
          </View>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Unidad" subtitle="En qué se mide cada toma." />
        <ChipGroup accessibilityLabel="Unidad" disabled={disabled} onChange={unit => set({ unit })} options={options(SUPPLEMENT_UNITS, unitOptionLabel)} value={draft.unit} />
        {draft.unit === 'custom' ? (
          <TextField disabled={disabled} error={errors.customUnitLabel} label="Nombre de la unidad" maxLength={24} onChangeText={customUnitLabel => set({ customUnitLabel })} placeholder="Ej.: sobre, medida" value={draft.customUnitLabel} />
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Tomas" subtitle={occasional ? 'Opcional: podés dejarlo sin tomas fijas.' : 'Cuándo y cuánto tomás.'} />
        {draft.slots.map((slot, index) => (
          <View key={slot.id} style={{ gap: spacing.sm }}>
            <ChipGroup accessibilityLabel={`Momento de la toma ${index + 1}`} disabled={disabled}
              onChange={moment => set({ slots: draft.slots.map(s => s.id === slot.id ? { ...s, moment } : s) })}
              options={options(SUPPLEMENT_MOMENTS, v => momentLabels[v])} value={slot.moment} />
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <TextField disabled={disabled} error={errors.doses[slot.id]} keyboardType="decimal-pad" label="Cantidad" numeric style={{ flex: 1 }}
                onChangeText={dose => set({ slots: draft.slots.map(s => s.id === slot.id ? { ...s, dose } : s) })} unit={unitText(draft.unit, customLabel, 2)} value={slot.dose} />
              <TextField disabled={disabled} error={errors.times[slot.id]} keyboardType="numbers-and-punctuation" label="Hora" maxLength={5} numeric placeholder="Opcional" style={{ flex: 1 }}
                onChangeText={text => set({ slots: draft.slots.map(s => s.id === slot.id ? { ...s, localTime: text.trim() === '' ? null : text.trim() } : s) })} value={slot.localTime ?? ''} />
            </View>
            <Button disabled={disabled || (!occasional && draft.slots.length === 1)} label="Quitar toma" onPress={() => set({ slots: draft.slots.filter(s => s.id !== slot.id) })} variant="quiet" />
          </View>
        ))}
        {errors.slots ? <AppText accessibilityRole="alert" variant="footnote">{errors.slots}</AppText> : null}
        <Button disabled={disabled || draft.slots.length >= 12} icon="plus" label="Agregar toma" onPress={() => set({ slots: [...draft.slots, { id: newSlotId(), slotKey: null, moment: 'morning', localTime: null, dose: '1' }] })} variant="secondary" />
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Equivalencia" subtitle="Opcional: cuánto trae cada unidad, por ejemplo 1 cápsula = 500 mg." />
        <Chip disabled={disabled} kind="toggle" label="Agregar equivalencia" onPress={() => set({ equivalenceOn: !draft.equivalenceOn })} selected={draft.equivalenceOn} />
        {draft.equivalenceOn ? (
          <View style={{ gap: spacing.sm }}>
            <TextField disabled={disabled} error={errors.equivalence} keyboardType="decimal-pad" label={`1 ${unitText(draft.unit, customLabel, 1) || 'unidad'} equivale a`} numeric onChangeText={equivalenceQuantity => set({ equivalenceQuantity })} value={draft.equivalenceQuantity} />
            <ChipGroup accessibilityLabel="Unidad de la equivalencia" disabled={disabled} onChange={equivalenceUnit => set({ equivalenceUnit })} options={options(EQUIVALENCE_UNITS, unitOptionLabel)} value={draft.equivalenceUnit} />
          </View>
        ) : null}
      </View>

      <NutritionSection disabled={disabled} draft={draft} error={errors.nutrition} note={replacedNote} onChange={nutrition => set({ nutrition })} />
    </View>
  );
}

/**
 * Optional link to an own food of the Nutrition library (calories and macros from that food, with an explicit factor).
 * Keep needs the same unit and label; replacing or removing is an explicit choice.
 */
function NutritionSection({ draft, error, disabled, note, onChange }: { draft: ScheduleDraft; error?: string; disabled: boolean; note: string | null; onChange: (n: NutritionDraft) => void }) {
  const n = draft.nutrition;
  const [picking, setPicking] = useState(false);
  const customLabel = draft.customUnitLabel.trim() || null;
  const modes = [
    { value: 'none' as const, label: 'Sin alimento' },
    ...(n.mode === 'keep' ? [{ value: 'keep' as const, label: 'Conservar' }] : []),
    { value: 'food' as const, label: 'Elegir alimento' },
  ];
  return (
    <View style={{ gap: spacing.sm }}>
      <SectionHeader title="Alimento vinculado" subtitle="Opcional: al registrar una toma vas a poder elegir si aporta calorías y macros a tu día." />
      {note ? <AppText muted variant="footnote">{note}</AppText> : null}
      <SegmentedControl accessibilityLabel="Alimento vinculado" disabled={disabled} options={modes} value={n.mode}
        onChange={mode => {
          if (mode === 'none') { setPicking(false); onChange({ mode: 'none' }); }
          else if (mode === 'food') { setPicking(true); if (n.mode !== 'food') onChange({ mode: 'food', food: { foodId: '', name: '', servingUnit: '', version: '' }, quantityPerUnit: '' }); }
        }} />
      {n.mode === 'keep' ? (
        <ListGroup><ListRow subtitle={`${n.quantityPerUnit} ${n.food.servingUnit} por 1 ${unitText(draft.unit, customLabel, 1) || 'unidad'} · el mismo que tenía esa pauta`} title={n.food.name} /></ListGroup>
      ) : null}
      {n.mode === 'food' && n.food.foodId ? (
        <View style={{ gap: spacing.sm }}>
          <ListGroup><ListRow chevron icon="nutrition" onPress={() => setPicking(true)} subtitle="Tocá para cambiarlo" title={n.food.name} /></ListGroup>
          <TextField disabled={disabled} error={error} keyboardType="decimal-pad" label={`Alimento por 1 ${unitText(draft.unit, customLabel, 1) || 'unidad'}`} numeric
            onChangeText={quantityPerUnit => onChange({ ...n, quantityPerUnit })} unit={n.food.servingUnit} value={n.quantityPerUnit} />
        </View>
      ) : null}
      {error && !(n.mode === 'food' && n.food.foodId) ? <AppText accessibilityRole="alert" variant="footnote">{error}</AppText> : null}
      {picking && n.mode === 'food' ? (
        <FoodPicker onPick={food => { setPicking(false); onChange({ mode: 'food', food: { foodId: food.id, name: food.name, servingUnit: food.servingUnit, version: food.version }, quantityPerUnit: n.quantityPerUnit }); }} />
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
  if (state.status === 'loading') return <LoadingState label="Cargando tus alimentos" />;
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
        <TextField disabled={disabled} error={error} hint="Día/mes/año" keyboardType="numbers-and-punctuation" label="Fecha de inicio" maxLength={10} numeric placeholder="DD/MM/AAAA"
          onChangeText={next => { setText(next); const iso = parseDisplayDate(next); if (iso) onChange(iso); else onChange(''); }} value={text} />
      ) : error ? <AppText accessibilityRole="alert" variant="footnote">{error}</AppText> : null}
    </View>
  );
}
