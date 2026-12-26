import { createContext, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from 'react';
import { SaveButton } from '@/design-system';

export const FixedFooterContext = createContext<((content: ReactNode) => void) | null>(null);
/** Places a form's save control above the floating tab bar while its fields stay scrollable. */
export function FixedSave(props: ComponentProps<typeof SaveButton>) {
  const register = useContext(FixedFooterContext);
  const press = useRef(props.onPress);
  useEffect(() => { press.current = props.onPress; });
  const { label, state, disabled, error, testID } = props;
  useEffect(() => {
    register?.(<SaveButton label={label} state={state} disabled={disabled} error={error} testID={testID} onPress={() => press.current()} />);
  }, [register, label, state, disabled, error, testID]);
  useEffect(() => () => register?.(null), [register]);
  return null;
}
