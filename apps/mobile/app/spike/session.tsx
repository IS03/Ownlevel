import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { AppText, Button, InlineNotice, ListGroup, ListRow, spacing, useOwnlevelTheme } from '@/design-system';
import { planAddDestination, personalMutationFromCatalog, type AddDestinationPlan } from '@/catalog-spike/catalog-identity';
import { getDataset, updateSpike, useSpikeState } from '@/catalog-spike/spike-store';
import { PERSONAL_IDS, SUBSTITUTION_IDS } from '@/catalog-spike/personal-fixtures';
import type { SessionExerciseDto } from '@/api/active-session';

/** D8: «agregar destino» only. The source keeps every set; `remove` is never planned. */
export default function SessionSpike() {
  const { colors } = useOwnlevelTheme();
  const state = useSpikeState();
  const [plan, setPlan] = useState<{ label: string; plan: AddDestinationPlan } | null>(null);
  const catalog = getDataset('real');
  const source = SUBSTITUTION_IDS.exerciseA.sessionExerciseId;
  const byId = (id: string) => state.personals.find((personal) => personal.id === id);
  const destinations = [
    { label: 'Press de banca (mancuernas), propio', run: () => planAddDestination(state.session, source, { personal: byId(PERSONAL_IDS.benchDumbbell)! }, `spike:${Date.now()}`) },
    { label: 'Curl con mancuernas, ya en la sesión', run: () => planAddDestination(state.session, source, { personal: byId(PERSONAL_IDS.dumbbellCurl)! }, `spike:${Date.now()}`) },
    { label: 'Jalón al pecho viejo, archivado', run: () => planAddDestination(state.session, source, { personal: byId(PERSONAL_IDS.archivedPulldown)! }, `spike:${Date.now()}`) },
    ...(catalog.byRef.get('repdb:incline-db-press') ? [{ label: 'Press inclinado con mancuernas, del catálogo', run: () => planAddDestination(state.session, source, { create: personalMutationFromCatalog(catalog.byRef.get('repdb:incline-db-press')!) }, `spike:${Date.now()}`) }] : []),
  ];
  const apply = () => {
    if (!plan || plan.plan.kind !== 'add') return;
    const input = plan.plan.input;
    updateSpike((previous) => {
      const last = previous.session.exercises[previous.session.exercises.length - 1];
      const name = input.operation === 'add_existing' ? previous.personals.find((personal) => personal.id === input.exerciseId)?.name ?? '?' : input.exercise.name;
      const added: SessionExerciseDto = { ...last, id: `spike-se-${previous.session.exercises.length + 1}`, exerciseId: input.operation === 'add_existing' ? input.exerciseId : `spike-new-${Date.now()}`,
        routineExerciseId: null, order: last.order + 1, nameSnapshot: name, payload: { ...last.payload, isCompleted: false, sets: [{ ...last.payload.sets[0], setNumber: 1, isCompleted: false, actualReps: null, actualWeightKg: null }] } };
      return { ...previous, session: { ...previous.session, exercises: [...previous.session.exercises, added] } };
    });
    setPlan(null);
  };
  return <ScrollView contentInsetAdjustmentBehavior="automatic" style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} testID="spike-session">
    <AppText muted variant="footnote">Fixture en memoria. Origen: el primer ejercicio, con una serie hecha y una pendiente.</AppText>
    <ListGroup>{state.session.exercises.map((exercise) => {
      const done = exercise.payload.sets.filter((set) => set.isCompleted).length;
      return <ListRow key={exercise.id} title={exercise.nameSnapshot} subtitle={`${done} hecha${done === 1 ? '' : 's'} · ${exercise.payload.sets.length - done} pendiente${exercise.payload.sets.length - done === 1 ? '' : 's'}${exercise.id === source ? ' · origen' : ''}`} />;
    })}</ListGroup>
    <AppText variant="headline">Agregar destino</AppText>
    <ListGroup>{destinations.map((destination) => <ListRow key={destination.label} title={destination.label} chevron onPress={() => setPlan({ label: destination.label, plan: destination.run() })} />)}</ListGroup>
    {plan ? <View style={{ gap: spacing.sm }}>
      <InlineNotice tone="neutral" message={plan.plan.kind === 'add'
        ? `Plan: ${plan.plan.input.operation}. El origen queda con ${plan.plan.sourceCompletedSets} serie hecha y ${plan.plan.sourcePendingSets} pendiente. Sin remove.`
        : plan.plan.kind === 'already-in-session' ? 'Ya está en la sesión: se abre ese ejercicio, no se duplica.' : `Bloqueado: ${plan.plan.reason}.`} />
      {plan.plan.kind === 'add' ? <Button label="Agregar (simulado)" onPress={apply} /> : null}
    </View> : null}
  </ScrollView>;
}
