import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { pressOutset, useReduceMotion } from '@/design-system';
import { HomePageControl } from './home-page-control';
import { useHomeGutter } from './home-ui';

/**
 * Swipe and explicit buttons expose the same pages, including to VoiceOver.
 * Pages span the full screen width (each keeps the gutter inside), so two pages are 2 × gutter apart and
 * leave through the screen edge; the page that leaves also fades with the swipe.
 * The viewport uses the tallest measured page, so the dots and sections below never jump on a swipe.
 * `period` names what the pages show: changing it keeps the page and the room the period left behind had, so a shorter one (or its
 * silhouette) does not pull up what is below (#1010).
 */
export function HomeCarousel({ pages, period }: { pages: { label: string; content: ReactNode }[]; period?: string }) {
  const reduceMotion = useReduceMotion();
  const window = useWindowDimensions();
  const gutter = useHomeGutter();
  const [width, setWidth] = useState(Math.max(1, window.width - gutter.paddingLeft - gutter.paddingRight));
  const pageWidth = width + gutter.paddingLeft + gutter.paddingRight;
  const [page, setPage] = useState(0);
  const currentPage = useRef(0);
  const [offset] = useState(() => new Animated.Value(0));
  const heights = useRef<number[]>([]);
  const held = useRef(0), shown = useRef(period);
  useLayoutEffect(() => {
    if (shown.current === period) return;
    shown.current = period;
    held.current = Math.max(0, ...heights.current.filter(value => value !== undefined));
  }, [period]);
  // Heights of another width or text size say nothing about this one.
  useLayoutEffect(() => { held.current = 0; }, [pageWidth, window.fontScale]);
  // The estimate holds the layout until all three pages report their natural height.
  const [height, setHeight] = useState(ESTIMATED_HEIGHT * Math.max(1, window.fontScale));
  const measure = (index: number, next: number) => {
    if (next <= 0 || heights.current[index] === next) return;
    heights.current[index] = next;
    if (pages.every((_, pageIndex) => heights.current[pageIndex] !== undefined)) {
      setHeight(Math.max(held.current, ...heights.current.slice(0, pages.length)));
    } else setHeight(current => Math.max(current, next));
  };
  const pageAt = (x: number) => Math.max(0, Math.min(pages.length - 1, Math.round(x / pageWidth)));
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ x: currentPage.current * pageWidth, animated: false });
  }, [pageWidth]);
  const select = useCallback((index: number) => {
    setPage(index);
    currentPage.current = index;
    scroll.current?.scrollTo({ x: index * pageWidth, animated: !reduceMotion });
  }, [pageWidth, reduceMotion]);
  const scrub = useCallback((position: number) => scroll.current?.scrollTo({ x: position * pageWidth, animated: false }), [pageWidth]);
  return (
    <View onLayout={event => {
      const next = event.nativeEvent.layout.width;
      if (next > 0 && next !== width) setWidth(next);
    }} testID="home-week-carousel">
      <Animated.View style={[styles.viewport, { height, marginLeft: -gutter.paddingLeft, marginRight: -gutter.paddingRight }]} testID="home-week-viewport">
      <Animated.ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.pages} decelerationRate="fast" directionalLockEnabled horizontal nestedScrollEnabled
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: offset } } }], { useNativeDriver: true })} scrollEventThrottle={16}
        onMomentumScrollEnd={event => {
          const next = pageAt(event.nativeEvent.contentOffset.x);
          currentPage.current = next; setPage(next);
        }}
        pagingEnabled ref={scroll} removeClippedSubviews={false} showsHorizontalScrollIndicator={false} style={styles.pager} testID="home-week-pager">
        {pages.map((item, index) => <View accessibilityElementsHidden={page !== index}
          importantForAccessibility={page === index ? 'auto' : 'no-hide-descendants'} key={item.label}
          onLayout={event => measure(index, Math.ceil(event.nativeEvent.layout.height))}
          style={{ width: pageWidth, paddingVertical: pressOutset.vertical, paddingLeft: gutter.paddingLeft, paddingRight: gutter.paddingRight }} testID={`home-week-content-${index}`}>
          <Animated.View style={{ opacity: offset.interpolate({
            inputRange: [(index - 1) * pageWidth, index * pageWidth, (index + 1) * pageWidth], outputRange: [0, 1, 0], extrapolate: 'clamp',
          }) }}>
            {item.content}
          </Animated.View>
        </View>)}
      </Animated.ScrollView>
      </Animated.View>
      <View style={styles.indicators} testID="home-week-pagination">
        <HomePageControl labels={pages.map(item => item.label)} offset={offset} onScrub={scrub} onSelect={select} page={page} width={pageWidth} />
      </View>
    </View>
  );
}

const ESTIMATED_HEIGHT = 172;

const styles = StyleSheet.create({
  // The pages carry the room of the press veil above and below; the margin keeps the first line where it was.
  viewport: { overflow: 'hidden', marginTop: -pressOutset.vertical },
  pager: { flexGrow: 0, flexShrink: 0 },
  pages: { alignItems: 'flex-start' },
  indicators: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
});
