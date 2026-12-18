import { useMemo, useState } from 'react';
import { Image, type ImageSourcePropType, ScrollView, StyleSheet, View } from 'react-native';
import { Stack, useLocalSearchParams } from 'expo-router';
import { AppText, Button, InlineNotice, ListGroup, ListRow, radius, spacing, useOwnlevelTheme } from '@/design-system';
import { MuscleMap } from '@/catalog-spike/muscle-map';
import { getDataset, INITIAL_PERSONALS, updateSpike, useSpikeState, type DatasetKey } from '@/catalog-spike/spike-store';
import { linkPersonal, planCreateFromCatalog, unlinkPersonal } from '@/catalog-spike/catalog-identity';
import type { MobileTrainingExercise, MobileTrainingExerciseMutation } from '@/api/exercises';

/** D5 (a): the image keeps its own background, framed the same in light and dark. */
function Pose({ source, label }: { source: ImageSourcePropType | null; label: string }) {
  const { colors } = useOwnlevelTheme();
  return <View style={{ flex: 1, gap: spacing.xs }}>
    <View style={[styles.frame, { borderColor: colors.border, backgroundColor: colors.surfaceRaised }]}>
      {source ? <Image source={source} accessibilityLabel={label} style={styles.image} resizeMode="cover" />
        : <View accessible accessibilityLabel={`${label}: sin imagen`} style={styles.placeholder}><AppText muted variant="footnote">Sin imagen</AppText></View>}
    </View>
    <AppText muted variant="caption" style={{ textAlign: 'center' }}>{label}</AppText>
  </View>;
}

/** Same personal object before and after: proves link/unlink never edits the exercise itself. */
function untouched(personal: MobileTrainingExercise) {
  const before = INITIAL_PERSONALS.find((item) => item.id === personal.id);
  return !before || JSON.stringify(before) === JSON.stringify(personal);
}

export default function EntryScreen() {
  const { ref, dataset: raw } = useLocalSearchParams<{ ref: string; dataset?: string }>();
  const dataset = getDataset((raw === '150' || raw === '708' ? raw : 'real') as DatasetKey);
  const entry = dataset.byRef.get(ref);
  const { colors } = useOwnlevelTheme();
  const state = useSpikeState();
  const [message, setMessage] = useState<string | null>(null);
  const plan = useMemo(() => entry ? planCreateFromCatalog(entry, state.personals, state.links) : null, [entry, state.personals, state.links]);
  if (!entry || !plan) return <View style={{ padding: spacing.lg }}><AppText>Referencia no encontrada.</AppText></View>;
  const linked = state.personals.filter((personal) => state.links[personal.id] === entry.ref);
  const create = (mutation: MobileTrainingExerciseMutation) => updateSpike((previous) => {
    const id = `spike-${previous.personals.length + 1}`;
    const personal: MobileTrainingExercise = { ...mutation, id, isActive: true, routineIds: [], updatedAt: new Date().toISOString() };
    setMessage(`Simulado: POST exercises con ${JSON.stringify({ name: mutation.name, muscleGroup: mutation.muscleGroup, implement: mutation.implement, weightMode: mutation.weightMode })}. Se vincula ${id} a ${entry.ref}.`);
    return { ...previous, personals: [...previous.personals, personal], links: { ...previous.links, [id]: entry.ref } };
  });
  const link = (personal: MobileTrainingExercise) => updateSpike((previous) => {
    const result = linkPersonal(previous.links, personal, entry);
    setMessage(result.ok ? `Vinculado ${personal.name}. ID, rutinas e historial sin cambios.` : `No se puede vincular: ${result.reason}.`);
    return result.ok ? { ...previous, links: result.links } : previous;
  });
  const unlink = (personal: MobileTrainingExercise) => updateSpike((previous) => {
    setMessage(`Desvinculado ${personal.name}. ID, rutinas e historial sin cambios.`);
    return { ...previous, links: unlinkPersonal(previous.links, personal.id) };
  });
  const single = entry.images.single;
  return <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg, paddingBottom: spacing.xxxl }} testID="spike-entry">
    <Stack.Screen options={{ title: '' }} />
    <View style={{ gap: spacing.xs }}>
      <AppText variant="title1">{entry.nameEs}</AppText>
      {entry.aliases.length ? <AppText muted variant="subheadline">También: {entry.aliases.join(', ')}</AppText> : null}
      <AppText muted variant="footnote">{[entry.implement, entry.status === 'retired' ? 'Referencia retirada' : null].filter(Boolean).join(' · ')}</AppText>
    </View>
    {single ? <View style={{ flexDirection: 'row' }}><Pose source={single} label="Posición" /></View>
      : <View style={{ flexDirection: 'row', gap: spacing.md }}><Pose source={entry.images.start} label="Posición inicial" /><Pose source={entry.images.end} label="Posición final" /></View>}
    <MuscleMap primary={entry.primary} secondary={entry.secondary} />
    <AppText variant="headline">Tus ejercicios</AppText>
    {message ? <InlineNotice tone="neutral" message={message} /> : null}
    {linked.length ? <ListGroup>{linked.map((personal) => <ListRow key={personal.id} title={personal.name} subtitle={`${personal.id} · ${untouched(personal) ? 'sin cambios' : 'MODIFICADO'}`} trailing={<Button variant="secondary" label="Desvincular" onPress={() => unlink(personal)} />} />)}</ListGroup> : null}
    {plan.kind === 'suggest-link' ? <>
      <AppText muted variant="footnote">Ya tenés {plan.candidates.length === 1 ? 'un ejercicio' : `${plan.candidates.length} ejercicios`} con este nombre. Vinculá uno en vez de duplicarlo.</AppText>
      <ListGroup>{plan.candidates.map((personal) => <ListRow key={personal.id} title={personal.name} subtitle={[personal.implement, personal.weightMode].filter(Boolean).join(' · ')} trailing={<Button variant="secondary" label="Vincular" onPress={() => link(personal)} />} />)}</ListGroup>
      <Button variant="secondary" label="Crear uno nuevo igual" onPress={() => create(plan.mutation)} />
    </> : plan.kind === 'create' ? <Button label="Crear ejercicio propio" onPress={() => create(plan.mutation)} disabled={entry.status === 'retired'} /> : null}
    {entry.source === 'repdb' ? <AppText muted variant="caption">Exercise data by RepDB (repdb.co)</AppText> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  frame: { aspectRatio: 1, borderRadius: radius.inner, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  placeholder: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
