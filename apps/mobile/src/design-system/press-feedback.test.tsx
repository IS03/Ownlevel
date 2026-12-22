import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { fireEvent, render } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';
import { withTiming } from 'react-native-reanimated';

import { pressScaleByVariant, pressTiming, pressedVeil } from './interaction';
import { motion, palette } from './brand';
import { PressFeedback } from './press-feedback';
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
    expect(pressedVeil.light).toBe('rgba(201,182,138,0.24)');
    expect(pressedVeil.dark).toBe('rgba(201,182,138,0.13)');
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
