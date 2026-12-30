import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useFocusEffect } from 'expo-router';
import Reanimated, { Easing, useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { brandTokens, pressOutset, useReduceMotion } from '@/design-system';
import { HomePageControl } from './home-page-control';
import { useHomeGutter } from './home-ui';

/**
 * Swipe and explicit buttons expose the same pages, including to VoiceOver.
 * Pages span the full screen width (each keeps the gutter inside), so two pages are 2 × gutter apart and
 * leave through the screen edge; the page that leaves also fades with the swipe.
 * The viewport uses the tallest measured page, so the dots and sections below never jump on a swipe.
 * `period` names what the pages show. Going back and forth keeps the page and the tallest room seen, so a shorter period (or its
 * silhouette) never pulls up what is below; a taller one opens its room softly, once. The extra room is given back out of sight, when
 * Inicio loses focus, and as soon as the width or the text size changes (#1010).
 */
export function HomeCarousel({ pages, period, summary }: { pages: { label: string; content: ReactNode }[]; period?: string;
  /** What VoiceOver calls the page control, e.g. «Resumen de esta semana». */
  summary?: string }) {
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
  // The estimate holds the layout until all three pages report their natural height.
  const [height, setHeight] = useState(ESTIMATED_HEIGHT * Math.max(1, window.fontScale));
  const [soft, setSoft] = useState(false);
  const tallest = () => Math.max(0, ...heights.current.filter(value => value !== undefined));
  useLayoutEffect(() => {
    if (shown.current === period) return;
    shown.current = period;
    held.current = Math.max(held.current, tallest());
    setSoft(true);
  }, [period]);
  const release = useCallback(() => {
    held.current = 0;
    if (tallest() > 0) { setSoft(false); setHeight(tallest()); }
  }, []);
  // Room held for another width or text size says nothing about this one; each page then reports its own again.
  // eslint-disable-next-line react-hooks/set-state-in-effect -- before paint, from heights only the layout knows
  useLayoutEffect(release, [pageWidth, release, window.fontScale]);
  const measure = (index: number, next: number) => {
    if (next <= 0 || heights.current[index] === next) return;
    heights.current[index] = next;
    if (pages.every((_, pageIndex) => heights.current[pageIndex] !== undefined)) {
      setHeight(Math.max(held.current, ...heights.current.slice(0, pages.length)));
    } else setHeight(current => Math.max(current, next));
  };
  const viewport = useAnimatedStyle(() => ({ height: soft && !reduceMotion ? withTiming(height, GROW) : height }), [height, reduceMotion, soft]);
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
      {soft ? <OnLeave run={release} /> : null}
      <Reanimated.View style={[styles.viewport, { marginLeft: -gutter.paddingLeft, marginRight: -gutter.paddingRight }, viewport]} testID="home-week-viewport">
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
      </Reanimated.View>
      <View style={styles.indicators} testID="home-week-pagination">
        <HomePageControl labels={pages.map(item => item.label)} offset={offset} onScrub={scrub} onSelect={select} page={page} summary={summary} width={pageWidth} />
      </View>
    </View>
  );
}

/** Runs when Inicio loses focus: nobody sees the room change. */
function OnLeave({ run }: { run: () => void }) {
  useFocusEffect(useCallback(() => run, [run]));
  return null;
}

const ESTIMATED_HEIGHT = 172;
const GROW = { duration: brandTokens.motion.duration.fast, easing: Easing.bezier(...brandTokens.motion.easing) };

const styles = StyleSheet.create({
  // The pages carry the room of the press veil above and below; the margin keeps the first line where it was.
  viewport: { overflow: 'hidden', marginTop: -pressOutset.vertical },
  pager: { flexGrow: 0, flexShrink: 0 },
  pages: { alignItems: 'flex-start' },
  indicators: { alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
});
