import { useState } from 'react';
import { Modal, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ListGroup, ListRow, PressFeedback, SheetHandle, SheetSurface, spacing } from '@/design-system';
import { useBlocksExternalEntry } from '@/integrations/open-surfaces';
import type { MealAddMenuProps } from './meal-add-menu.types';

export function MealAddMenu({ face, onSearch, onManual, onQuick, onFood, onPlate, testID }: MealAddMenuProps) {
  const [open, setOpen] = useState(false);
  useBlocksExternalEntry(open);
  const run = (action?: () => void) => () => { setOpen(false); action?.(); };
  const unavailable = !onSearch && !onManual && !onQuick && !onFood && !onPlate;
  return <>
    <PressFeedback variant="control" accessibilityLabel="Agregar comida" accessibilityRole="button" disabled={unavailable}
      onPress={() => setOpen(true)} testID={testID}>{face}</PressFeedback>
    <Modal animationType="slide" onRequestClose={() => setOpen(false)} transparent visible={open}>
      <Pressable accessibilityLabel="Cerrar" onPress={() => setOpen(false)} style={styles.backdrop} />
      <SheetSurface><SafeAreaView edges={['bottom']} style={styles.sheet}><SheetHandle />
        <ListGroup>
          <ListRow onPress={run(onSearch)} title="Buscar" />
          <ListRow onPress={run(onManual)} title="A mano" />
          <ListRow onPress={run(onQuick)} title="Rápido" />
          <ListRow onPress={run(onFood)} title="Alimento por cantidad" />
          <ListRow onPress={run(onPlate)} title="Plato" />
        </ListGroup>
      </SafeAreaView></SheetSurface>
    </Modal>
  </>;
}
const styles = StyleSheet.create({ backdrop: { backgroundColor: 'rgba(0,0,0,0.3)', flex: 1 }, sheet: { gap: spacing.lg, padding: spacing.lg } });
