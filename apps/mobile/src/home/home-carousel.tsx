import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';

import { brandTokens, motionDurations, pressOutset, useReduceMotion } from '@/design-system';
import { HomePageControl } from './home-page-control';
import { useHomeGutter } from './home-ui';

/**
 * Swipe and explicit buttons expose the same pages, including to VoiceOver.
 * Pages span the full screen width (each keeps the gutter inside), so two pages are 2 × gutter apart and
 * leave through the screen edge; the page that leaves also fades with the swipe.
 * The viewport is as tall as the page on show (#890): the dots always sit right below its content.
 */
export function HomeCarousel({ pages }: { pages: { label: string; content: ReactNode }[] }) {
  const reduceMotion = useReduceMotion();
  const window = useWindowDimensions();
  const gutter = useHomeGutter();
  const [width, setWidth] = useState(Math.max(1, window.width - gutter.paddingLeft - gutter.paddingRight));
  const pageWidth = width + gutter.paddingLeft + gutter.paddingRight;
  const [page, setPage] = useState(0);
  const currentPage = useRef(0);
  const [offset] = useState(() => new Animated.Value(0));
  const heights = useRef<number[]>([]);
  // Only until the first page is measured: about what a usual week takes.
  const [height] = useState(() => new Animated.Value(ESTIMATED_HEIGHT * Math.max(1, window.fontScale)));
  const fit = useCallback((index: number, animated: boolean) => {
    const next = heights.current[index];
    if (!next) return;
    height.stopAnimation();
    if (animated && !reduceMotion) Animated.timing(height, { toValue: next, duration: motionDurations.base, easing: Easing.bezier(...brandTokens.motion.easing), useNativeDriver: false }).start();
    else height.setValue(next);
  }, [height, reduceMotion]);
  const measure = (index: number, next: number) => {
    if (next <= 0 || heights.current[index] === next) return;
    const first = heights.current[index] === undefined;
    heights.current[index] = next;
    if (index === currentPage.current) fit(index, !first);
  };
  const pageAt = (x: number) => Math.max(0, Math.min(pages.length - 1, Math.round(x / pageWidth)));
  const scroll = useRef<ScrollView>(null);
  useEffect(() => {
    scroll.current?.scrollTo({ x: currentPage.current * pageWidth, animated: false });
  }, [pageWidth]);
  const select = useCallback((index: number) => {
    setPage(index);
    currentPage.current = index;
    fit(index, true);
    scroll.current?.scrollTo({ x: index * pageWidth, animated: !reduceMotion });
  }, [fit, pageWidth, reduceMotion]);
  const scrub = useCallback((position: number) => scroll.current?.scrollTo({ x: position * pageWidth, animated: false }), [pageWidth]);
  return (
    <View onLayout={event => {
      const next = event.nativeEvent.layout.width;
      if (next > 0 && next !== width) setWidth(next);
    }} testID="home-week-carousel">
      <Animated.View style={[styles.viewport, { height, marginLeft: -gutter.paddingLeft, marginRight: -gutter.paddingRight }]} testID="home-week-viewport">
      <Animated.ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.pages} decelerationRate="fast" directionalLockEnabled horizontal nestedScrollEnabled
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: offset } } }], { useNativeDriver: true })} scrollEventThrottle={16}
        // The height starts moving when the finger lifts, together with the page, not after it.
        onScrollEndDrag={event => {
          const target = event.nativeEvent.targetContentOffset?.x;
          if (target !== undefined) { currentPage.current = pageAt(target); fit(currentPage.current, true); }
        }}
        onMomentumScrollEnd={event => {
          const next = pageAt(event.nativeEvent.contentOffset.x), moved = next !== currentPage.current;
          currentPage.current = next; setPage(next);
          if (moved) fit(next, true);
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
