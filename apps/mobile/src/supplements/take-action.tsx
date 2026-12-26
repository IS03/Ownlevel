import { Button } from '@/design-system';
export function TakeAction({ index, disabled, onRemove }: { index: number; disabled: boolean; onRemove: () => void }) {
  return <Button label="Quitar toma" accessibilityLabel={`Quitar toma ${index}`} disabled={disabled} variant="quiet" onPress={onRemove} />;
}
