import { Button, Capsule, HStack, Image, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import { accessibilityHidden, accessibilityLabel, activityBackgroundTint, animation, Animation, buttonStyle, contentTransition, controlSize, fixedSize, font, foregroundStyle, frame, labelsHidden, layoutPriority, lineLimit, monospacedDigit, multilineTextAlignment, padding, resizable, tint } from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, type LiveActivityEnvironment } from 'expo-widgets';
import type { LiveActivityProps } from './live-activity-model';

/**
 * Runs inside the widget extension: the 'widget' directive turns this function into text, so it can only use its
 * props and the SwiftUI components the extension exposes. iOS draws every countdown; no app code runs each second.
 * staleDate is the rest's end, so a rest that ends while the app is suspended reads «Descanso terminado».
 * One dark look on the Lock Screen and the Dynamic Island (see LiveActivityColors).
 */
function workoutLayout(props: LiveActivityProps, environment: LiveActivityEnvironment) {
  'widget';
  const { accent, text, muted, background } = props.colors;
  const track = props.colors.track ?? muted;
  const rest = props.rest, sets = props.sets, next = props.next, watch = props.stopwatch;
  const ended = !!rest && (environment.isStale === true || rest.endAt <= Date.now());
  const counting = !!rest && !ended;
  // A timed set running: it leads the activity, counting up from its start (iOS counts, no app code each second).
  const timing = !!watch && !counting;
  const targetLabel = watch?.target ? (watch.target >= 60 ? `${Math.floor(watch.target / 60)}:${String(watch.target % 60).padStart(2, '0')}` : `${watch.target} s`) : null;
  const interval = rest ? { lower: new Date(rest.startedAt), upper: new Date(rest.endAt) } : null;
  const status = counting ? 'Descanso' : timing ? 'Serie en curso' : ended ? 'Descanso terminado' : 'Entrenando';
  const allDone = !!sets && sets.done >= sets.total;
  const duration = environment.isLuminanceReduced || environment.isActivityUpdateReduced ? 0 : props.completionAnimation ?? 0;
  // What comes next, only when known: the set and its load as the session screen shows them.
  const nextLine = next ? [next.set, next.load].filter(Boolean).join(' · ') : null;

  // A timer text claims the widest value it may show: align it to the trailing edge, and fix its width where space is tight.
  function clock(kind: 'rest' | 'elapsed' | 'set', color: string, style: 'largeTitle' | 'title2' | 'headline' | 'caption', width: number | null) {
    const from = kind === 'set' ? watch?.startedAt ?? null : props.startedAt;
    const range = kind === 'rest' ? interval : from === null ? null : { lower: new Date(from), upper: new Date(from + 8 * 3600 * 1000) };
    // The elapsed time only from a confirmed start: never a made-up 0:00.
    if (!range) return null;
    const modifiers = [font({ textStyle: style, weight: kind === 'elapsed' ? 'semibold' : 'bold' }), monospacedDigit(), foregroundStyle(color), multilineTextAlignment('trailing')];
    if (width !== null) modifiers.push(frame({ width }));
    else modifiers.push(layoutPriority(1));
    return <Text timerInterval={range} countsDown={kind === 'rest'} modifiers={modifiers} />;
  }
  function logo() {
    return props.logoUri
      ? <Image uiImage={props.logoUri} modifiers={[resizable(), frame({ width: 24, height: 20 })]} />
      : <Image systemName="circle.grid.2x2.fill" color={accent} size={20} />;
  }
  function counter() {
    if (!sets) return null;
    return <Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), monospacedDigit(), foregroundStyle(text),
      fixedSize({ horizontal: true, vertical: false }), accessibilityLabel(`${sets.done} de ${sets.total} series completadas`),
      contentTransition(duration > 0 ? 'numericText' : 'identity'), animation(Animation.easeOut({ duration }), sets.done)]}>
      {`${sets.done}/${sets.total} series`}
    </Text>;
  }
  function progress(compact: boolean) {
    if (!sets) return null;
    const movement = animation(Animation.easeOut({ duration }), sets.done);
    return <HStack spacing={8}>
      {counter()}
      {!compact && sets.total >= 3 && sets.total <= 8 ? <HStack spacing={4} modifiers={[accessibilityHidden()]}>
        {Array.from({ length: sets.total }, (_, index) => <Capsule key={index}
          modifiers={[frame({ width: 16, height: 4 }), foregroundStyle(index < sets.done ? accent : track), movement]} />)}
      </HStack> : <ProgressView value={Math.max(0, Math.min(1, sets.done / sets.total))}
        modifiers={[tint(accent), labelsHidden(), accessibilityHidden(), ...(compact ? [frame({ width: 40 })] : []), movement]} />}
    </HStack>;
  }
  // Keep the exercise and set independent of the progress animation, including across a transition into rest.
  function upcoming(compact: boolean) {
    const name = timing && watch ? watch.exerciseName || 'Serie por tiempo'
      : next ? next.exerciseName || 'Siguiente serie' : allDone ? 'Todas las series hechas' : null;
    const detail = timing && targetLabel ? `Objetivo ${targetLabel}` : timing ? null : nextLine;
    if (!name) return null;
    return <VStack alignment="leading" spacing={compact ? 2 : 4}>
      <Text modifiers={[font({ textStyle: compact ? 'subheadline' : 'headline', weight: 'semibold' }),
        foregroundStyle(text), lineLimit(compact ? 1 : 2), contentTransition('identity'),
        accessibilityLabel(!timing && next?.exerciseName ? `Siguiente: ${name}` : name)]}>{name}</Text>
      {detail ? <Text modifiers={[font({ textStyle: 'footnote' }), monospacedDigit(), foregroundStyle(muted),
        lineLimit(1), contentTransition('identity')]}>{detail}</Text> : null}
    </VStack>;
  }
  // #645 · Buttons, only while the session screen can act. Targets match REST_ADD / REST_SKIP / STOPWATCH_STOP and the «set:» target in
  // live-activity-model (this function runs as text and cannot import them). A tap runs in the app: same clock, same draft.
  function actions(compact = false) {
    const controls = props.controls;
    const restButtons = !!controls?.rest && counting;
    const stop = !!controls?.stop && timing;
    if (!controls || (!restButtons && !controls.complete && !stop)) return null;
    const quiet = [buttonStyle('bordered'), tint(accent), controlSize('small')];
    const primary = [buttonStyle('borderedProminent'), tint(accent), foregroundStyle(background), controlSize(compact ? 'small' : 'large')];
    return <HStack spacing={8}>
      {restButtons ? <Button label="+15 s" target="rest:add15"
        modifiers={[...quiet, accessibilityLabel('Sumar quince segundos al descanso')]} /> : null}
      {restButtons ? <Button label="Saltar" target="rest:skip"
        modifiers={[...quiet, accessibilityLabel('Saltar descanso')]} /> : null}
      {restButtons && !stop && !controls.complete ? null : <Spacer />}
      {stop ? <Button label="Parar" systemImage="stop.fill" target="timer:stop" modifiers={primary} /> : null}
      {controls.complete ? <Button label={compact ? 'Completar' : 'Completar serie'} systemImage={compact || restButtons ? undefined : 'checkmark'}
        target={controls.complete} modifiers={[...primary, accessibilityLabel('Completar serie')]} /> : null}
    </HStack>;
  }
  const main = counting ? clock('rest', accent, 'title2', null) : timing ? clock('set', accent, 'title2', null) : clock('elapsed', text, 'title2', null);

  return {
    banner: (
      <VStack alignment="leading" spacing={4} modifiers={[padding({ horizontal: 20, vertical: 8 }), activityBackgroundTint(background)]}>
        <HStack spacing={8}>
          {logo()}
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[font({ textStyle: 'subheadline' }), foregroundStyle(muted), lineLimit(1), contentTransition('identity')]}>{props.sessionName}</Text>
            <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted), lineLimit(1), contentTransition('identity')]}>{status}</Text>
          </VStack>
          <Spacer />
          <VStack alignment="trailing" spacing={2}>
            {main}
            {counting && interval ? <ProgressView timerInterval={interval} countsDown
              modifiers={[tint(muted), labelsHidden(), accessibilityHidden(), frame({ width: 48 })]} /> : null}
          </VStack>
        </HStack>
        {upcoming(false)}
        {progress(false)}
        {actions()}
      </VStack>
    ),
    // Closed: the icon with the sets done, and the rest countdown or the session time.
    compactLeading: (
      <HStack spacing={4}>
        {logo()}
        {sets && !counting && !timing ? <Text modifiers={[font({ textStyle: 'caption', weight: 'semibold' }), monospacedDigit(), foregroundStyle(text),
          contentTransition('identity'), animation(Animation.easeOut({ duration: 0 }), sets.done)]}>{`${sets.done}/${sets.total}`}</Text> : null}
      </HStack>
    ),
    compactTrailing: counting ? clock('rest', accent, 'caption', 44) : timing ? clock('set', accent, 'caption', 44) : clock('elapsed', muted, 'caption', 52),
    minimal: counting ? clock('rest', accent, 'caption', 36) : timing ? clock('set', accent, 'caption', 36) : logo(),
    expandedLeading: (
      <HStack spacing={4} modifiers={[padding({ leading: 8 })]}>
        {logo()}
        <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted), lineLimit(2), contentTransition('identity')]}>{status}</Text>
      </HStack>
    ),
    expandedTrailing: <HStack modifiers={[padding({ trailing: 8 })]}>{main}</HStack>,
    expandedBottom: (
      <VStack alignment="leading" spacing={4} modifiers={[padding({ horizontal: 8, bottom: 4 })]}>
        <HStack spacing={8}>
          <Text modifiers={[font({ textStyle: 'caption' }), foregroundStyle(muted), lineLimit(1), contentTransition('identity')]}>{props.sessionName}</Text>
          <Spacer />
          {progress(true)}
        </HStack>
        {upcoming(true)}
        {actions(true)}
      </VStack>
    ),
  };
}

export function workoutActivities() {
  return createLiveActivity<LiveActivityProps>('OwnlevelWorkout', workoutLayout);
}
