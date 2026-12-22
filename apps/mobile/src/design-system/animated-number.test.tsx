import { act, render, renderHook } from '@testing-library/react-native';
import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { StyleSheet } from 'react-native';
import { OwnlevelThemeProvider } from './theme';
import { AnimatedNumber, useTweenedNumber } from './animated-number';

let mockReduced = false;
jest.mock('./motion', () => ({ ...jest.requireActual<object>('./motion'), useReduceMotion: () => mockReduced }));

describe('useTweenedNumber', () => {
  beforeEach(() => { jest.useFakeTimers(); mockReduced = false; });
  afterEach(() => { jest.useRealTimers(); });
  it('counts from the value on screen to the new one, ending exact at the target precision', () => {
    const view = renderHook(({ value }: { value: number | null }) => useTweenedNumber(value), { initialProps: { value: 1674 as number | null } });
    view.rerender({ value: 2174 });
    expect(view.result.current).toBe(1674);
    act(() => { jest.advanceTimersByTime(200); });
    const mid = view.result.current!;
    expect(mid).toBeGreaterThan(1674); expect(mid).toBeLessThan(2174); expect(Number.isInteger(mid)).toBe(true);
    act(() => { jest.advanceTimersByTime(1000); });
    expect(view.result.current).toBe(2174);
  });
  it('missing never animates: to and from null it switches at once', () => {
    const view = renderHook(({ value }: { value: number | null }) => useTweenedNumber(value), { initialProps: { value: 137.5 as number | null } });
    view.rerender({ value: null });
    expect(view.result.current).toBeNull();
    view.rerender({ value: 90 });
    expect(view.result.current).toBe(90);
  });
  describe('fromEmpty (#510, rings only)', () => {
    const hook = (initial: number | null) => renderHook(({ value }: { value: number | null }) => useTweenedNumber(value, undefined, { fromEmpty: true }), { initialProps: { value: initial } });
    it('a first value after mount counts up from an empty ring: never the full ring first, and it ends exact', () => {
      const view = hook(null);
      expect(view.result.current).toBeNull(); // missing stays missing
      view.rerender({ value: 12900 });
      expect(view.result.current).toBe(0);
      act(() => { jest.advanceTimersByTime(250); });
      const mid = view.result.current!;
      expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(12900);
      act(() => { jest.advanceTimersByTime(1500); });
      expect(view.result.current).toBe(12900);
    });
    it('mounting with a value never animates, and a value going back to missing is missing at once', () => {
      const view = hook(8000);
      expect(view.result.current).toBe(8000);
      view.rerender({ value: null });
      expect(view.result.current).toBeNull();
    });
    it('without the option the first value still switches at once (the default contract)', () => {
      const view = renderHook(({ value }: { value: number | null }) => useTweenedNumber(value), { initialProps: { value: null as number | null } });
      view.rerender({ value: 90 });
      expect(view.result.current).toBe(90);
    });
  });
  describe('toEmpty (#510, rings only)', () => {
    const hook = (initial: number | null) => renderHook(({ value }: { value: number | null }) => useTweenedNumber(value, undefined, { fromEmpty: true, toEmpty: true }), { initialProps: { value: initial } });
    it('a confirmed value going back to missing drains to an empty ring, then ends on null (never on 0)', () => {
      const view = hook(12900);
      view.rerender({ value: null });
      expect(view.result.current).toBe(12900); // the frame before draining: never an instant empty
      act(() => { jest.advanceTimersByTime(250); });
      const mid = view.result.current!;
      expect(mid).toBeGreaterThan(0); expect(mid).toBeLessThan(12900);
      act(() => { jest.advanceTimersByTime(1500); });
      expect(view.result.current).toBeNull();
    });
    it('with `drawn`, draining starts from the value that draws the same (a lap past the goal never grows back)', () => {
      const turns = (v: number) => { const f = v / 8000; return f <= 1 ? f : 1 + ((f - 1) % 1 || 1); };
      const drawn = (v: number) => 8000 * turns(v);
      const view = renderHook(({ value }: { value: number | null }) => useTweenedNumber(value, undefined, { fromEmpty: true, toEmpty: true, drawn }), { initialProps: { value: 18000 as number | null } });
      view.rerender({ value: null });
      expect(view.result.current).toBe(18000); // the frame before draining: the confirmed drawing
      const seen: number[] = [];
      for (let i = 0; i < 60; i++) { act(() => { jest.advanceTimersByTime(16); }); if (view.result.current !== null) seen.push(turns(view.result.current)); }
      expect(seen[0]).toBeLessThanOrEqual(1.25);
      for (let i = 1; i < seen.length; i++) expect(seen[i]).toBeLessThanOrEqual(seen[i - 1]);
      expect(view.result.current).toBeNull();
    });
    it('Reduce Motion: back to missing is missing at once', () => {
      mockReduced = true;
      const view = hook(12900);
      view.rerender({ value: null });
      expect(view.result.current).toBeNull();
    });
    it('a confirmed zero going back to missing has nothing to drain; a value arriving mid-drain counts from where the ring is', () => {
      const zero = hook(0);
      zero.rerender({ value: null });
      expect(zero.result.current).toBeNull();
      const view = hook(8000);
      view.rerender({ value: null });
      act(() => { jest.advanceTimersByTime(150); });
      const drained = view.result.current!;
      view.rerender({ value: 9000 });
      expect(view.result.current).toBe(drained);
      act(() => { jest.advanceTimersByTime(2000); });
      expect(view.result.current).toBe(9000);
    });
  });
});

describe('AnimatedNumber', () => {
  beforeEach(() => { jest.useFakeTimers(); mockReduced = false; });
  afterEach(() => { jest.useRealTimers(); });
  const kg = (n: number) => `${new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(n)} kg`;
  const number = (value: number | null, props: Partial<Parameters<typeof AnimatedNumber>[0]> = {}) => <OwnlevelThemeProvider initialMode="dark"><AnimatedNumber testID="n" value={value} format={kg} {...props} /></OwnlevelThemeProvider>;
  const text = (view: ReturnType<typeof render>) => String(view.getByTestId('n').props.children);
  const wait = (ms: number) => act(() => { jest.advanceTimersByTime(ms); });

  it('mounts on the final value, in tabular figures, with its comma', () => {
    const view = render(number(111.5));
    expect(text(view)).toBe('111,5 kg');
    expect(StyleSheet.flatten(view.getByTestId('n').props.style).fontVariant).toEqual(['tabular-nums']);
    wait(1000);
    expect(text(view)).toBe('111,5 kg');
  });
  it('counts to a new value keeping the decimals of the final text in every frame; VoiceOver only has the final one', () => {
    const view = render(number(108));
    view.rerender(number(111.5));
    const seen: string[] = [];
    for (let i = 0; i < 40; i++) {
      wait(16); seen.push(text(view));
      expect(view.getByTestId('n').props.accessibilityLabel).toBe('111,5 kg');
    }
    const between = seen.filter(value => value !== '108 kg');
    expect(new Set(between).size).toBeGreaterThan(3);
    for (const value of between) expect(value).toMatch(/^1\d\d,\d kg$/);
    expect(seen.at(-1)).toBe('111,5 kg');
  });
  it('a new value mid-count goes on from the one on screen', () => {
    const view = render(number(1000));
    view.rerender(number(2000));
    wait(100);
    const mid = text(view);
    expect(mid).not.toBe('1.000 kg'); expect(mid).not.toBe('2.000 kg');
    view.rerender(number(3000));
    expect(text(view)).toBe(mid);
    wait(1000);
    expect(text(view)).toBe('3.000 kg');
  });
  it('missing is never zero: to and from it, it switches at once', () => {
    const view = render(number(null, { accessibilityLabel: 'Sin dato' }));
    expect(text(view)).toBe('—');
    view.rerender(number(82));
    expect(text(view)).toBe('82 kg');
    view.rerender(number(null));
    expect(text(view)).toBe('—');
    expect(view.getByTestId('n').props.accessibilityLabel).toBeUndefined();
  });
  it('countFromZero counts once as it appears, and a later render never counts again', () => {
    const view = render(number(4320, { countFromZero: true }));
    expect(text(view)).toBe('0 kg');
    expect(view.getByTestId('n').props.accessibilityLabel).toBe('4.320 kg');
    wait(1000);
    expect(text(view)).toBe('4.320 kg');
    view.rerender(number(4320, { countFromZero: true }));
    wait(16);
    expect(text(view)).toBe('4.320 kg');
  });
  it('Reduce Motion shows the final value at once, also with countFromZero', () => {
    mockReduced = true;
    const view = render(number(10, { countFromZero: true }));
    expect(text(view)).toBe('10 kg');
    view.rerender(number(20));
    expect(text(view)).toBe('20 kg');
  });
});
