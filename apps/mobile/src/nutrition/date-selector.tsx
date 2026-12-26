import { useBlocksExternalEntry } from '@/integrations/open-surfaces';
import { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppText, Button, Heading, spacing, useOwnlevelTheme } from '@/design-system';
import { CivilDateField } from '@/navigation/civil-date-field';
import { inputNutritionDate, parseInputNutritionDate } from './day-format';

export function NutritionDateSelector({ date, onClose, onSelect }: {
  date: string; onClose: () => void; onSelect: (date: string) => void;
}) {
  useBlocksExternalEntry();
  const { colors } = useOwnlevelTheme();
  const [input, setInput] = useState(inputNutritionDate(date));
  const [error, setError] = useState(false);
  const select = () => {
    const selected = parseInputNutritionDate(input);
    if (!selected) { setError(true); return; }
    onSelect(selected);
    onClose();
  };
  return (
    <Modal animationType="slide" onRequestClose={onClose} presentationStyle="pageSheet" visible>
      <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
          <View style={styles.form}>
            <Heading level={2}>Elegir fecha</Heading>
            <CivilDateField label="Fecha" value={input} onChange={value => { setInput(value); setError(false); }} />
            {error ? <AppText accessibilityRole="alert" style={{ color: colors.danger }}>Ingresá una fecha válida.</AppText> : null}
            <Button label="Consultar fecha" onPress={select} />
            <Button label="Cancelar" onPress={onClose} variant="quiet" />
          </View>
      </SafeAreaView>
    </Modal>
  );
}
const styles = StyleSheet.create({
  screen: { flex: 1 }, form: { padding: spacing.xl, gap: spacing.lg },
});
