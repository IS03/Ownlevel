import { fireEvent, render } from '@testing-library/react-native';
import { describe, expect, it, jest } from '@jest/globals';
import type { ReactNode } from 'react';
import { OwnlevelThemeProvider } from '@/design-system';
import { triggerHaptic } from '@/platform/haptics';
import { EMPTY_ROW, MetricDuration, durationHours } from './metric-duration.ios';
import { metricRaw } from './metric-entry-model';
jest.mock('@/platform/haptics', () => ({ triggerHaptic: jest.fn() }));
jest.mock('expo', () => {
  const { View } = jest.requireActual<typeof import('react-native')>('react-native');
  return { ...jest.requireActual<object>('expo'), requireNativeView: (_module: string, name: string) => function NativeView({ children, ...props }: { children?: ReactNode }) {
    return <View {...props} testID={`native-${name}`}>{children}</View>;
  } };
});
describe('native metric duration wheels', () => {
  const rows = (json: unknown) => JSON.stringify(json).match(/— (h|min)/g) ?? [];
  it('#815: an empty entry sits on the "sin dato" row, and staying there creates no reading', () => {
    const onChange = jest.fn(), value = metricRaw(null, true);
    const view = render(<OwnlevelThemeProvider initialMode="light"><MetricDuration value={value} disabled={false} allowEmpty onChange={onChange} /></OwnlevelThemeProvider>);
    const [hours, minutes] = view.getAllByTestId('native-PickerView');
    expect(hours.props.selection).toBe(EMPTY_ROW);
    expect(minutes.props.selection).toBe(EMPTY_ROW);
    expect(rows(view.toJSON())).toEqual(['— h', '— min']);
    fireEvent(minutes, 'selectionChange', { nativeEvent: { selection: EMPTY_ROW } });
    expect(onChange).not.toHaveBeenCalled();
  });
  it.each([0, 1])('#815: choosing 0 on empty wheel %i is a real 0 h 0 min', index => {
    const onChange = jest.fn(), value = metricRaw(null, true);
    const view = render(<OwnlevelThemeProvider initialMode="light"><MetricDuration value={value} disabled={false} allowEmpty onChange={onChange} /></OwnlevelThemeProvider>);
    fireEvent(view.getAllByTestId('native-PickerView')[index], 'selectionChange', { nativeEvent: { selection: 0 } });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenLastCalledWith({ ...value, hours: '0', minutes: '0' });
  });
  it('#815: the other wheel becomes 0 with the first choice, and going back to "sin dato" empties both', () => {
    const onChange = jest.fn(), empty = metricRaw(null, true);
    const wrap = (value: typeof empty) => <OwnlevelThemeProvider initialMode="light"><MetricDuration value={value} disabled={false} allowEmpty onChange={onChange} /></OwnlevelThemeProvider>;
    const view = render(wrap(empty));
    fireEvent(view.getAllByTestId('native-PickerView')[1], 'selectionChange', { nativeEvent: { selection: 10 } });
    expect(onChange).toHaveBeenLastCalledWith({ ...empty, hours: '0', minutes: '10' });
    view.rerender(wrap({ ...empty, hours: '0', minutes: '10' }));
    expect(view.getAllByTestId('native-PickerView').map(wheel => wheel.props.selection)).toEqual([0, 10]);
    fireEvent(view.getAllByTestId('native-PickerView')[0], 'selectionChange', { nativeEvent: { selection: EMPTY_ROW } });
    expect(onChange).toHaveBeenLastCalledWith(empty);
  });
  it('#815: wheels that start from a reading have no "sin dato" row', () => {
    const view = render(<OwnlevelThemeProvider initialMode="light"><MetricDuration value={metricRaw(90, true)} disabled={false} onChange={jest.fn()} /></OwnlevelThemeProvider>);
    expect(rows(view.toJSON())).toEqual([]);
  });
  it.each([false, true])('preserves exact hours/minutes and reports whole-minute wheel changes (dark=%s)', dark => {
    const onChange = jest.fn(), value = { value: '14405', hours: '240', minutes: '5' };
    const view = render(<OwnlevelThemeProvider initialMode={dark ? 'dark' : 'light'}><MetricDuration value={value} disabled={false} onChange={onChange} /></OwnlevelThemeProvider>);
    const [hours, minutes] = view.getAllByTestId('native-PickerView');
    expect(hours.props.selection).toBe(240); expect(minutes.props.selection).toBe(5); expect(durationHours('240')).toContain(240);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent(minutes, 'selectionChange', { nativeEvent: { selection: 15 } });
    expect(onChange).toHaveBeenLastCalledWith({ ...value, minutes: '15' }); expect(triggerHaptic).toHaveBeenCalledWith('stepperChange');
    fireEvent(hours, 'selectionChange', { nativeEvent: { selection: 8 } });
    expect(onChange).toHaveBeenLastCalledWith({ ...value, hours: '8' });
  });
});
