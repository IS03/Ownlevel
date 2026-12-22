import { cloneElement, Fragment } from 'react';
import { View } from 'react-native';
import { Button, ContextMenu, Divider, Group, RNHostView } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import { contentShape, onTapGesture, shapes } from '@expo/ui/swift-ui/modifiers';
import { radius, useOwnlevelTheme } from '@/design-system';
import { routineMenuActions, type RoutineContextMenuProps, type TrainingContextMenuProps } from './routine-context-menu.types';
/**
 * Held, iOS lifts the row as its preview: the preview shape is rounded to 12 here (not on the RN row, so separators and the
 * resting row stay as they were), and rows that sit on a solid surface carry that fill, so they rise as the row instead of a
 * dark rectangle over a generic plate (pulido-03). The dark scrim behind the menu is the system's.
 */
export function TrainingContextMenu({ children, disabled, width, onOpen, actions, surface = 'none' }: TrainingContextMenuProps) {
  const { colors } = useOwnlevelTheme();
  if (disabled || width <= 0) return children;
  // The scroll owns container insets; applying them inside each host shifts a partially visible row.
  return <BrandHost ignoreSafeArea="container" matchContents={{ vertical: true }} style={{ width }}><ContextMenu>
    <ContextMenu.Trigger><Group modifiers={[contentShape(shapes.roundedRectangle({ cornerRadius: radius.inner }), ['interaction', 'contextMenuPreview']), onTapGesture(onOpen)]}><RNHostView matchContents><View style={{ width, backgroundColor: surface === 'none' ? undefined : colors[surface] }} testID="context-menu-row-surface">{cloneElement(children, { pointerEvents: 'none' })}</View></RNHostView></Group></ContextMenu.Trigger>
    <ContextMenu.Items>{actions.map(action => <Fragment key={action.label}>{action.separated ? <Divider /> : null}<Button label={action.label} systemImage={action.symbol} role={action.destructive ? 'destructive' : undefined} onPress={action.onPress} /></Fragment>)}</ContextMenu.Items>
  </ContextMenu></BrandHost>;
}
export function RoutineContextMenu(props: RoutineContextMenuProps) { return <TrainingContextMenu {...props} surface="surface" name={props.routine.name} onOpen={props.onEdit} actions={routineMenuActions(props)} />; }
