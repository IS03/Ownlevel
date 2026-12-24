import { expect, it, jest } from '@jest/globals';

import { removeRetiredLocalData } from './retired-local-data';

const KEPT = ['ownlevel.training.plates.v1.a', 'ownlevel.home.preferences.v1.a', 'ownlevel.active.v1.a.session.timer', 'ownlevel.theme.v1', 'foreign.ownlevel.training.rotation.v1.a'];
const RETIRED = ['ownlevel.training.rotation.v1.a', 'ownlevel.training.rotation.v1.b', 'ownlevel.training.load-pattern-silence.v1.a'];
function storage() {
  const values = new Set([...KEPT, ...RETIRED]);
  return { values, getAllKeys: jest.fn(async () => [...values]), removeItem: jest.fn(async (key: string) => { values.delete(key); }) };
}

it('removes the rotation and the silenced patterns of every account, and nothing else', async () => {
  const port = storage();
  await removeRetiredLocalData(port);
  expect([...port.values]).toEqual(KEPT);
  port.removeItem.mockClear();
  await removeRetiredLocalData(port);
  expect(port.removeItem).not.toHaveBeenCalled();
});
it('a failure is quiet, does not stop the rest and is retried at the next launch', async () => {
  const port = storage();
  port.removeItem.mockRejectedValueOnce(new Error('disk'));
  await expect(removeRetiredLocalData(port)).resolves.toBeUndefined();
  expect([...port.values]).toEqual([...KEPT, RETIRED[0]]);
  port.getAllKeys.mockRejectedValueOnce(new Error('disk'));
  await expect(removeRetiredLocalData(port)).resolves.toBeUndefined();
  await removeRetiredLocalData(port);
  expect([...port.values]).toEqual(KEPT);
});
