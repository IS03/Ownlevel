import { render } from '@testing-library/react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { StyleSheet, Text } from 'react-native';
import { LoadedFade, PreviousReading } from './loaded-fade';
import { OwnlevelThemeProvider } from './theme';

let mockReduced = false;
jest.mock('./motion', () => ({ ...jest.requireActual<object>('./motion'), useReduceMotion: () => mockReduced }));
beforeEach(() => { mockReduced = false; });

const fade = (loading: boolean) => <LoadedFade loading={loading} placeholder={<Text>silueta</Text>} testID="content"><Text>dato</Text></LoadedFade>;
const entering = (view: ReturnType<typeof render>) => view.UNSAFE_getAllByProps({ testID: 'content' }).find(node => node.props.entering)?.props.entering;

it('fades the content in only when it replaced a silhouette', () => {
  const view = render(fade(true));
  expect(view.getByText('silueta')).toBeTruthy(); expect(view.queryByText('dato')).toBeNull();
  view.rerender(fade(false));
  expect(view.getByText('dato')).toBeTruthy(); expect(view.queryByText('silueta')).toBeNull();
  expect(entering(view)).toBeTruthy();
  expect(entering(render(fade(false)))).toBeUndefined();
});
it('changes directly with Reduce Motion', () => {
  mockReduced = true;
  const view = render(fade(true)); view.rerender(fade(false));
  expect(entering(view)).toBeUndefined();
});
it('dims the previous reading, out of reach and announced as loading; the current one is untouched', () => {
  const reading = (active: boolean, veil = false) => <OwnlevelThemeProvider><PreviousReading active={active} veil={veil} testID="reading"><Text>dato</Text></PreviousReading></OwnlevelThemeProvider>;
  const view = render(reading(true));
  expect(view.getByTestId('reading').props).toMatchObject({ accessible: true, accessibilityState: { busy: true }, pointerEvents: 'none' });
  expect(StyleSheet.flatten(view.getByTestId('reading').props.style).opacity).toBe(0.5);
  view.rerender(reading(true, true));
  expect(StyleSheet.flatten(view.getByTestId('reading').props.style).opacity).toBeUndefined();
  expect(view.getByTestId('previous-veil')).toBeTruthy();
  view.rerender(reading(false, true));
  expect(view.getByTestId('reading').props).toMatchObject({ accessible: false, pointerEvents: 'auto' });
  expect(view.queryByTestId('previous-veil')).toBeNull();
});
