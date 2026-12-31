import { beforeEach, expect, it, jest } from '@jest/globals';
import { useEffect } from 'react';
import { StyleSheet, Text } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import { withSpring, withTiming } from 'react-native-reanimated';
import { ContentSwap, DrawIn, ProgressFill, SlidingSelection } from './motion-parts';
import { motionTiming } from './motion';
import { PreviousReading } from './loaded-fade';
import { OwnlevelThemeProvider } from './theme';

let mockReduced = false;
jest.mock('./motion', () => ({ ...jest.requireActual<object>('./motion'), useReduceMotion: () => mockReduced }));
const timing = withTiming as unknown as jest.Mock, spring = withSpring as unknown as jest.Mock;
const mounts = jest.fn();
const Probe = ({ name }: { name: string }) => { useEffect(() => { mounts(name); }, [name]); return <Text>{name}</Text>; };
const style = (node: { props: { style?: unknown } }) => StyleSheet.flatten(node.props.style as never) as Record<string, unknown>;
beforeEach(() => { mockReduced = false; jest.clearAllMocks(); });

it('a fill shows its real size on the first render and never leaves the track', () => {
  const view = render(<ProgressFill fraction={0.4} testID="fill" />);
  expect(style(view.getByTestId('fill')).width).toBe('40%');
  view.rerender(<ProgressFill fraction={1.8} testID="fill" />);
  expect(style(view.getByTestId('fill')).width).toBe('100%');
  view.rerender(<ProgressFill fraction={-1} testID="fill" />);
  expect(style(view.getByTestId('fill')).width).toBe('0%');
  view.rerender(<ProgressFill axis="y" fraction={0.25} testID="fill" />);
  expect(style(view.getByTestId('fill'))).toMatchObject({ height: '25%', bottom: 0 });
  expect(timing).toHaveBeenLastCalledWith('25%', { duration: motionTiming.count.duration, easing: motionTiming.count.easing });
});
it('with Reduce Motion a fill goes straight to the new value', () => {
  mockReduced = true;
  const view = render(<ProgressFill fraction={0.4} testID="fill" />);
  view.rerender(<ProgressFill fraction={0.9} testID="fill" />);
  expect(style(view.getByTestId('fill')).width).toBe('90%');
  expect(timing).not.toHaveBeenCalled();
});
it.each(['base', 'left'] as const)('a chart drawn from %s is drawn once per id, not on every render', from => {
  const chart = (id: string) => <DrawIn from={from} id={id} testID="draw"><Probe name="marks" /></DrawIn>;
  const view = render(chart('dic'));
  if (from === 'left') {
    expect(timing).not.toHaveBeenCalled(); // waits for its real width
    fireEvent(view.getByTestId('draw'), 'layout', { nativeEvent: { layout: { width: 300, height: 100, x: 0, y: 0 } } });
  }
  expect(timing).toHaveBeenCalledTimes(1);
  view.rerender(chart('dic')); view.rerender(chart('dic'));
  expect(timing).toHaveBeenCalledTimes(1);
  expect(mounts).toHaveBeenCalledTimes(1);
  view.rerender(chart('nov'));
  expect(mounts).toHaveBeenCalledTimes(2);
});
it.each<[string, boolean, boolean]>([['Reduce Motion', true, true], ['a still chart', false, false]])('%s shows the whole drawing without a clock', (_name, reduced, enabled) => {
  mockReduced = reduced;
  const view = render(<DrawIn enabled={enabled} from="base" id="dic" testID="draw"><Probe name="marks" /></DrawIn>);
  expect(style(view.getByTestId('draw')).transform).toEqual([{ scaleY: 1 }]);
  expect(timing).not.toHaveBeenCalled();
});
it('a previous reading kept on screen is not drawn again; the one that replaces it is', () => {
  const reading = (active: boolean, id: string) => <OwnlevelThemeProvider><PreviousReading active={active}><DrawIn from="base" id={id} testID="draw"><Probe name={id} /></DrawIn></PreviousReading></OwnlevelThemeProvider>;
  const view = render(reading(true, 'nov'));
  expect(style(view.getByTestId('draw')).transform).toEqual([{ scaleY: 1 }]);
  expect(timing).not.toHaveBeenCalled();
  view.rerender(reading(false, 'dic'));
  expect(timing).toHaveBeenCalledTimes(1);
});
it('swapped content comes in only when its id changes', () => {
  const day = (id: string) => <ContentSwap direction={1} id={id} testID="swap"><Probe name={id} /></ContentSwap>;
  const view = render(day('lunes'));
  expect(view.getByTestId('swap').props.entering).toBeUndefined();
  view.rerender(day('lunes'));
  expect(mounts).toHaveBeenCalledTimes(1);
  view.rerender(day('martes'));
  expect(view.queryByText('lunes')).toBeNull();
  expect(view.getByText('martes')).toBeTruthy();
});
it('the selection slides with the spring, and is absent when nothing is selected', () => {
  const view = render(<SlidingSelection count={7} index={0} testID="pill" />);
  view.rerender(<SlidingSelection count={7} index={6} testID="pill" />);
  expect(style(view.getByTestId('pill', { includeHiddenElements: true })).left).toBe(`${600 / 7}%`);
  expect(spring).toHaveBeenLastCalledWith(`${600 / 7}%`, expect.objectContaining({ damping: 28 }));
  view.rerender(<SlidingSelection count={7} index={-1} testID="pill" />);
  expect(view.queryByTestId('pill', { includeHiddenElements: true })).toBeNull();
});
