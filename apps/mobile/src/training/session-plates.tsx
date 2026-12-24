import { useState } from 'react';
import { Keyboard, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useMobileAuth } from '@/auth';
import { AppText, Button, Chip, LinkRow, Separator, spacing } from '@/design-system';
import { haptics } from '@/platform/haptics';

import { completionValues, type SessionExerciseDraft } from './active-session-model';
import { ExerciseChoiceMenu } from './exercise-choice-menu';
import { BAR_OPTIONS, PLATE_OPTIONS, kg, loadOf, platesFor, resultLabel, sideLabel, togglePlate, warmupGuide, type PlateSetup } from './plates';
import { usePlates } from './plates-storage';
import { RoutineEditorSheet } from './routine-editor-sheet';
import { RoutineSheetButton } from './routine-sheet-button';

type Sets = SessionExerciseDraft['sets'];
const loadsOf = (sets: Sets) => sets.map(set => loadOf(completionValues(set).weight));

/**
 * The plates of the next set, in one row of the exercise. The row stays while the weight is being typed, so the fields below never
 * jump; a pending set without a load says so instead of borrowing the one of another set.
 */
export function SessionPlates({ name, onOpenChange, sets }: { name: string; onOpenChange: (open: boolean) => void; sets: Sets }) {
  const { session } = useMobileAuth();
  const { snapshot: { persistenceFailed, preferences: setup, status }, store } = usePlates(session?.user.id);
  const [open, setOpen] = useState(false), [mounted, setMounted] = useState(false);
  const loads = loadsOf(sets);
  const pending = sets.findIndex(set => !set.isCompleted), load = (pending < 0 ? loads.findLast(value => value !== null) : loads[pending]) ?? null;
  if (!store) return null;
  const ready = setup.bar !== null && setup.plates.length > 0;
  const value = status === 'loading' ? '' : status === 'unreadable' ? 'No disponible ahora' : !ready ? 'Configurar' : load === null ? 'Sin carga' : resultLabel(platesFor(load, setup.bar!, setup.plates));
  const label = load === null ? 'Discos' : `Discos para ${kg(load)}`;
  return <>
    <LinkRow label={label} value={value} numeric testID="session-plates" accessibilityHint="Abre la calculadora de discos"
      accessibilityLabel={[label, spoken(value), ready && status !== 'loading' && status !== 'unreadable' ? `con tu barra de ${kg(setup.bar!)}` : ''].filter(Boolean).join(', ')}
      onPress={() => { Keyboard.dismiss(); haptics.selection(); setMounted(true); setOpen(true); onOpenChange(true); }} />
    {mounted ? <RoutineEditorSheet open={open} pending={false} onClose={() => setOpen(false)} onDismissed={() => { setMounted(false); onOpenChange(false); }}>
      <View style={styles.root} testID="plates-sheet">
        <View style={styles.header}>
          <View style={styles.flex}><AppText accessibilityRole="header" variant="title2">Discos</AppText><AppText muted variant="footnote">{name}</AppText></View>
          <RoutineSheetButton label="Cerrar discos" icon="close" onPress={() => setOpen(false)} />
        </View>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          {status === 'loading' ? null : status === 'unreadable' ? <View style={styles.start}>
            <AppText>No pudimos leer tu barra y tus discos en este dispositivo. No cambiamos nada.</AppText>
            <Button label="Reintentar" variant="quiet" onPress={() => void store.load()} />
          </View> : <>
            {ready ? <Builds sets={sets} setup={setup} /> : <AppText>Decinos cuánto pesa tu barra y qué discos tenés para armar cada carga.</AppText>}
            {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
            <Setup setup={setup} onChange={change => void store.update(change)} />
          </>}
        </ScrollView>
      </View>
    </RoutineEditorSheet> : null}
  </>;
}

/** Each different load of today once, in order, and the optional guide for the heaviest working one. */
function Builds({ sets, setup }: { sets: Sets; setup: PlateSetup }) {
  const [guide, setGuide] = useState(false);
  const bar = setup.bar!, all = loadsOf(sets), loads = [...new Set(all.filter(load => load !== null))];
  const heaviest = Math.max(0, ...all.filter((load, index) => load !== null && sets[index]!.setKind !== 'warmup').map(Number));
  const steps = guide && heaviest ? warmupGuide(heaviest, bar, setup.plates) : [];
  return <>
    <View><AppText muted numeric variant="footnote">{loads.length ? `Con tu barra de ${kg(bar)}` : 'Cargá el peso de una serie para ver sus discos.'}</AppText>{loads.map((load, index) => {
      const result = platesFor(load, bar, setup.plates);
      return <View key={load}>{index ? <Separator /> : null}
        {result.kind === 'exact' ? <Line title={kg(load)} detail={sideLabel(result.loading.plates)} />
          : <Line title={kg(load)} detail={result.below ? 'No se puede armar justo con tus discos.' : `Es menos que tu barra de ${kg(bar)}.`}
            more={[result.below && `Más cerca por debajo: ${kg(result.below.load)}, ${lower(sideLabel(result.below.plates))}`, result.above && `Más cerca por arriba: ${kg(result.above.load)}, ${lower(sideLabel(result.above.plates))}`]} />}
      </View>;
    })}</View>
    {heaviest > bar ? <View>
      <LinkRow kind="disclosure" expanded={guide} label="Calentamiento sugerido" onPress={() => { haptics.selection(); setGuide(value => !value); }} />
      {guide ? <View style={styles.guide} testID="plates-warmup">
        <AppText muted numeric variant="footnote">{`Solo una guía para llegar a ${kg(heaviest)}: no agrega series ni cuenta como trabajo.`}</AppText>
        {steps.map(step => <Line key={step.load} title={`${kg(step.load)} × ${step.reps}`} heading={`${kg(step.load)} por ${step.reps} reps`} detail={sideLabel(step.plates)} />)}
      </View> : null}
    </View> : null}
  </>;
}
const lower = (text: string) => text.charAt(0).toLocaleLowerCase('es-AR') + text.slice(1);

const spoken = (text: string) => text.replaceAll(' + ', ' más ');

function Line({ detail, heading, more = [], title }: { detail: string; heading?: string; more?: (string | null)[]; title: string }) {
  const extra = more.filter(text => text !== null);
  return <View accessible accessibilityLabel={[heading ?? title, detail, ...extra].map(text => spoken(text.replace(/\.$/, ''))).join('. ')} style={styles.line}>
    <AppText numeric variant="headline">{title}</AppText><AppText numeric variant="body">{detail}</AppText>
    {extra.map(text => <AppText key={text} muted numeric variant="subheadline">{text}</AppText>)}
  </View>;
}

/** The bar in a native menu and the plates in one line that scrolls (compact selectors, design-2.0.md). */
function Setup({ onChange, setup }: { onChange: (change: (setup: PlateSetup) => PlateSetup) => void; setup: PlateSetup }) {
  const large = useWindowDimensions().fontScale > 1.3;
  return <View style={styles.setup}>
    <AppText accessibilityRole="header" variant="headline">Tu barra y tus discos</AppText>
    <ExerciseChoiceMenu title="Peso de la barra" value={setup.bar === null ? '' : String(setup.bar)} disabled={false}
      options={[...(setup.bar === null ? [{ value: '', label: 'Elegí' }] : []), ...BAR_OPTIONS.map(option => ({ value: String(option), label: kg(option) }))]}
      onChange={value => { const bar = BAR_OPTIONS.find(option => String(option) === value); if (bar !== undefined) onChange(current => ({ ...current, bar })); }} />
    <AppText muted variant="footnote">Discos que tenés, en kg</AppText>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.carousel} contentContainerStyle={[styles.chips, large && styles.chipsLarge]}>
      {PLATE_OPTIONS.map(plate => <Chip key={plate} kind="toggle" checkmark label={kg(plate).replace(' kg', '')} accessibilityLabel={`Disco de ${kg(plate)}`} selected={setup.plates.includes(plate)}
        onPress={() => { haptics.selection(); onChange(current => togglePlate(current, plate)); }} />)}
    </ScrollView>
    <AppText muted variant="footnote">Contamos con que tenés pares suficientes de cada uno. Se guarda en este dispositivo, solo para tu cuenta.</AppText>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 }, flex: { flex: 1 }, start: { alignItems: 'flex-start', gap: spacing.md },
  header: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, padding: spacing.lg },
  content: { gap: spacing.xl, paddingBottom: spacing.xxxl, paddingHorizontal: spacing.lg },
  line: { gap: spacing.xs, paddingVertical: spacing.md }, guide: { gap: spacing.xs },
  setup: { gap: spacing.md },
  // Edge to edge, so the line reads as something that goes on.
  carousel: { marginHorizontal: -spacing.lg }, chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm }, chipsLarge: { gap: spacing.md },
});
