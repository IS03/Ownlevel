import type { ReactElement } from 'react';
import type { ScrollViewProps } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { ScrollHeader } from '@/design-system';

/** ScrollHeader wired to the router: back through the retained stack, or to `fallback` on a cold entry. The route layout hides its native bar. */
export function ScrollHeaderScreen({ title, children, compact = false, fallback = '/(tabs)/progress' }: {
  title: string; children: ReactElement<ScrollViewProps>; compact?: boolean; fallback?: Href;
}) {
  const router = useRouter();
  return <ScrollHeader title={title} compact={compact} onBack={() => {
    if (router.canGoBack?.()) router.back(); else router.replace(fallback);
  }}>{children}</ScrollHeader>;
}
