import { useCallback, useEffect, useMemo, useRef } from 'react';
import type { LayoutChangeEvent, NativeScrollEvent, NativeSyntheticEvent, SectionList, SectionListData, ViewToken } from 'react-native';
import { LetterJump, sectionStarts } from './quick-letter-jump';

/** A row counts as on screen when at least half of it is (a zero-height section footer never does). */
const VIEWABILITY = { itemVisiblePercentThreshold: 50 };
type LetterSection<Item> = { key: string; data: Item[] };

/**
 * #525 · «Ir a letra» for a SectionList whose sections are keyed by letter: the jump, checked against what is on screen
 * (quick-letter-jump.ts), and the props the list needs to report it. Shared by Rápido and Buscar.
 */
export function useLetterList<Item, Section extends LetterSection<Item>>(sections: Section[]) {
  const list = useRef<SectionList<Item, Section>>(null);
  // What the list reports: the offset, its size, and which flat indexes (headers and rows) are on screen at least half.
  const offsetY = useRef(0), viewport = useRef(0), content = useRef(0), shown = useRef<{ first: number | null; last: number | null }>({ first: null, last: null });
  const layout = useRef<{ starts: number[]; index: Map<string, number> }>({ starts: [], index: new Map() });
  const jumper = useRef<LetterJump | null>(null);
  const stopJump = useCallback(() => { jumper.current?.stop(); }, []);
  useEffect(() => stopJump, [stopJump]);
  // Stable for the list's whole life (the list does not accept a new callback); it reads the current sections from a ref.
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const { starts, index } = layout.current;
    const flat = viewableItems.flatMap(token => {
      const section = index.get((token.section as SectionListData<Item, Section> | undefined)?.key ?? '');
      return section === undefined ? [] : [starts[section]! + (token.index === null || token.index === undefined ? 0 : token.index + 1)];
    });
    shown.current = flat.length ? { first: Math.min(...flat), last: Math.max(...flat) } : { first: null, last: null };
  }, []);
  // New sections (another query, a refreshed list): a jump in progress points at rows that are not there anymore.
  useEffect(() => {
    layout.current = { starts: sectionStarts(sections.map(section => section.data.length)), index: new Map(sections.map((section, i) => [section.key, i])) };
    return stopJump;
  }, [sections, stopJump]);
  /** Jump to a letter's section: on the first tap it lands there, checked against what is on screen. */
  const jump = useCallback((key: string) => {
    const sectionIndex = sections.findIndex(section => section.key === key);
    if (sectionIndex < 0) return;
    jumper.current ??= new LetterJump({
      toSection: index => list.current?.scrollToLocation({ sectionIndex: index, itemIndex: 0, viewPosition: 0, animated: false }),
      toOffset: y => list.current?.getScrollResponder()?.scrollTo({ y, animated: false }),
      view: () => ({ ...shown.current, offset: offsetY.current, viewport: viewport.current, atEnd: offsetY.current >= content.current - viewport.current - 2 }),
      schedule: (run, ms) => setTimeout(run, ms), cancel: handle => clearTimeout(handle as ReturnType<typeof setTimeout>),
    });
    const start = sectionStarts(sections.map(section => section.data.length))[sectionIndex]!;
    jumper.current.start(sectionIndex, start, start + sections[sectionIndex]!.data.length + 2);
  }, [sections]);
  /** Other contents (a new text, another filter) are read from their first row, wherever the list was. */
  const toTop = useCallback(() => { stopJump(); list.current?.getScrollResponder()?.scrollTo({ y: 0, animated: false }); }, [stopJump]);
  const listProps = useMemo(() => ({
    ref: list, viewabilityConfig: VIEWABILITY, onViewableItemsChanged, onScrollBeginDrag: stopJump, scrollEventThrottle: 32,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => { offsetY.current = event.nativeEvent.contentOffset.y; },
    onLayout: (event: LayoutChangeEvent) => { viewport.current = event.nativeEvent.layout.height; },
    onContentSizeChange: (_width: number, height: number) => { content.current = height; },
    onScrollToIndexFailed: (info: { index: number; averageItemLength: number }) => {
      // Below what was measured: go near it so those rows get measured; the jump then corrects from what is on screen.
      list.current?.getScrollResponder()?.scrollTo({ y: info.averageItemLength * info.index, animated: false });
    },
  }), [onViewableItemsChanged, stopJump]);
  return { jump, toTop, listProps };
}
