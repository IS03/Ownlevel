import { useRef, useState } from 'react';
import { View } from 'react-native';
import { Picker, Text } from '@expo/ui/swift-ui';
import { BrandHost } from '@/design-system/brand-host';
import { useNativeFont } from '@/design-system/native-font';
import { foregroundStyle, frame, monospacedDigit, pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { AppText, Button, spacing, useOwnlevelTheme } from '@/design-system';
import { RoutineFormSheet } from './routine-form-sheet';
import { RoutineSheetButton } from './routine-sheet-button';
import { formatRest } from './exercise-library-model';
export function SessionRestDuration({ onClose, onStart }: { onClose: () => void; onStart: (seconds: number) => void }) {
  const font = useNativeFont();
  const [seconds, setSeconds] = useState(60), { colors } = useOwnlevelTheme();
  const [open, setOpen] = useState(true);
  const closing = useRef(false), dismissed = useRef(false);
  // Keep the wheel and its host alive through SwiftUI's real dismiss, including interactive dismissal.
  const close = () => { closing.current = true; setOpen(false); };
  const start = () => {
    if (closing.current) return;
    close(); onStart(seconds);
  };
  const didDismiss = () => { if (!dismissed.current) { dismissed.current = true; onClose(); } };
  return <RoutineFormSheet open={open} pending={false} onClose={close} onDismissed={didDismiss}><View style={{ padding: spacing.lg, gap: spacing.md }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}><AppText variant="headline" style={{ flex: 1 }}>Iniciar descanso</AppText><RoutineSheetButton label="Cerrar duración de descanso" icon="close" onPress={close} disabled={!open} /></View>
    <BrandHost matchContents={{ vertical: true }} style={{ width: '100%' }}>
      <Picker label="Duración del descanso" selection={seconds} onSelectionChange={(value: number) => setSeconds(value)} modifiers={[pickerStyle('wheel'), frame({ maxWidth: Infinity })]}>
        {Array.from({ length: 240 }, (_, index) => (index + 1) * 15).map(value => <Text key={value} modifiers={[tag(value), font({ textStyle: 'title2' }), foregroundStyle(colors.text), monospacedDigit()]}>{formatRest(value)}</Text>)}
      </Picker>
    </BrandHost>
    <AppText muted variant="footnote">Se usa solo para este descanso.</AppText><Button label="Iniciar descanso" disabled={!open} onPress={start} />
  </View></RoutineFormSheet>;
}
