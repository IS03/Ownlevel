import { AccessibilityInfo, StyleSheet, View } from 'react-native';

import { AppIcon, AppText, brandTokens, useOwnlevelTheme } from '@/design-system';
import { NativeDragHandle, NativeReorderItem, NativeReorderList } from '@/training/session-native-interactions';

const { layout, space } = brandTokens;

/** The items in another order, by dragging the handle; VoiceOver moves them one place with the handle's own actions. `onDragging` lets the screen hold its scroll. */
export function SettingOrderList({ items, onChange, onDragging, testID }: {
  items: readonly { id: string; title: string }[]; onChange: (ids: string[]) => void; onDragging: (dragging: boolean) => void; testID: string;
}) {
  const { colors } = useOwnlevelTheme();
  const ids = items.map(item => item.id);
  const move = (index: number, offset: -1 | 1) => {
    const target = index + offset, item = items[index]!;
    if (target < 0 || target >= ids.length) return;
    const next = ids.filter(id => id !== item.id);
    next.splice(target, 0, item.id);
    onChange(next);
    AccessibilityInfo.announceForAccessibility(`${item.title}, ${target + 1} de ${ids.length}`);
  };
  return (
    <View testID={testID}>
      <NativeReorderList ids={ids} onCancel={() => onDragging(false)} onDrop={async next => { onChange(next); onDragging(false); return true; }} onLift={() => { onDragging(true); return true; }}>
        {items.map(({ id, title }, index) => (
          <NativeReorderItem gap={0} id={id} key={id}>
            <View style={[styles.row, { backgroundColor: colors.background, borderColor: colors.border }]} testID={`order-${id}`}>
              <AppText style={styles.title} variant="headline">{title}</AppText>
              <NativeDragHandle accessibilityActions={[{ name: 'increment', label: 'Mover abajo' }, { name: 'decrement', label: 'Mover arriba' }]} accessibilityHint="Mantené y arrastrá, o usá las acciones para moverlo."
                accessibilityLabel={`Ordenar ${title}`} accessibilityRole="adjustable" accessibilityValue={{ min: 1, max: ids.length, now: index + 1 }} disabled={false} holdDelay={120}
                onAccessibilityAction={event => move(index, event.nativeEvent.actionName === 'increment' ? 1 : -1)} style={styles.handle} testID={`order-drag-${id}`}>
                <AppIcon color={colors.textMuted} name="dragHandle" size={20} />
              </NativeDragHandle>
            </View>
          </NativeReorderItem>
        ))}
      </NativeReorderList>
    </View>
  );
}

const styles = StyleSheet.create({
  // The same height and line as the row with its switch: turning «Ordenar» on moves nothing.
  row: { alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', gap: space.md, minHeight: layout.rowHeight, paddingVertical: space.xs },
  title: { flex: 1, minWidth: 0 },
  handle: { alignItems: 'center', height: layout.minTouch, justifyContent: 'center', width: layout.minTouch },
});
