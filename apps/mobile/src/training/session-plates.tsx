import { useRef, useState } from 'react';
import { Keyboard, Platform, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { useMobileAuth } from '@/auth';
import { AppIcon, AppText, Button, LinkRow, PressFeedback, Separator, brandTokens, radius, spacing, useOwnlevelTheme, useReduceMotion } from '@/design-system';
import { haptics } from '@/platform/haptics';

import { completionValues, type SessionExerciseDraft } from './active-session-model';
import { ExerciseChoiceMenu } from './exercise-choice-menu';
import { BAR_OPTIONS, PLATE_OPTIONS, kg, loadOf, platesFor, resultLabel, sideLabel, togglePlate, warmupGuide, type Loading, type PlateSetup } from './plates';
import { PlateBar } from './plate-bar';
import { usePlates } from './plates-storage';
import { RoutineFormSheet } from './routine-form-sheet';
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
  const { height } = useWindowDimensions(), reduceMotion = useReduceMotion();
  // The equipment is the last block: opened past the fold, it scrolls into view once it has its height.
  const scroll = useRef<ScrollView>(null), reveal = useRef(false);
  const loads = loadsOf(sets);
  const pending = sets.findIndex(set => !set.isCompleted), load = (pending < 0 ? loads.findLast(value => value !== null) : loads[pending]) ?? null;
  if (!store) return null;
  const ready = setup.bar !== null && setup.plates.length > 0;
  const value = status === 'loading' ? '' : status === 'unreadable' ? 'No disponible ahora' : !ready ? 'Configurar' : load === null ? 'Sin carga' : resultLabel(platesFor(load, setup.bar!, setup.plates));
  const label = load === null ? 'Discos' : `Discos para ${kg(load)}`;
  const dismissed = () => { setMounted(false); onOpenChange(false); };
  // Only the iOS sheet says when it is gone; elsewhere it goes at once.
  const close = () => { setOpen(false); if (Platform.OS !== 'ios') dismissed(); };
  return <>
    <LinkRow label={label} value={value} numeric testID="session-plates" accessibilityHint="Abre la calculadora de discos"
      accessibilityLabel={[label, spoken(value), ready && status !== 'loading' && status !== 'unreadable' ? `con tu barra de ${kg(setup.bar!)}` : ''].filter(Boolean).join(', ')}
      onPress={() => { Keyboard.dismiss(); haptics.selection(); setMounted(true); setOpen(true); onOpenChange(true); }} />
    {mounted ? <RoutineFormSheet open={open} pending={false} onClose={close} onDismissed={dismissed}>
      {/* As tall as what it holds. Past this the system clips the sheet under its safe area, so it scrolls instead. */}
      <View style={{ maxHeight: height * 0.8 }} testID="plates-sheet">
        <View style={styles.header}>
          <View style={styles.flex}><AppText accessibilityRole="header" variant="title2">Discos</AppText><AppText muted variant="footnote">{name}</AppText></View>
          <RoutineSheetButton label="Cerrar discos" icon="close" onPress={close} />
        </View>
        <ScrollView ref={scroll} onContentSizeChange={() => { if (reveal.current) { reveal.current = false; scroll.current?.scrollToEnd({ animated: !reduceMotion }); } }}
          showsVerticalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.content}>
          {status === 'loading' ? null : status === 'unreadable' ? <View style={styles.start}>
            <AppText>No pudimos leer tu barra y tus discos en este dispositivo. No cambiamos nada.</AppText>
            <Button label="Reintentar" variant="quiet" onPress={() => void store.load()} />
          </View> : <>
            {ready ? <Builds sets={sets} setup={setup} current={load} pending={pending >= 0} /> : <AppText>Decinos cuánto pesa tu barra y qué discos tenés para armar cada carga.</AppText>}
            {persistenceFailed ? <AppText accessibilityLiveRegion="polite" muted variant="footnote">El cambio se ve, pero no pudimos guardarlo en este dispositivo.</AppText> : null}
            <Setup setup={setup} onChange={change => void store.update(change)} onOpen={() => { reveal.current = true; }} />
          </>}
        </ScrollView>
      </View>
    </RoutineFormSheet> : null}
  </>;
}

/** The load of the set that comes now, drawn; the other loads of today below it, and the optional guide for the heaviest working one. */
function Builds({ current, pending, sets, setup }: { current: number | null; pending: boolean; sets: Sets; setup: PlateSetup }) {
  const [guide, setGuide] = useState(false);
  const bar = setup.bar!, all = loadsOf(sets), loads = [...new Set(all.filter(load => load !== null))], others = loads.filter(load => load !== current);
  const heaviest = Math.max(0, ...all.filter((load, index) => load !== null && sets[index]!.setKind !== 'warmup').map(Number));
  const steps = guide && heaviest ? warmupGuide(heaviest, bar, setup.plates) : [];
  return <>
    {current === null ? <AppText muted variant="footnote">{loads.length ? 'La próxima serie todavía no tiene peso.' : 'Cargá el peso de una serie para ver sus discos.'}</AppText>
      : <Hero load={current} caption={pending ? 'Próxima serie' : 'Última serie'} setup={setup} />}
    {others.length ? <View>
      <AppText accessibilityRole="header" muted variant="footnote">Otras cargas de hoy</AppText>
      {others.map((load, index) => {
        const result = platesFor(load, bar, setup.plates);
        return <View key={load}>{index ? <Separator /> : null}
          {result.kind === 'exact' ? <Line title={kg(load)} detail={sideLabel(result.loading.plates)} plates={result.loading.plates} />
            : <Line title={kg(load)} detail={missing(result.below, bar)} more={near(result)} />}
        </View>;
      })}
    </View> : null}
    {heaviest > bar ? <View>
      <LinkRow kind="disclosure" expanded={guide} label="Calentamiento sugerido" onPress={() => { haptics.selection(); setGuide(value => !value); }} />
      {guide ? <View testID="plates-warmup">
        <AppText muted numeric variant="footnote">{`Solo una guía para llegar a ${kg(heaviest)}: no agrega series ni cuenta como trabajo.`}</AppText>
        {steps.map((step, index) => <View key={step.load}>{index ? <Separator /> : null}
          <Line title={`${kg(step.load)} × ${step.reps}`} heading={`${kg(step.load)} por ${step.reps} reps`} detail={sideLabel(step.plates)} plates={step.plates} /></View>)}
      </View> : null}
    </View> : null}
  </>;
}
const lower = (text: string) => text.charAt(0).toLocaleLowerCase('es-AR') + text.slice(1);
const missing = (below: Loading | null, bar: number) => below ? 'No se puede armar justo con tus discos.' : `Es menos que tu barra de ${kg(bar)}.`;
const near = ({ above, below }: { above: Loading | null; below: Loading | null }) => [
  below && `Más cerca por debajo: ${kg(below.load)}, ${lower(sideLabel(below.plates))}`, above && `Más cerca por arriba: ${kg(above.load)}, ${lower(sideLabel(above.plates))}`];

const spoken = (text: string) => text.replaceAll(' + ', ' más ');
const said = (...parts: (string | null | false)[]) => parts.filter(part => typeof part === 'string').map(text => spoken(text.replace(/\.$/, ''))).join('. ');

/** Total, bar and one side, over the drawing of that same build. A load that cannot be built is never drawn as if it could. */
function Hero({ caption, load, setup }: { caption: string; load: number; setup: PlateSetup }) {
  const large = useWindowDimensions().fontScale > 1.3;
  const bar = setup.bar!, result = platesFor(load, bar, setup.plates);
  const total = <><AppText muted variant="footnote">{caption}</AppText><AppText numeric variant="heroNumber" numberOfLines={1} adjustsFontSizeToFit style={styles.center}>{kg(load)}</AppText></>;
  if (result.kind === 'near') return <View style={styles.hero} testID="plates-hero">
    <View accessible accessibilityLabel={said(kg(load), missing(result.below, bar))} style={styles.total}>{total}<AppText style={styles.center}>{missing(result.below, bar)}</AppText></View>
    <View>{([['Más cerca por debajo', result.below], ['Más cerca por arriba', result.above]] as const).filter(([, build]) => build).map(([label, build], index) =>
      <View key={label}>{index ? <Separator /> : null}
        <Line title={kg(build!.load)} caption={label} heading={`${label}: ${kg(build!.load)}`} detail={sideLabel(build!.plates)} plates={build!.plates} /></View>)}</View>
  </View>;
  const { plates } = result.loading;
  return <View accessible accessibilityLabel={said(kg(load), sideLabel(plates), `Con tu barra de ${kg(bar)}`)} style={styles.hero} testID="plates-hero">
    <View style={styles.total}>{total}</View>
    <PlateBar plates={plates} />
    <View style={[styles.facts, large && styles.factsLarge]}>
      <View style={styles.fact}><AppText muted variant="footnote">Barra</AppText><AppText numeric variant="headline">{kg(bar)}</AppText></View>
      <View style={[styles.fact, !large && styles.factEnd]}><AppText muted variant="footnote">Discos</AppText><AppText numeric variant="headline" style={!large && styles.right}>{sideLabel(plates)}</AppText></View>
    </View>
  </View>;
}

function Line({ caption, detail, heading, more = [], plates, title }: { caption?: string; detail: string; heading?: string; more?: (string | null)[]; plates?: readonly number[]; title: string }) {
  const extra = more.filter(text => text !== null);
  return <View accessible accessibilityLabel={said(heading ?? title, detail, ...extra)} style={styles.line}>
    <View style={styles.flex}>
      {caption ? <AppText muted variant="footnote">{caption}</AppText> : null}
      <AppText numeric variant="headline">{title}</AppText><AppText muted={!!plates} numeric variant="subheadline">{detail}</AppText>
      {extra.map(text => <AppText key={text} muted numeric variant="subheadline">{text}</AppText>)}
    </View>
    {plates ? <PlateBar plates={plates} compact /> : null}
  </View>;
}

/** Set once and rarely touched again: folded when it is ready, open while something is missing. The bar in a native menu and every plate at sight, as discs: nothing is cut at the side of the sheet. */
function Setup({ onChange, onOpen, setup }: { onChange: (change: (setup: PlateSetup) => PlateSetup) => void; onOpen: () => void; setup: PlateSetup }) {
  const { colors } = useOwnlevelTheme();
  const count = setup.plates.length, [open, setOpen] = useState(setup.bar === null || !count);
  return <View style={[styles.setup, { backgroundColor: colors.surface }]}>
    <LinkRow kind="disclosure" expanded={open} numeric label="Tu equipo" value={open || setup.bar === null || !count ? undefined : `Barra de ${kg(setup.bar)}`}
      accessibilityLabel={['Tu equipo', setup.bar === null || !count ? '' : `barra de ${kg(setup.bar)}`].filter(Boolean).join(', ')}
      onPress={() => { haptics.selection(); if (!open) onOpen(); setOpen(!open); }} testID="plates-equipment" />
    {open ? <>
    <ExerciseChoiceMenu title="Peso de la barra" value={setup.bar === null ? '' : String(setup.bar)} disabled={false}
      options={[...(setup.bar === null ? [{ value: '', label: 'Elegí' }] : []), ...BAR_OPTIONS.map(option => ({ value: String(option), label: kg(option) }))]}
      onChange={value => { const bar = BAR_OPTIONS.find(option => String(option) === value); if (bar !== undefined) onChange(current => ({ ...current, bar })); }} />
    <AppText muted variant="footnote">Discos que tenés, en kg</AppText>
    <View style={styles.discs}>
      {PLATE_OPTIONS.map(plate => <Disc key={plate} plate={plate} selected={setup.plates.includes(plate)}
        onPress={() => { haptics.selection(); onChange(current => togglePlate(current, plate)); }} />)}
    </View>
    <AppText muted variant="footnote">Contamos con que tenés pares suficientes de cada uno. Se guarda en este dispositivo, solo para tu cuenta.</AppText>
    </> : null}
  </View>;
}
/** Chosen: outline, fill and a check over the number, so it never rests on the color alone. Five per line; three with large text. */
function Disc({ onPress, plate, selected }: { onPress: () => void; plate: number; selected: boolean }) {
  const { colors } = useOwnlevelTheme(), { fontScale } = useWindowDimensions();
  const size = Math.round(DISC * Math.min(1.7, Math.max(1, fontScale)));
  return <View style={[styles.discCell, fontScale > 1.3 && styles.discCellLarge]}>
    <PressFeedback variant="control" radius={radius.full} accessibilityRole="checkbox" accessibilityLabel={`Disco de ${kg(plate)}`} accessibilityState={{ checked: selected }} onPress={onPress}
      style={[styles.disc, { width: size, height: size, backgroundColor: selected ? colors.brandSubtle : colors.background, borderColor: selected ? colors.primary : colors.border }]}>
      {selected ? <AppIcon name="checkmark" color={colors.primary} size={13} /> : null}
      <AppText numeric muted={!selected} variant="subheadline" style={selected && styles.chosen}>{kg(plate).replace(' kg', '')}</AppText>
    </PressFeedback>
  </View>;
}

const DISC = 52;
const styles = StyleSheet.create({
  flex: { flex: 1 }, start: { alignItems: 'flex-start', gap: spacing.md }, center: { textAlign: 'center' }, right: { textAlign: 'right' },
  header: { alignItems: 'center', flexDirection: 'row', gap: spacing.md, paddingHorizontal: spacing.lg, paddingTop: spacing.lg, paddingBottom: spacing.sm },
  scroll: { flexGrow: 0, flexShrink: 1 }, content: { gap: spacing.lg, paddingBottom: spacing.xl, paddingHorizontal: spacing.lg },
  hero: { gap: spacing.md }, total: { alignItems: 'center' },
  facts: { flexDirection: 'row', gap: spacing.lg }, factsLarge: { flexDirection: 'column', gap: spacing.sm }, fact: { flexShrink: 1 }, factEnd: { flex: 1, alignItems: 'flex-end' },
  line: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  setup: { gap: spacing.sm, borderRadius: radius.card, paddingHorizontal: brandTokens.layout.cardPadding, paddingVertical: spacing.sm },
  discs: { flexDirection: 'row', flexWrap: 'wrap', rowGap: spacing.md, paddingVertical: spacing.xs }, discCell: { width: '20%', alignItems: 'center' }, discCellLarge: { width: '33.33%' },
  disc: { alignItems: 'center', justifyContent: 'center', borderRadius: radius.full, borderWidth: 1.5 }, chosen: { fontWeight: '600' },
});
