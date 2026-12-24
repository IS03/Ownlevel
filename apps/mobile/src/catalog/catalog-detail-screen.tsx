/**
 * F4.2 · Ficha básica de catálogo: nombre completo con implemento, músculos principales y secundarios, imágenes
 * inicial y final (o la única) en claro u oscuro según el tema (D5 b), y las acciones con tu biblioteca. Sin técnica
 * (D3 c), sin anatomía interactiva (F4.3) ni rendimiento (F4.4).
 *
 * El catálogo es local: la ficha abre aunque la biblioteca no cargue. Solo la sección «En tu biblioteca» depende de
 * la lectura de tus ejercicios y vínculos, con sus propios estados (cargando, sin leer, sesión vencida).
 */
import { useMemo, useState } from 'react';
import { Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import type { MobileTrainingExercise } from '@/api/exercises';
import { AppText, Button, FormGroup, Heading, InlineUnavailable, ListRow, Skeleton, SkeletonRows, UnavailableState, radius, spacing, useOwnlevelTheme, brandTokens, useReduceMotion } from '@/design-system';
import { ExerciseNotice } from '@/training/exercise-notice';
import { exerciseSummary } from '@/training/exercise-library-model';
import { useExerciseLibrary } from '@/training/use-exercise-library';
import { catalogByRef } from './bundled-catalog';
import { getBundledCatalog } from './bundled-catalog-source';
import { catalogRefFromSlug, catalogSummary, personalsLinkedTo, regionList } from './catalog-explore-model';
import { catalogEnabled } from './catalog-feature';
import { planCreateFromCatalog } from './catalog-link-actions';
import { linkFor } from './catalog-link-state';
import { CatalogLinkSheet, type CatalogLinkSheetMode } from './catalog-link-sheet';
import type { CatalogEntry, CatalogPoseImages } from './catalog-types';
import { FAVORITE_SLOT, FavoriteStar } from './favorite-star';
import { isFavorite } from './favorites-state';
import { useCatalogLinks } from './use-catalog-links';
import { useExerciseFavorites } from './use-exercise-favorites';
import { usePoseParallax } from './use-pose-parallax';

export function CatalogDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const ref = catalogRefFromSlug(slug);
  const catalog = getBundledCatalog();
  const entry = useMemo(() => (ref && catalog.status === 'ready' ? catalogByRef(catalog).get(ref) : undefined), [catalog, ref]);
  if (!catalogEnabled()) return <Missing title="Catálogo no disponible" description="Esta versión de la app no trae el catálogo de ejercicios." />;
  if (catalog.status !== 'ready') return <Missing title="Catálogo no disponible" description="Esta versión de la app no trae el catálogo de ejercicios. Tu biblioteca sigue igual." />;
  if (!entry) return <Missing title="No encontramos este ejercicio" description="No está en el catálogo de esta versión." />;
  return <CatalogDetail entry={entry} />;
}

function Missing({ title, description }: { title: string; description: string }) {
  const { colors } = useOwnlevelTheme();
  return <><Stack.Screen options={{ title: 'Catálogo', headerLargeTitleEnabled: false }} />
    <View style={{ flex: 1, padding: spacing.lg, backgroundColor: colors.background }} testID="catalog-detail-missing"><UnavailableState title={title} description={description} /></View></>;
}

function Pose({ images, label, name }: { images: CatalogPoseImages; label: string; name: string }) {
  const { colors, isDark } = useOwnlevelTheme(), reduced = useReduceMotion();
  const shown = useSharedValue(0), style = useAnimatedStyle(() => ({ opacity: shown.get() }));
  const show = () => { shown.set(reduced ? 1 : withTiming(1, { duration: brandTokens.motion.duration.fast })); };
  const source = (isDark ? images.dark : null) ?? images.light;
  if (!source) return null;
  return <View style={styles.pose}>
    {/* The box keeps its size and background from the first frame; the image fades in inside it. */}
    <View style={[styles.image, { backgroundColor: colors.surface }]}>
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <Image source={source} onLoad={show} onError={show} accessibilityLabel={`${label}: ${name}`} accessibilityIgnoresInvertColors resizeMode="cover" style={styles.fill} testID={`catalog-image-${label}`} />
      </Animated.View>
    </View>
    <AppText muted variant="caption">{label}</AppText>
  </View>;
}

function CatalogDetail({ entry }: { entry: CatalogEntry }) {
  const library = useExerciseLibrary(), links = useCatalogLinks(library), favorites = useExerciseFavorites(library), router = useRouter();
  const { colors } = useOwnlevelTheme(), { width } = useWindowDimensions();
  const [sheet, setSheet] = useState<CatalogLinkSheetMode | null>(null);
  // 401/403: la hoja tenía datos protegidos (tus ejercicios); se cierra y se descarta en este mismo render.
  if (library.denied && sheet) setSheet(null);
  const catalog = getBundledCatalog();
  const byRef = catalog.status === 'ready' ? catalogByRef(catalog) : new Map<string, CatalogEntry>();
  const linked = personalsLinkedTo(links.state, library.exercises, entry.ref);
  const activeLinked = linked.filter((item) => item.isActive);
  const candidates = library.exercises.filter((item) => item.isActive && linkFor(links.state, item.id)?.catalogRef !== entry.ref);
  const linksKnown = links.state.status !== 'unknown' && Boolean(library.catalog);
  const busy = links.pending || library.pending;
  const openPersonal = (item: MobileTrainingExercise) => router.push({ pathname: '/(tabs)/train/exercises/[id]', params: { id: item.id } });

  const add = async () => {
    const plan = planCreateFromCatalog(entry, library.exercises, links.state);
    if (plan.kind === 'already-linked') return openPersonal(plan.personal);
    if (plan.kind === 'retired') return library.announce('Esta referencia ya no se ofrece para agregar.', { error: true });
    if (plan.kind === 'suggest-link') return setSheet({ kind: 'suggest', candidates: plan.candidates, canCreate: !plan.nameOwner });
    if (plan.kind === 'suggest-restore') return library.announce(`Tenés «${plan.personal.name}» archivado con ese nombre. Restauralo y vinculalo.`, { error: true });
    if (plan.kind === 'name-taken') return library.announce(`Ya usás ese nombre en «${plan.personal.name}». Cambiale el nombre para agregar este.`, { error: true });
    await links.create(entry, plan.mutation);
  };
  const createAnyway = async () => {
    const plan = planCreateFromCatalog(entry, library.exercises, links.state);
    const mutation = plan.kind === 'suggest-link' || plan.kind === 'create' ? plan.mutation : null;
    if (!mutation) return;
    const result = await links.create(entry, mutation);
    if (result && result.kind !== 'ambiguous') setSheet(null);
  };
  const confirmLink = async (exercise: MobileTrainingExercise) => {
    const result = await links.link(exercise, entry);
    if (result && result.kind !== 'ambiguous' && result.kind !== 'conflict') setSheet(null);
  };
  const confirmUnlink = async (exercise: MobileTrainingExercise) => {
    const result = await links.unlink(exercise);
    if (result && result.kind !== 'ambiguous' && result.kind !== 'conflict') setSheet(null);
  };

  const poses = entry.images.single ? [{ images: entry.images.single, label: 'Posición' }]
    : [{ images: entry.images.start, label: 'Inicial' }, { images: entry.images.end, label: 'Final' }].filter((pose): pose is { images: CatalogPoseImages; label: string } => Boolean(pose.images));
  const wide = width >= 360;
  const parallax = usePoseParallax(wide || poses.length === 1 ? width : width * poses.length, useReduceMotion());

  return <>
    <Stack.Screen options={{ title: '', headerLargeTitleEnabled: false, headerStyle: { backgroundColor: colors.background } }} />
    <Animated.ScrollView onScroll={parallax.onScroll} scrollEventThrottle={16} contentInsetAdjustmentBehavior="automatic" style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={styles.content} testID="catalog-detail">
      <Heading testID="catalog-detail-name" style={styles.title}>{entry.nameEs}</Heading>
      <FavoriteStar name={entry.nameEs} favorite={isFavorite(favorites.state, { kind: 'catalog', id: entry.ref })} onToggle={() => void favorites.toggle({ kind: 'catalog', id: entry.ref })} style={styles.star} />
      <AppText muted variant="subheadline">{catalogSummary(entry)}</AppText>
      {entry.status === 'retired' ? <AppText muted variant="footnote">Ya no está en el catálogo. Lo que ya tenías vinculado se conserva.</AppText> : null}
      {poses.length ? <Animated.View style={[styles.poses, !wide && styles.posesStacked, parallax.style]} testID="catalog-poses">{poses.map((pose) => <Pose key={pose.label} images={pose.images} label={pose.label} name={entry.nameEs} />)}</Animated.View>
        : <AppText muted variant="footnote">Sin imágenes para este ejercicio.</AppText>}
      <View style={styles.section}>
        <Heading level={2}>Músculos</Heading>
        <FormGroup>
          <ListRow title="Principales" value={regionList(entry.primary)} />
          {entry.secondary.length ? <ListRow title="Secundarios" value={regionList(entry.secondary)} /> : null}
        </FormGroup>
      </View>
      <View style={styles.section} testID="catalog-detail-library">
        <Heading level={2}>En tu biblioteca</Heading>
        {library.denied ? <UnavailableState title="Necesitás iniciar sesión de nuevo" description="No mostramos tus ejercicios hasta revalidar la sesión." action={<Button label="Reintentar" onPress={() => void library.refresh()} />} />
          : !library.current && library.state.status === 'loading' ? <Skeleton label="Cargando tu biblioteca"><SkeletonRows count={2} detail={false} /></Skeleton>
            : !linksKnown ? <InlineUnavailable message="No pudimos leer tus vínculos con el catálogo." actionLabel="Reintentar" onAction={() => void library.refresh()} />
              : <>
                {links.state.status === 'stale' ? <InlineUnavailable message="Mostramos la última lectura confirmada." actionLabel="Reintentar" onAction={() => void library.refresh()} /> : null}
                {linked.length ? <FormGroup>{linked.map((item) => <ListRow key={item.id} title={item.name}
                  subtitle={[exerciseSummary(item), item.isActive ? null : 'Archivado'].filter(Boolean).join(' · ') || undefined}
                  onPress={() => openPersonal(item)} testID={`catalog-linked-${item.id}`} />)}</FormGroup>
                  : <AppText muted testID="catalog-detail-unlinked">Agregá o vinculá a tu biblioteca para consultar tu rendimiento.</AppText>}
                {entry.status === 'active' ? <>
                  {!activeLinked.length ? <Button label="Agregar a mis ejercicios" loading={links.pending} disabled={busy} onPress={() => void add()} testID="catalog-add" /> : null}
                  <FormGroup>
                    <ListRow title={linked.length ? 'Vincular otro ejercicio mío' : 'Vincular con uno mío'} disabled={busy || !candidates.length} onPress={() => setSheet({ kind: 'pick' })} testID="catalog-link-open" />
                    {linked.length ? <ListRow title="Desvincular" disabled={busy} onPress={() => setSheet({ kind: 'unlink', personals: linked })} testID="catalog-unlink-open" /> : null}
                  </FormGroup>
                </> : linked.length ? <FormGroup><ListRow title="Desvincular" disabled={busy} onPress={() => setSheet({ kind: 'unlink', personals: linked })} testID="catalog-unlink-open" /></FormGroup> : null}
              </>}
      </View>
    </Animated.ScrollView>
    {sheet && !library.denied ? <CatalogLinkSheet entry={entry} mode={sheet} personals={candidates} pending={links.pending}
      currentRefName={(item) => { const current = linkFor(links.state, item.id)?.catalogRef; return current && current !== entry.ref ? byRef.get(current)?.nameEs ?? 'otra referencia' : null; }}
      onLink={(item) => void confirmLink(item)} onUnlink={(item) => void confirmUnlink(item)} onCreate={() => void createAnyway()} onClose={() => setSheet(null)} /> : null}
    {library.notice ? <ExerciseNotice {...library.notice} disabled={busy} undo={undefined} /> : null}
  </>;
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.sm, paddingBottom: spacing.xxxl },
  title: { paddingRight: FAVORITE_SLOT + spacing.sm },
  star: { position: 'absolute', top: spacing.lg, right: spacing.lg },
  section: { gap: spacing.sm, marginTop: spacing.lg },
  poses: { flexDirection: 'row', gap: spacing.md, marginTop: spacing.md },
  posesStacked: { flexDirection: 'column' },
  pose: { flex: 1, gap: spacing.xs },
  image: { width: '100%', aspectRatio: 1, borderRadius: radius.card, overflow: 'hidden' },
  fill: { width: '100%', height: '100%' },
});
