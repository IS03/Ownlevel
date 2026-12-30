import { usePathname } from 'expo-router';
import { useCallback, type PropsWithChildren } from 'react';

import { useMobileAuth } from '@/auth';
import { SaveTicketCover, type SaveTicket } from '@/design-system';

import { useHomePreferences } from './home-preferences-storage';
import { coverTicket } from './home-view';

/** Around the tabs' notices. On Inicio, private mode covers their figures too, also those of a notice raised in Nutrición. */
export function HomeNoticeCover({ children }: PropsWithChildren) {
  const onHome = usePathname() === '/home';
  const { snapshot } = useHomePreferences(useMobileAuth().session?.user.id);
  const { privateCalories, privateMode } = snapshot.preferences;
  const calories = privateCalories || snapshot.status === 'unreadable';
  const covered = onHome && (privateMode || snapshot.status === 'unreadable');
  const cover = useCallback((ticket: SaveTicket) => coverTicket(ticket, covered ? { body: true, calories } : null), [calories, covered]);
  return <SaveTicketCover.Provider value={cover}>{children}</SaveTicketCover.Provider>;
}
