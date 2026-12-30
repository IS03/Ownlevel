import { act, renderHook } from '@testing-library/react-native';
import { afterEach, describe, expect, it, jest } from '@jest/globals';
import { Dimensions, Keyboard, TextInput, type ScrollView } from 'react-native';
import { revealOffset, useRevealFocused } from './keyboard-reveal';

// A sheet whose scroll starts 140 pt down the screen and is 400 pt tall; the keyboard hides its last 26 pt.
const base = { viewport: { y: 140, height: 400 }, offset: 0, hidden: 26, margin: 24 };
describe('revealOffset (#1012)', () => {
  it('leaves a field that is already whole where it is', () => {
    expect(revealOffset({ ...base, field: { y: 200, height: 48 } })).toBeNull();
    expect(revealOffset({ ...base, field: { y: 442, height: 48 } })).toBeNull(); // ends exactly at the limit: 540 − 26 − 24
  });
  it('counts what is above the scroll: brings a covered field just over the keyboard', () => {
    expect(revealOffset({ ...base, field: { y: 500, height: 48 } })).toBe(58);
    expect(revealOffset({ ...base, offset: 30, field: { y: 700, height: 96 } })).toBe(336);
  });
  it('goes back up for a field left behind the header, never past the start', () => {
    expect(revealOffset({ ...base, offset: 200, field: { y: 100, height: 48 } })).toBe(136);
    expect(revealOffset({ ...base, offset: 20, field: { y: 100, height: 48 } })).toBe(0);
    expect(revealOffset({ ...base, offset: 0, field: { y: 150, height: 48 } })).toBeNull();
  });
  it('shows the end of a field taller than the free area', () => {
    expect(revealOffset({ ...base, offset: 100, field: { y: 100, height: 600 } })).toBe(310);
  });
});

describe('useRevealFocused (#1012)', () => {
  const initial = Dimensions.get('window');
  afterEach(() => { jest.restoreAllMocks(); Dimensions.set({ window: initial, screen: Dimensions.get('screen') }); });
  type Measure = (done: (x: number, y: number, width: number, height: number) => void) => void;
  const box = (y: number, height: number) => ({ measureInWindow: ((done) => done(0, y, 300, height)) as Measure });
  function mount(reduced: boolean) {
    Dimensions.set({ window: { ...initial, fontScale: 1 }, screen: Dimensions.get('screen') });
    let shown = () => {};
    jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, done: () => void) => { if (name === 'keyboardDidShow') shown = done; return { remove: jest.fn() }; }) as never);
    const scrollTo = jest.fn(), focused = jest.spyOn(TextInput.State, 'currentlyFocusedInput');
    const { result } = renderHook(() => useRevealFocused(26, reduced));
    result.current.ref.current = { getNativeScrollRef: () => box(140, 400), scrollTo } as unknown as ScrollView;
    return { result, scrollTo, focused, keyboard: () => act(() => shown()) };
  }
  it.each([[false, true], [true, false]])('Reduce Motion %s: brings the covered field up when the keyboard is there, animated %s', (reduced, animated) => {
    const { scrollTo, focused, keyboard, result } = mount(reduced);
    focused.mockReturnValue(box(500, 48) as never);
    keyboard();
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 58, animated });
    result.current.onScroll({ nativeEvent: { contentOffset: { y: 58 } } } as never);
    focused.mockReturnValue(box(600, 96) as never); // the note, further down: from where the scroll is now
    result.current.onLayout({} as never);
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 264, animated });
  });
  it('does nothing with no field focused, or with the field in sight', () => {
    const { scrollTo, focused, keyboard } = mount(false);
    focused.mockReturnValue(null as never); keyboard();
    focused.mockReturnValue(box(200, 48) as never); keyboard();
    expect(scrollTo).not.toHaveBeenCalled();
  });
});
