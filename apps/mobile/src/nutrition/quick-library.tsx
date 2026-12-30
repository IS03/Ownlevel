import { memo, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Alert, ScrollView, SectionList, StyleSheet, View, useWindowDimensions, type AccessibilityActionEvent } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { LinkRow, AppText, Button, PressFeedback, Skeleton, SkeletonRows, Surface, brandTokens, radius, useOwnlevelTheme, useFieldSurface, FeedbackIcon, useTurnedOn } from '@/design-system';
import { haptics } from '@/platform/haptics';
import type { QuickOption } from '@/api/nutrition-quick';
import type { QuickController, QuickState } from './quick-controller';
import { visibleQuickPins, type QuickPinsController, type QuickPinsState } from './quick-pins-controller';
import { QuickPinsEditor, type QuickPinsDraft } from './quick-pins-editor';
import { AlphabetIndex, AlphabetPicker, INDEX_ROW_INSET } from './alphabet-index';
import { useLetterList } from './use-letter-list';
import { librarySections, pinnedRows, pinsFull, searchLibrary, type PinnedRow } from './quick-library-model';
import { MealSearch, mealShown as shown, mealSheetStyles as shared } from './meal-sheet';
import { QUICK_MENU_TIMES, QuickRowMenu } from './quick-row-menu';

/**
 * #479 C / #516 · Rápido. One SectionList owns the vertical scroll (MealSheet `list`), so 10, 50 or 200 saved meals render as a
 * window, not all at once: «Fijadas» on top, «Para vos», then «Todas las comidas» A–Z, in one view. Searching and jumping to
 * a letter never read anything. Holding a meal opens the native menu: Agregar, Agregar varias veces (×N, one meal),
 * Fijar arriba / Desfijar (written at once, the person's explicit choice) and Editar. Ordering and several changes at once
 * stay in «Administrar fijadas». Nothing is offered for pinning while pins are not confirmed. «+» only adds to the day.
 */
export type QuickPins = { controller: QuickPinsController; state: QuickPinsState } | null;
type Item = { type: 'meal'; key: string; option: QuickOption; pinned: number } | { type: 'gone'; key: string; row: Extract<PinnedRow, { kind: 'unavailable' }> }
  /** A1 · the pinned meals as one row of cards (normal text size). */
  | { type: 'pins'; key: string; rows: Exclude<Item, { type: 'pins' }>[] };
type Section = { key: string; title: string; data: Item[] };
const LETTERS_FROM = 12;
const TILE_WIDTH = 140, TILE_GAP = 8;
/** The native small spinner is 20 pt: the refresh slot is never shorter than it, nor than one footnote line at the current text size. */

/** What a long press offers on a meal: multiples (saved meals only), pin or unpin, edit. Null where it does not apply. */
type RowMenu = { onTimes: ((option: QuickOption, times: number) => void) | null; onEdit: ((option: QuickOption) => void) | null };
type RowProps = {
  option: QuickOption; added: boolean; pending: boolean; locked: boolean; onReview: (option: QuickOption) => void; onAdd: (option: QuickOption) => void;
  /** Present when pins can be changed now: pin or unpin this meal right away. */
  pin: null | { pinned: boolean; full: boolean; onToggle: () => void };
  menu: RowMenu;
  /** Room the values and «+» leave to the floating index; the row itself runs behind it. */
  inset?: number;
};
/** The part of a row or card that opens the review and, held, the native menu. Measured: the menu needs its width. */
function MenuArea({ option, locked, onReview, onAdd, pin, menu, children, style, label, surface, variant }: Omit<RowProps, 'added' | 'pending' | 'inset'> & { children: ReactNode; style?: object; label: string; surface?: 'background' | 'none'; variant: 'row' | 'card' }) {
  const [width, setWidth] = useState(0);
  const actions = pin ? pin.pinned ? [{ name: 'unpin', label: 'Desfijar' }] : pin.full ? [] : [{ name: 'pin', label: 'Fijar' }] : [];
  const saved = option.source.kind === 'saved';
  return <View style={styles.menuArea} onLayout={event => { const w = Math.floor(event.nativeEvent.layout.width); if (w !== width) setWidth(w); }}>
    <QuickRowMenu disabled={locked} width={width} name={option.name} onOpen={() => onReview(option)} onAdd={() => onAdd(option)}
      times={QUICK_MENU_TIMES} onTimes={saved && menu.onTimes ? n => menu.onTimes!(option, n) : null} pin={pin} onEdit={saved && menu.onEdit ? () => menu.onEdit!(option) : null} surface={surface}>
      <PressFeedback variant={variant} radius={radius.inner} accessibilityRole="button" accessibilityLabel={label} accessibilityHint="Mantené apretado para más opciones" accessibilityActions={actions}
        onAccessibilityAction={(event: AccessibilityActionEvent) => { const name = event.nativeEvent.actionName; if (name === 'pin' || name === 'unpin') pin?.onToggle(); }}
        disabled={locked} onPress={() => onReview(option)} style={style}>{children}</PressFeedback>
    </QuickRowMenu>
  </View>;
}

const QuickRow = memo(function QuickRow({ option, added, pending, locked, onReview, onAdd, pin, menu, inset = 0 }: RowProps) {
  const { colors } = useOwnlevelTheme();
  const confirmed = useTurnedOn(added);
  return <View style={[shared.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingRight: inset }]}>
    <MenuArea option={option} locked={locked} onReview={onReview} onAdd={onAdd} pin={pin} menu={menu} label={`Revisar ${option.name}`} style={styles.rowMain} surface="background" variant="row">
      {/* #467/#481 hierarchy, unchanged: a regular name, secondary detail and value. */}
      <View style={shared.text}>
        <AppText variant="body">{option.name}</AppText>
        {/* An added option keeps its macros; the check says it is in the day, and undoing happens from the day. */}
        <AppText muted numeric variant="footnote">{`P ${shown(option.proteinG)} · C ${shown(option.carbsG)} · G ${shown(option.fatG)}${option.items.length ? ` · ${option.items.length} ingredientes` : ''}`}</AppText>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 2 }}><AppText muted numeric variant="subheadline">{shown(option.calories)} kcal</AppText>{option.useCount !== null ? <AppText muted variant="caption">{option.useCount} veces</AppText> : null}</View>
    </MenuArea>
    {/* The touch target stays 44 × 44 pt; only the disc drawn inside it is smaller. «+» only ever adds to the day. */}
    <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={added ? `${option.name} agregado` : `Agregar ${option.name}`} accessibilityState={{ disabled: locked || added, busy: pending }} disabled={locked || added} onPress={() => onAdd(option)} style={styles.add} testID={`quick-add-${option.source.kind}:${option.source.id}`}>
        {/* At rest a thin ring (19 of them in a column read as one quiet rhythm); a soft champagne check once added. */}
        <View style={[styles.addDisc, added ? { backgroundColor: colors.brandSubtle } : { borderWidth: 1.5, borderColor: colors.border }]} testID="quick-add-disc">
          {pending ? <ActivityIndicator color={colors.primary} /> : <FeedbackIcon play={confirmed} name={added ? 'checkmark' : 'plus'} size={17} color={colors.primary} />}
        </View>
      </PressFeedback>
  </View>;
});

/** A place still taken by a meal that is not offered now (archived or deleted): never added, released only on request. */
function GoneRow({ row, onRelease, inset }: { row: Extract<PinnedRow, { kind: 'unavailable' }>; onRelease: (() => void) | null; inset: number }) {
  const { colors } = useOwnlevelTheme();
  const what = row.state === 'archived' ? 'Comida archivada' : row.state === 'deleted' ? 'Comida eliminada' : 'Comida no disponible';
  return <View style={[shared.row, { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingRight: inset }]} testID={`quick-pin-gone-${row.id}`}>
    <View style={shared.text} accessible accessibilityLabel={`${what}. Ocupa un lugar de tus fijadas y no se puede agregar.`}>
      <AppText muted variant="body">{what}</AppText>
      <AppText muted variant="footnote">{row.state === 'archived' ? 'Vuelve si la restaurás. Ocupa un lugar de tus fijadas.' : 'Ocupa un lugar de tus fijadas.'}</AppText>
    </View>
    {onRelease ? <Button label="Liberar lugar" variant="quiet" onPress={onRelease} /> : null}
  </View>;
}

/**
 * A1 · A pinned meal as a card: tap reviews, «+» adds to the day, long press opens the pin menu. Same labels and actions
 * as the row, so VoiceOver and the add flow do not change; only the name is clamped to two lines (the label keeps it whole).
 */
const PinTile = memo(function PinTile({ option, added, pending, locked, onReview, onAdd, pin, menu }: RowProps) {
  const { colors } = useOwnlevelTheme();
  const fieldSurface = useFieldSurface('tile');
  const confirmed = useTurnedOn(added);
  return <View style={[styles.tile, fieldSurface]} testID={`quick-pin-tile-${option.source.id}`}>
    <MenuArea option={option} locked={locked} onReview={onReview} onAdd={onAdd} pin={pin} menu={menu} label={`Revisar ${option.name}`} style={styles.tileText} variant="card">
      <AppText numberOfLines={2} variant="footnote" style={{ fontWeight: '600' }}>{option.name}</AppText>
    </MenuArea>
    <View style={styles.tileFoot}>
      <AppText muted numeric variant="caption">{shown(option.calories)} kcal</AppText>
      <PressFeedback variant="control" radius={radius.full} accessibilityRole="button" accessibilityLabel={added ? `${option.name} agregado` : `Agregar ${option.name}`} accessibilityState={{ disabled: locked || added, busy: pending }} disabled={locked || added} onPress={() => onAdd(option)} style={styles.add} testID={`quick-add-${option.source.kind}:${option.source.id}`}>
        <View style={[styles.tileDisc, { backgroundColor: colors.brandSubtle }]}>
          {pending ? <ActivityIndicator color={colors.primary} /> : <FeedbackIcon play={confirmed} name={added ? 'checkmark' : 'plus'} size={17} color={colors.primary} />}
        </View>
      </PressFeedback>
    </View>
  </View>;
});
/** A pinned place whose meal is not offered now, as a card: never added, released only on request. */
function GoneTile({ row, onRelease }: { row: Extract<PinnedRow, { kind: 'unavailable' }>; onRelease: (() => void) | null }) {
  const fieldSurface = useFieldSurface('tile');
  const what = row.state === 'archived' ? 'Comida archivada' : row.state === 'deleted' ? 'Comida eliminada' : 'Comida no disponible';
  return <View style={[styles.tile, fieldSurface]} testID={`quick-pin-gone-${row.id}`}>
    <View style={styles.tileText} accessible accessibilityLabel={`${what}. Ocupa un lugar de tus fijadas y no se puede agregar.`}>
      <AppText muted numberOfLines={2} variant="footnote">{what}</AppText>
    </View>
    {onRelease ? <Button label="Liberar lugar" variant="quiet" onPress={onRelease} /> : null}
  </View>;
}
/** Pins that need the person: unconfirmed, refused against newer truth, unreadable, or not refreshed. Never «no pins». */
function PinsNotice({ pins, names }: { pins: NonNullable<QuickPins>; names: (ids: readonly string[]) => string }) {
  const { colors } = useOwnlevelTheme();
  const { state, controller } = pins;
  if (state.phase === 'pending') return <View style={styles.inline} testID="quick-pins-pending"><ActivityIndicator color={colors.textMuted} /><AppText muted variant="footnote">Guardando tus fijadas…</AppText></View>;
  // Only readable pins can be checked or written against: otherwise the change just waits on the device.
  const readable = state.availability === 'ok';
  if (state.phase === 'uncertain') return <Surface style={styles.notice} testID="quick-pins-uncertain">
    <AppText accessibilityLiveRegion="polite" variant="footnote">{state.message}</AppText>
    {readable ? null : <AppText muted variant="footnote">Tus fijadas no están disponibles ahora. El cambio sigue guardado en este dispositivo y se podrá comprobar cuando vuelvan.</AppText>}
    <View style={styles.actions}>{readable ? <Button label="Comprobar" variant="quiet" onPress={() => void controller.recover()} /> : null}
      {state.error !== 'session' ? <Button label="Dejar de esperar" variant="quiet" onPress={() => void controller.forget()} /> : null}</View>
  </Surface>;
  if (state.phase === 'conflict') return <Surface style={styles.notice} testID="quick-pins-conflict">
    <AppText accessibilityLiveRegion="polite" variant="footnote">{state.message}</AppText>
    {state.wanted ? <AppText muted variant="footnote">Tu cambio: {state.wanted.length ? names(state.wanted) : 'ninguna fijada'}.</AppText> : null}
    <View style={styles.actions}>{state.wanted && readable ? <Button label="Aplicar mi cambio" variant="quiet" onPress={() => void controller.reapply()} /> : null}
      <Button label="Descartar" variant="quiet" onPress={() => controller.dismiss()} /></View>
  </Surface>;
  if (state.phase === 'blocked') return <Surface style={styles.notice} testID="quick-pins-blocked"><AppText accessibilityRole="alert" variant="footnote">{state.message}</AppText></Surface>;
  if (state.availability === 'unavailable' && state.confirmed) return <AppText muted variant="footnote" testID="quick-pins-stale">No pudimos actualizar tus fijadas. Mostramos las últimas confirmadas; por ahora no se pueden cambiar.</AppText>;
  if (state.error && state.message) return <AppText accessibilityLiveRegion="polite" muted variant="footnote" testID="quick-pins-error">{state.message}</AppText>;
  return null;
}

export function QuickLibrary({ state, controller, pins, locked, suggestions, onSaved, onEdit, status, footer }: {
  state: QuickState; controller: QuickController; pins: QuickPins; locked: boolean; suggestions: boolean; onSaved?: () => void;
  /** «Editar» from a saved meal's long-press menu: its editor, outside Rápido. */
  onEdit?: (option: QuickOption) => void;
  /** What the quick registration needs the person to see or decide (outcome, recovery, conflict): above the rows. */
  status: ReactNode; footer: ReactNode;
}) {
  // Optional, like ScrollScreen: a sheet rendered without a provider just skips the bottom inset.
  const bottomInset = useContext(SafeAreaInsetsContext)?.bottom ?? 0, { fontScale } = useWindowDimensions();
  const [search, setSearch] = useState('');
  // #516: the draft «Administrar fijadas» edits (null: closed). Opening it never writes.
  const [editor, setEditor] = useState<QuickPinsDraft | null>(null);
  const [more, setMore] = useState(false);
  const saved = state.options?.saved.status === 'ok' ? state.options.saved.items : null;
  const pinsState = pins?.state ?? null;
  // Unknown pins (unavailable without a confirmed list, still loading): the library is shown, never an empty pinned section.
  const pinnedIds = useMemo(() => (pinsState ? visibleQuickPins(pinsState)?.ids : null) ?? [], [pinsState]);
  const writable = !!pins && pinsState!.availability === 'ok' && !!pinsState!.confirmed && (pinsState!.phase === 'idle' || pinsState!.phase === 'conflict') && !pinsState!.intent;
  const query = search.trim();
  // Large text: 28 letters of 44 pt in one row stop reading as an alphabet; the same letters open on request instead.
  const compactIndex = fontScale > 1.3;
  // A1 · pinned meals as a row of cards at normal text size; with large text they stay full-width rows (nothing squeezed).
  const cards = !compactIndex;
  // #303 · Only a section the server confirmed counts: with one on screen a new read is a quiet refresh, never a blank loader.
  const confirmed = !!saved || (suggestions && state.options?.suggested.status === 'ok');
  const retryable = state.optionsError || state.options?.saved.status === 'unavailable' || (suggestions && state.options?.suggested.status === 'unavailable');

  const review = useCallback((option: QuickOption) => controller.choose(option), [controller]);
  const add = useCallback((option: QuickOption) => { void controller.addInline(option); }, [controller]);
  const rowMenu = useMemo<RowMenu>(() => ({
    onTimes: (option, times) => { haptics.selection(); void controller.addInline(option, times); },
    onEdit: onEdit ?? null,
  }), [controller, onEdit]);
  const names = useCallback((ids: readonly string[]) => ids.map(id => saved?.find(option => option.source.id === id)?.name ?? 'una comida no disponible').join(', '), [saved]);
  /** «Administrar fijadas» over the confirmed pins it starts from, optionally with one change already prepared. */
  const openEditor = useCallback((change?: { pin?: string; unpin?: string }) => {
    const base = writable && pins ? pins.controller.draftBase() : null;
    if (!base) return;
    haptics.selection();
    const ids = change?.unpin ? base.ids.filter(id => id !== change.unpin) : change?.pin && !base.ids.includes(change.pin) && !pinsFull(base.ids) ? [...base.ids, change.pin] : base.ids;
    setEditor({ base, ids });
  }, [pins, writable]);
  const pinControls = useCallback((option: QuickOption) => {
    if (!writable || !pins) return null;
    const pinned = pinnedIds.includes(option.source.id), full = pinsFull(pinnedIds);
    // Pinning from the menu is the person's explicit choice: it writes at once, through the same verified, one-at-a-time write
    // as «Administrar» (a refusal over newer pins shows its conflict above the list). Order and bulk changes stay there.
    const toggle = () => {
      if (!pinned && full) { Alert.alert('Fijadas completas', 'Ya tenés 6 fijadas. Desfijá una para fijar otra.'); return; }
      haptics.selection();
      void (pinned ? pins.controller.unpin(option.source.id) : pins.controller.pin(option.source.id));
    };
    return { pinned, full, onToggle: toggle };
  }, [pinnedIds, pins, writable]);

  const sections = useMemo<Section[]>(() => {
    const meal = (option: QuickOption): Extract<Item, { type: 'meal' }> => ({ type: 'meal', key: option.source.id, option, pinned: pinnedIds.indexOf(option.source.id) });
    const suggestedSection = (): Section[] => {
      if (!suggestions || state.options?.suggested.status !== 'ok') return [];
      const items = query ? state.options.suggested.items.filter(o => searchLibrary([o], query).length) : state.options.suggested.items.slice(0, more ? undefined : 3);
      return items.length ? [{ key: 'suggested', title: 'Para vos', data: items.map(option => ({ type: 'meal' as const, key: `suggestion:${option.source.id}`, option, pinned: -1 })) }] : [];
    };
    // Each section is independent: unavailable saved meals never hide the suggestions (and vice versa).
    if (!saved) return suggestedSection();
    if (query) {
      const found = searchLibrary(saved, query);
      return [...suggestedSection(), ...(found.length ? [{ key: 'results', title: `${found.length} ${found.length === 1 ? 'resultado' : 'resultados'}`, data: found.map(meal) }] : [])];
    }
    // #516: one view. «Fijadas» only when there are pins (no empty card), then «Para vos», then the whole library A–Z.
    const pinnedItems = pinnedRows(pinnedIds, saved, pinsState?.confirmed ?? null)
      .map(row => row.kind === 'meal' ? { ...meal(row.option), key: `pinned:${row.option.source.id}` } : { type: 'gone' as const, key: `gone:${row.id}`, row });
    const pinned: Section[] = pinnedIds.length ? [{ key: 'pinned', title: 'Fijadas', data: cards ? [{ type: 'pins' as const, key: 'pins', rows: pinnedItems }] : pinnedItems }] : [];
    const library = librarySections(saved);
    return [...pinned, ...suggestedSection(), ...(library.length ? [{ key: 'library', title: 'Todas las comidas', data: [] }] : []),
      ...library.map(section => ({ key: section.key, title: section.title, data: section.data.map(meal) }))];
  }, [cards, more, pinnedIds, pinsState?.confirmed, query, saved, state.options, suggestions]);

  // The whole Spanish alphabet, always in the same places: an initial with no meals is shown disabled, never a jump to nothing.
  const present = useMemo(() => new Set(sections.map(section => section.key)), [sections]);
  const indexed = !query && (saved?.length ?? 0) >= LETTERS_FROM;
  const { jump, listProps } = useLetterList<Item, Section>(sections);
  const manageButton = writable ? <LinkRow label={pinnedIds.length ? 'Administrar' : 'Elegir fijadas'} onPress={() => openEditor()} testID="quick-pins-manage" /> : null;
  // Normal size: the index floats at the right edge (AlphabetIndex, below). Large text: «Ir a letra» opens the letters.
  const index = indexed && compactIndex ? <AlphabetPicker present={present} onJump={jump} empty="sin comidas" testID="quick" /> : null;
  const side = indexed && !compactIndex, inset = side ? INDEX_ROW_INSET : 0, insetStyle = { paddingRight: inset };
  const header = <View style={styles.header}>
    <MealSearch label="Buscar en tus comidas" value={search} onChange={setSearch} />
    {status}
    {state.optionsLoading && !confirmed ? <Skeleton label="Cargando opciones rápidas" testID="quick-options-skeleton"><SkeletonRows count={4} /></Skeleton> : null}
    {state.optionsError ? <AppText accessibilityRole="alert">{confirmed ? 'No pudimos actualizar. Mostramos lo último que cargó.' : 'No pudimos actualizar las opciones.'}</AppText> : null}
    {state.options?.saved.status === 'unavailable' ? <AppText accessibilityRole="alert">No pudimos cargar estas opciones.</AppText> : null}
    {/* The retry sits next to the error it answers, not after the last row. */}
    {retryable
      ? <Button label="Reintentar opciones" variant="quiet" onPress={() => void controller.loadOptions()} /> : null}
    {pins ? <PinsNotice pins={pins} names={names} /> : null}
  </View>;
  const empty = saved ? <AppText muted style={styles.empty}>{query ? 'No encontramos comidas con esa búsqueda.' : 'Todavía no tenés comidas guardadas.'}</AppText> : null;
  const listFooter = <View style={[styles.footer, insetStyle]}>
    {suggestions && !query && state.options?.suggested.status === 'ok' && state.options.suggested.items.length > 3 ? <LinkRow kind="disclosure" expanded={more} label={more ? 'Ver menos' : 'Ver más sugerencias'} onPress={() => setMore(!more)} /> : null}
    {onSaved && saved?.length ? <LinkRow label="Editar guardadas" onPress={onSaved} disabled={locked} /> : null}
    {footer}
  </View>;

  return <><View style={styles.flex}><SectionList<Item, Section> showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} {...listProps} sections={sections} keyExtractor={item => item.key} testID="quick-library"
    renderItem={({ item }) => item.type === 'pins'
      ? <ScrollView horizontal showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} style={styles.carousel} contentContainerStyle={styles.tiles}
        snapToInterval={TILE_WIDTH + TILE_GAP} decelerationRate="fast" testID="quick-pin-tiles">
        {item.rows.map(row => row.type === 'gone'
          ? <GoneTile key={row.key} row={row.row} onRelease={writable && pins ? () => openEditor({ unpin: row.row.id }) : null} />
          : <PinTile key={row.key} option={row.option} added={!!state.added?.[`${row.option.source.kind}:${row.option.source.id}`]} pending={state.inlineKey === `${row.option.source.kind}:${row.option.source.id}`}
            locked={locked} onReview={review} onAdd={add} pin={pinControls(row.option)} menu={rowMenu} />)}
      </ScrollView>
      : item.type === 'gone'
      ? <GoneRow row={item.row} onRelease={writable && pins ? () => openEditor({ unpin: item.row.id }) : null} inset={inset} />
      : <QuickRow option={item.option} added={!!state.added?.[`${item.option.source.kind}:${item.option.source.id}`]} pending={state.inlineKey === `${item.option.source.kind}:${item.option.source.id}`}
        locked={locked} onReview={review} onAdd={add} pin={item.option.source.kind === 'saved' ? pinControls(item.option) : null} menu={rowMenu} inset={inset} />}
    renderSectionHeader={({ section }) => section.key === 'pinned'
      ? <View style={[styles.titleRow, insetStyle]}><AppText accessibilityRole="header" variant="headline" style={styles.heading}>Fijadas</AppText>{manageButton}</View>
      : section.key === 'library'
        ? <View style={[styles.library, insetStyle]}><View style={styles.titleRow}><AppText accessibilityRole="header" variant="headline" style={styles.heading}>Todas las comidas</AppText>
          <AppText muted numeric variant="subheadline">{saved?.length ?? 0}</AppText>{pinnedIds.length || cards ? null : manageButton}</View>
          {/* A1 · no pins yet: one line that says what pins are for, instead of an empty section. */}
          {!pinnedIds.length && cards && manageButton ? <View style={styles.titleRow}><AppText muted variant="footnote" style={styles.heading}>Fijá hasta 6 para tenerlas a mano.</AppText>{manageButton}</View> : null}
          {index}</View>
        : section.key === 'results' && !query ? null
          : <View style={styles.section}><AppText accessibilityRole="header" muted numeric variant="footnote">{section.title}</AppText></View>}
    ListHeaderComponent={header} ListEmptyComponent={empty} ListFooterComponent={listFooter}
    stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    // Section headers and footers count as items: 30 is about one screen of rows, whatever the library size.
    initialNumToRender={30} maxToRenderPerBatch={12} windowSize={9}
    contentContainerStyle={{ paddingHorizontal: brandTokens.layout.screenPadding, paddingBottom: Math.max(bottomInset, 12) + brandTokens.layout.screenPadding }} />
    {side ? <AlphabetIndex present={present} onJump={jump} empty="sin comidas" testID="quick" /> : null}</View>
    {editor && pins && saved ? <QuickPinsEditor controller={pins.controller} state={pins.state} saved={saved} start={editor} onClose={() => setEditor(null)} /> : null}
  </>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, header: { gap: 12, paddingBottom: 4 }, footer: { gap: 12, paddingTop: 24 }, empty: { paddingVertical: 12 },
  // Large text: the heading keeps at least half the row and the action wraps below it, instead of breaking the words.
  titleRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, minHeight: 44 }, heading: { flexGrow: 1, flexShrink: 1, minWidth: '50%' },
  section: { paddingTop: 12, paddingBottom: 4 },
  library: { gap: 4, paddingTop: 12 },
  notice: { gap: 8 }, actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 8 }, inline: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  // The cards run edge to edge, behind the index; they rest on a whole card, so a «+» never stops under it.
  carousel: { marginHorizontal: -brandTokens.layout.screenPadding }, tiles: { gap: TILE_GAP, paddingVertical: 4, paddingHorizontal: brandTokens.layout.screenPadding },
  tile: { width: TILE_WIDTH, borderRadius: brandTokens.radius.inner, paddingTop: 10, paddingLeft: 12, paddingRight: 2, gap: 2, justifyContent: 'space-between' },
  tileText: { minHeight: 36, paddingRight: 10 },
  menuArea: { flex: 1, minWidth: 0 }, rowMain: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }, tileFoot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileDisc: { width: 30, height: 30, borderRadius: 15, justifyContent: 'center', alignItems: 'center' },
  add: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' }, addDisc: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
});
