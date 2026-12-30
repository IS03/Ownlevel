import { act, render } from '@testing-library/react-native';
import { beforeEach, expect, it, jest } from '@jest/globals';
import { AccessibilityInfo } from 'react-native';
import { FeedbackIcon } from './feedback-icon';
import { useTurnedOn } from './motion';

const mockSymbol = jest.fn();
jest.mock('expo-symbols', () => ({ SymbolView: (props: object) => { mockSymbol(props); return null; } }));
const spec = () => (mockSymbol.mock.calls.at(-1)![0] as { animationSpec?: { effect: { type: string } } }).animationSpec;
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 40)); });
function Mark({ on }: { on: boolean | undefined }) { return <FeedbackIcon play={useTurnedOn(on)} name="checkmark" color="#000" />; }
beforeEach(() => { jest.restoreAllMocks(); mockSymbol.mockClear(); jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false); });

it('#814 · D8: bounces only for a change seen on screen', async () => {
  const view = render(<Mark on={false} />); await settle();
  expect(spec()).toBeUndefined();
  view.rerender(<Mark on />); await settle();
  expect(spec()).toEqual({ effect: { type: 'bounce' } });
  view.rerender(<Mark on={false} />); await settle();
  expect(spec()).toBeUndefined();
});
const STILL: [string, (boolean | undefined)[]][] = [['already on when it appears', [true]], ['known late', [undefined, true]]];
it.each(STILL)('%s it stays still', async (_name, states) => {
  const view = render(<Mark on={states[0]} />); await settle();
  for (const on of states.slice(1)) { view.rerender(<Mark on={on} />); await settle(); }
  expect(spec()).toBeUndefined();
});
it('stays still with Reduce Motion', async () => {
  jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
  const view = render(<Mark on={false} />); await settle();
  view.rerender(<Mark on />); await settle();
  expect(spec()).toBeUndefined();
});
