import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet, Text } from 'react-native';
import { withTiming } from 'react-native-reanimated';

import { pressOutset, pressScaleByVariant, pressTiming, pressedVeil, pressedVeilOnFill } from './interaction';
import { layout, motion, palette, space } from './brand';
import { GlassPressTarget, PressFeedback } from './press-feedback';
import * as haptics from '@/platform/haptics';

import { OwnlevelThemeProvider } from './theme';
import { ChipGroup, SegmentedControl } from './selection';
import * as motionModule from './motion';

jest.mock('./motion', () => ({ ...jest.requireActual<typeof import('./motion')>('./motion'), useReduceMotion: jest.fn(() => false) }));

const mockedReduce = jest.mocked(motionModule.useReduceMotion);
const setup = (props: Partial<import('react').ComponentProps<typeof PressFeedback>> = {}) =>
  render(<OwnlevelThemeProvider><PressFeedback accessibilityRole="button" accessibilityLabel="Fila" testID="row" {...props} /></OwnlevelThemeProvider>);

beforeEach(() => { mockedReduce.mockReturnValue(false); jest.mocked(withTiming).mockClear(); });

describe('interaction tokens (derived from the brand, no new hex)', () => {
  it('the veil is the brand champagne with alpha 0.24 (light) and 0.13 (dark)', () => {
    expect(palette.dark.accent).toBe('#C9B68A');
    expect(pressedVeil(palette.dark.accent, false)).toBe('rgba(201,182,138,0.24)');
    expect(pressedVeil(palette.dark.accent, true)).toBe('rgba(201,182,138,0.13)');
  });
  it('timing and scales come from the brand motion', () => {
    expect(pressTiming).toMatchObject({ inMs: 120, outMs: motion.duration.fast, easing: motion.easing });
    expect(pressScaleByVariant).toEqual({ row: 0.985, card: 0.985, control: motion.pressScale, text: 1 });
  });
});

describe('PressFeedback', () => {
  it('has a hidden, inert veil and fades it in 120 ms and out 200 ms', () => {
    const view = setup();
    const veil = view.getByTestId('press-veil', { includeHiddenElements: true });
    expect(veil.props.pointerEvents).toBe('none');
    expect(veil.props.accessibilityElementsHidden).toBe(true);
    fireEvent(view.getByTestId('row'), 'pressIn');
    expect(withTiming).toHaveBeenLastCalledWith(1, expect.objectContaining({ duration: 120 }));
    fireEvent(view.getByTestId('row'), 'pressOut');
    expect(withTiming).toHaveBeenLastCalledWith(0, expect.objectContaining({ duration: 200 }));
  });
  it('shrinks rows slightly and controls to 95 %, and with Reduce Motion only the veil shows', () => {
    const scaleAfterPress = (variant: 'row' | 'control') => {
      const view = setup({ variant });
      fireEvent(view.getByTestId('row'), 'pressIn');
      view.rerender(<OwnlevelThemeProvider><PressFeedback accessibilityRole="button" accessibilityLabel="Fila" testID="row" variant={variant} /></OwnlevelThemeProvider>);
      const scale = StyleSheet.flatten(view.getByTestId('row').props.style).transform?.[0]?.scale;
      view.unmount();
      return scale;
    };
    expect(scaleAfterPress('row')).toBe(0.985);
    expect(scaleAfterPress('control')).toBe(motion.pressScale);
    mockedReduce.mockReturnValue(true);
    expect(scaleAfterPress('row')).toBe(1);
    expect(scaleAfterPress('control')).toBe(1);
  });
  it('has no veil when disabled and the text variant dims its content instead', () => {
    const disabled = setup({ disabled: true });
    expect(disabled.queryByTestId('press-veil', { includeHiddenElements: true })).toBeNull();
    fireEvent(disabled.getByTestId('row'), 'pressIn');
    expect(withTiming).not.toHaveBeenCalled();
    disabled.unmount();
    const text = setup({ variant: 'text' });
    expect(text.queryByTestId('press-veil', { includeHiddenElements: true })).toBeNull();
  });
  it('never overrides the opacity of a disabled control', () => {
    for (const variant of ['row', 'card', 'control', 'text'] as const) {
      const view = setup({ disabled: true, variant, style: { opacity: 0.4 } });
      expect(StyleSheet.flatten(view.getByTestId('row').props.style).opacity).toBe(0.4);
      view.unmount();
    }
  });
  it('with feedback off it neither responds nor becomes disabled', () => {
    const onPress = jest.fn();
    const view = setup({ feedback: false, onPress });
    fireEvent(view.getByTestId('row'), 'pressIn');
    expect(withTiming).not.toHaveBeenCalled();
    fireEvent.press(view.getByTestId('row'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('keeps role, label and state intact', () => {
    const view = setup({ accessibilityState: { selected: true } });
    expect(view.getByRole('button', { name: 'Fila' }).props.accessibilityState).toMatchObject({ selected: true });
  });
});

describe('air around the content (#892)', () => {
  const box = (props: Parameters<typeof setup>[0]) => {
    const view = setup(props);
    const { top, right, bottom, left, borderRadius } = StyleSheet.flatten(view.getByTestId('press-veil', { includeHiddenElements: true }).props.style);
    view.unmount();
    return { top, right, bottom, left, borderRadius };
  };
  const out = (horizontal: number, vertical: number, borderRadius: number) => ({ top: -vertical, bottom: -vertical, left: -horizontal, right: -horizontal, borderRadius });
  it('comes from brand space and stays inside the 16 pt screen margin', () => {
    expect(pressOutset).toEqual({ horizontal: space.sm, vertical: space.xs, tight: space.xxs });
    expect(pressOutset.horizontal).toBeLessThan(layout.screenPadding);
  });
  it('rows and cards without a surface get it by default, with a radius that follows', () => {
    expect(box({})).toEqual(out(12, 8, 20));
    expect(box({ variant: 'card' })).toEqual(out(12, 8, 20));
  });
  it("counts the surface's own padding, so stacked rows do not cover each other", () => {
    expect(box({ style: { paddingVertical: 12 } })).toEqual(out(12, 0, 12));
    expect(box({ style: { padding: 4, paddingHorizontal: 18 } })).toEqual(out(0, 4, 12));
  });
  it('follows the shape of a surface with its own fill or border, and controls stay as they were', () => {
    expect(box({ style: { backgroundColor: '#fff' } })).toEqual(out(0, 0, 12));
    expect(box({ style: { borderWidth: 1 } })).toEqual(out(0, 0, 12));
    expect(box({ variant: 'control' })).toEqual(out(0, 0, 12));
  });
  it('an explicit outset keeps the given radius, and the layout of the row never changes', () => {
    expect(box({ outset: pressOutset.tight })).toEqual(out(4, 4, 12));
    expect(box({ outset: { horizontal: 12, vertical: 0 }, radius: 10 })).toEqual(out(12, 0, 10));
    const view = setup({ style: { minHeight: 44 } });
    expect(StyleSheet.flatten(view.getByTestId('row').props.style)).toEqual({ minHeight: 44, transform: [{ scale: 1 }] });
  });
});

describe('selection haptics (D4)', () => {
  it('SegmentedControl and ChipGroup tic only when the value changes', () => {
    const spy = jest.spyOn(haptics, 'triggerMetricHaptic').mockImplementation(() => undefined);
    const onChange = jest.fn();
    const options = [{ value: 'a', label: 'Uno' }, { value: 'b', label: 'Dos' }] as const;
    const view = render(<OwnlevelThemeProvider><SegmentedControl accessibilityLabel="S" onChange={onChange} options={options} value="a" />
      <ChipGroup accessibilityLabel="C" onChange={onChange} options={options} value="a" /></OwnlevelThemeProvider>);
    const radios = (label: string) => view.getAllByRole('radio', { name: label });
    fireEvent.press(radios('Uno')[0]); fireEvent.press(radios('Uno')[1]);
    expect(spy).not.toHaveBeenCalled();
    fireEvent.press(radios('Dos')[0]); fireEvent.press(radios('Dos')[1]);
    expect(spy).toHaveBeenCalledTimes(2);
    expect(onChange).toHaveBeenCalledWith('b');
    spy.mockRestore();
  });
});

describe('pulido-04b: fill veil and glass targets', () => {
  const veilColor = (view: ReturnType<typeof render>) => StyleSheet.flatten(view.getByTestId('press-veil', { includeHiddenElements: true }).props.style).backgroundColor;
  it('on an action fill the veil is the warm dark onAction, the same in light and dark, so it shows on champagne', () => {
    expect(palette.dark.onAction).toBe('#1A1710');
    expect(veilColor(setup({ surface: 'fill' }))).toBe(pressedVeilOnFill(palette.dark.onAction));
    expect(veilColor(setup())).toBe(pressedVeil(palette.dark.accent, false));
  });
  it('a small glass control keeps the 44 pt target over the glass, never inside a wrapper that scales it', () => {
    const onPress = jest.fn();
    const view = render(<OwnlevelThemeProvider><GlassPressTarget height={34} radius={17} testID="chip" accessibilityRole="button" accessibilityLabel="Año pasado" onPress={onPress}>
      <Text>Año pasado</Text></GlassPressTarget></OwnlevelThemeProvider>);
    const target = view.getByRole('button', { name: 'Año pasado' });
    expect(StyleSheet.flatten(target.props.style)).toMatchObject({ position: 'absolute', top: 0, bottom: 0, left: -5, right: -5 });
    let box = target.parent;
    while (box && !StyleSheet.flatten(box.props.style)?.minHeight) box = box.parent;
    expect(StyleSheet.flatten(box!.props.style).minHeight).toBe(44);
    // The veil is cut back to the 34 pt capsule.
    expect(StyleSheet.flatten(view.getByTestId('press-veil', { includeHiddenElements: true }).props.style)).toMatchObject({ top: 5, bottom: 5, left: 5, right: 5, borderRadius: 17 });
    // The glass content is not a second VoiceOver element.
    expect(view.queryByText('Año pasado')).toBeNull();
    fireEvent.press(target); expect(onPress).toHaveBeenCalledTimes(1);
  });
});
