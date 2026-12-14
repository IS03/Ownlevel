import { describe, expect, it, jest } from '@jest/globals';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';
import type { LiveActivityProps } from './live-activity-model';
import { workoutActivities } from './live-activity';

jest.mock('expo-widgets', () => ({ createLiveActivity: jest.fn() }));

type WidgetNode = {
  type: string;
  props: {
    children?: WidgetNode | WidgetNode[];
    countsDown?: boolean;
    label?: string;
    modifiers?: { $type: string }[];
    target?: string;
    text?: string;
    timerInterval?: { lower: number; upper: number };
    uiImage?: string;
    value?: number;
  };
};
const armed = 'set:exercise:local';
const workout: LiveActivityProps = {
  logoUri: 'file://isotipo.png',
  sessionName: 'Rutina con un nombre largo',
  startedAt: 1,
  rest: null,
  sets: { done: 0, total: 24 },
  next: { exerciseName: 'Sentadilla con pausa y nombre largo', set: 'Serie 1/3', load: '80 kg × 8' },
  controls: { rest: false, complete: armed, stop: false },
  stopwatch: null,
  colors: { accent: 'accent', text: 'text', muted: 'muted', background: 'background' },
};

// Evaluate the Babel-produced widget layout using the same bundled globals as the extension.
const runtime = createContext();
runInContext(readFileSync(require.resolve('expo-widgets/bundle/build/ExpoWidgets.bundle'), 'utf8'), runtime);
workoutActivities();
const layout = jest.mocked(createLiveActivity).mock.lastCall![1] as unknown as string;
runInContext(`globalThis.__expoWidgetLayout = (${layout})`, runtime);
const renderWidget = runInContext('__expoWidgetRender', runtime) as (
    props: LiveActivityProps, environment: LiveActivityEnvironment,
) => Record<string, WidgetNode | null>;

function renderLayout(props: LiveActivityProps, environment: Partial<LiveActivityEnvironment> = {}) {
  return renderWidget(props, { colorScheme: 'dark', ...environment });
}

function nodes(root?: WidgetNode | WidgetNode[] | null): WidgetNode[] {
  if (Array.isArray(root)) return root.flatMap(nodes);
  return root ? [root, ...nodes(root.props.children)] : [];
}

function targets(root: WidgetNode | null) {
  return nodes(root).filter(node => node.type === 'Button').map(node => node.props.target);
}

describe('Workout Live Activity surfaces', () => {
  it('puts one counter and the next series within the padded expanded bottom', () => {
    const { expandedBottom, expandedLeading, expandedTrailing, minimal, compactLeading } = renderLayout(workout);
    const bottom = nodes(expandedBottom);
    expect(bottom[0]?.props.modifiers).toContainEqual({ $type: 'padding', horizontal: 8, bottom: 4 });
    expect(bottom.filter(node => node.props.text === '0/24 series')).toHaveLength(1);
    expect(bottom.filter(node => node.type === 'ProgressView').map(node => node.props.value)).toEqual([0]);
    expect(bottom.map(node => node.props.text)).toEqual(expect.arrayContaining([
      workout.sessionName, workout.next?.exerciseName, 'Serie 1/3 · 80 kg × 8',
    ]));
    expect(targets(expandedBottom)).toEqual([armed]);
    expect(nodes(expandedLeading).find(node => node.type === 'ImageView')?.props.uiImage).toBe(workout.logoUri);
    expect(nodes(expandedTrailing).find(node => node.props.timerInterval)?.props.timerInterval).toEqual({
      lower: 1, upper: 1 + 8 * 3_600_000,
    });
    expect(nodes(minimal)[0]?.props.uiImage).toBe(workout.logoUri);
    expect(nodes(compactLeading).some(node => node.props.text === '0/24')).toBe(true);
  });

  it('keeps native rest controls and the full-size action on the Lock Screen', () => {
    const rest = { startedAt: 1, endAt: Date.now() + 60_000, exerciseName: 'Sentadilla' };
    const props = { ...workout, rest, controls: { ...workout.controls!, rest: true } };
    const { banner, expandedBottom, compactTrailing } = renderLayout(props);
    expect(targets(banner)).toEqual(['rest:add15', 'rest:skip', armed]);
    expect(targets(expandedBottom)).toEqual(['rest:add15', 'rest:skip', armed]);
    expect(nodes(compactTrailing)[0]?.props).toMatchObject({ countsDown: true, timerInterval: { upper: rest.endAt } });
    const complete = nodes(banner).find(node => node.props.target === armed)?.props;
    expect(complete?.label).toBe('Completar serie');
    expect(complete?.modifiers).toContainEqual({ $type: 'controlSize', size: 'large' });
    expect(nodes(banner).filter(node => node.props.timerInterval).map(node => node.type)).toEqual(['TextView', 'ProgressView']);
    const stale = renderLayout(props, { isStale: true });
    expect(targets(stale.banner)).toEqual([armed]);
    expect(nodes(stale.expandedLeading).some(node => node.props.text === 'Descanso terminado')).toBe(true);
  });

  it('shows a timed set or a true completion using only the state and controls supplied', () => {
    const timed = renderLayout({
      ...workout,
      stopwatch: { startedAt: 20, exerciseName: '', target: 75 },
      controls: { rest: false, complete: null, stop: true },
      sets: null,
    });
    expect(targets(timed.banner)).toEqual(['timer:stop']);
    expect(nodes(timed.expandedBottom).map(node => node.props.text)).toEqual(expect.arrayContaining(['Serie por tiempo', 'Objetivo 1:15']));
    expect(nodes(timed.expandedBottom).some(node => node.type === 'ProgressView')).toBe(false);
    expect(nodes(timed.compactTrailing)[0]?.props.timerInterval?.lower).toBe(20);

    const completed = { ...workout, sets: { done: 24, total: 24 } };
    expect(nodes(renderLayout(completed).banner).some(node => node.props.text === 'Todas las series hechas')).toBe(false);
    const done = renderLayout({ ...completed, controls: null, next: null });
    expect(targets(done.banner)).toEqual([]);
    expect(nodes(done.expandedBottom).some(node => node.props.text === 'Todas las series hechas')).toBe(true);
  });

  it('limits requested native motion to the counter and progress of the larger presentations', () => {
    const completed = { ...workout, sets: { done: 1, total: 24 }, completionAnimation: 0.2 };
    const layout = renderLayout(completed);
    const movement = { $type: 'animation', animation: { type: 'easeOut', duration: 0.2 }, animatedValue: 1 };
    for (const name of ['banner', 'expandedBottom']) {
      const surface = nodes(layout[name]);
      const counter = surface.find(node => node.props.text === '1/24 series');
      expect(counter?.props.modifiers).toContainEqual({ $type: 'contentTransition', transitionType: 'numericText' });
      expect(counter?.props.modifiers).toContainEqual(movement);
      expect(surface.find(node => node.type === 'ProgressView')?.props.modifiers).toContainEqual(movement);
      expect(surface.filter(node => node.props.modifiers?.some(modifier => modifier.$type === 'animation'))).toHaveLength(2);
    }
    const immediate = { ...movement, animation: { type: 'easeOut', duration: 0 } };
    expect(nodes(layout.compactLeading).find(node => node.props.text === '1/24')?.props.modifiers).toContainEqual(immediate);
    for (const [props, environment] of [
      [completed, { isLuminanceReduced: true }],
      [completed, { isActivityUpdateReduced: true }],
      [{ ...completed, completionAnimation: undefined }, {}],
    ] as const) {
      const counter = nodes(renderLayout(props, environment).banner).find(node => node.props.text === '1/24 series');
      expect(counter?.props.modifiers).toContainEqual({ $type: 'contentTransition', transitionType: 'identity' });
      expect(counter?.props.modifiers).toContainEqual(immediate);
    }
  });
});
