import { useState } from 'react';

/** Which way the last change of an ordered key (an ISO date) went: 1 forward, -1 back, 0 before any change. */
export function useDirection(key: string): -1 | 0 | 1 {
  const [seen, setSeen] = useState<{ key: string; direction: -1 | 0 | 1 }>({ key, direction: 0 });
  if (seen.key === key) return seen.direction;
  const direction = key > seen.key ? 1 : -1;
  setSeen({ key, direction });
  return direction;
}
