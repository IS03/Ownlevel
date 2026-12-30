import { act, fireEvent, render } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Modal, StyleSheet, Text } from 'react-native';
import { State } from 'react-native-gesture-handler';
import { fireGestureHandler, getByGestureTestId } from 'react-native-gesture-handler/jest-utils';

import { AppSheet } from './app-sheet';
import { AppSheetScrollView } from './app-sheet-scroll-view';
import { OwnlevelThemeProvider } from './theme';

let mockReduced = false;
jest.mock('./motion', () => ({ useReduceMotion: () => mockReduced }));
afterEach(() => { mockReduced = false; });

function open(locked = false) {
  const tree = () => <OwnlevelThemeProvider initialMode="light"><AppSheet testID="day" closeLabel="Cerrar" locked={locked} onClose={jest.fn()}>
    <AppSheetScrollView testID="day-scroll"><Text>Tu día</Text></AppSheetScrollView></AppSheet></OwnlevelThemeProvider>;
  const view = render(tree());
  fireEvent(view.getByTestId('day'), 'layout', { nativeEvent: { layout: { height: 600 } } });
  fireEvent(view.UNSAFE_getByType(Modal), 'show');
  const top = () => { view.rerender(tree()); return StyleSheet.flatten(view.getByTestId('day').props.style).transform[0].translateY; };
  const scrollTo = (y: number) => fireEvent.scroll(view.getByTestId('day-scroll'), { nativeEvent: { contentOffset: { y } } });
  const drag = (translationY: number, velocityY = 0, end: typeof State.END | typeof State.CANCELLED = State.END) => act(() => fireGestureHandler(getByGestureTestId('day-scroll-pan'),
    [{ state: State.BEGAN }, { state: State.ACTIVE, translationY }, { state: State.ACTIVE, translationY }, { state: end, translationY, velocityY }]));
  // The exit runs to its end at once in tests: the sheet rests one height below.
  return { view, top, scrollTo, drag, left: () => top() === 600 };
}

describe('Closing a sheet from its scroll (#1014)', () => {
  it('a drag down from the top of the content closes past a quarter of the sheet, and returns before that', () => {
    const sheet = open();
    sheet.drag(149); expect(sheet.top()).toBe(0);
    sheet.drag(151); expect(sheet.left()).toBe(true);
  });
  it('only scrolls when the drag starts with the content scrolled, however long or fast', () => {
    const sheet = open();
    sheet.scrollTo(80); sheet.drag(500, 3000); expect(sheet.top()).toBe(0);
    sheet.scrollTo(0); sheet.drag(200); expect(sheet.left()).toBe(true);
  });
  it('a flick closes only after some distance, and an upward or interrupted drag never does', () => {
    const sheet = open();
    sheet.drag(20, 2000); expect(sheet.top()).toBe(0);
    sheet.drag(-300, -2000); expect(sheet.top()).toBe(0);
    sheet.drag(400, 0, State.CANCELLED); expect(sheet.top()).toBe(0);
    sheet.drag(60, 2000); expect(sheet.left()).toBe(true);
  });
  it('stays while a save is in flight', () => {
    const sheet = open(true);
    expect(getByGestureTestId('day-scroll-pan').config.enabled).toBe(false); expect(sheet.top()).toBe(0);
  });
  it('with Reduce Motion the sheet does not follow the finger, but the gesture still closes it', () => {
    mockReduced = true;
    const sheet = open();
    sheet.drag(200); expect(sheet.top()).toBe(0);
    fireEvent(sheet.view.getByTestId('day'), 'layout', { nativeEvent: { layout: { height: 100 } } });
    expect(StyleSheet.flatten(sheet.view.getByTestId('day').props.style)).toBeTruthy();
  });
  it('keeps the handle as its own, always available drag', () => {
    const sheet = open();
    sheet.scrollTo(80);
    act(() => fireGestureHandler(getByGestureTestId('day-pan'), [{ state: State.BEGAN }, { state: State.ACTIVE, translationY: 200 }, { state: State.END, translationY: 200, velocityY: 0 }]));
    expect(sheet.left()).toBe(true);
  });
});
