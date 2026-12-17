import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import { clearAccountLocalData } from '@/platform/account-local-data';

import { integrationActionCopy, integrationActionUrl, integrationActionsByDomain } from './action-copy';
import { INTEGRATION_CATALOG, type IntegrationActionId } from './catalog';
import { classifyExternalUrl } from './link';
import {
  addQuickAction, DEFAULT_QUICK_ACTIONS, ELIGIBLE_QUICK_ACTIONS, moveQuickAction, normalizeQuickActions, QUICK_ACTION_LIMIT,
  quickActionItems, removeQuickAction, type QuickActionId, type TrainingSessionState,
} from './quick-actions';
import { QuickActionsStore, quickActionsKey, quickActionsStore, resetQuickActionsForTests } from './quick-actions-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const scheme = 'ownlevel-dev';
const ids = Object.keys(INTEGRATION_CATALOG) as IntegrationActionId[];

function memoryPort() {
  const data = new Map<string, string>();
  return {
    data,
    getItem: jest.fn(async (key: string) => data.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => { data.set(key, value); }),
    removeItem: async (key: string) => { data.delete(key); },
    getAllKeys: async () => [...data.keys()],
  };
}
async function loaded(port: ReturnType<typeof memoryPort>, owner = 'owner') {
  const store = new QuickActionsStore(port, owner);
  await store.load();
  return store;
}

describe('catalog copy and links', () => {
  it('has copy for every catalog action and groups each one exactly once', () => {
    expect(integrationActionsByDomain().flatMap(group => group.actions).sort()).toEqual([...ids].sort());
    for (const id of ids) expect(integrationActionCopy(id).title).not.toBe('');
  });

  it('takes the «no guarda» line from the catalog navigation', () => {
    for (const id of ids) {
      expect(integrationActionCopy(id).saving).toBe(
        INTEGRATION_CATALOG[id].navigation === 'form' ? 'No guarda nada solo: confirmás vos.' : 'Solo abre, no guarda nada.',
      );
    }
  });

  it.each(['ownlevel-dev', 'ownlevel-daily'])('builds links that the F2.1 parser accepts as that action, without parameters (%s)', variant => {
    for (const id of ids) {
      expect(classifyExternalUrl(integrationActionUrl(id, variant), { scheme: variant, today: '2026-12-17', devClient: false }))
        .toEqual({ kind: 'action', action: id, params: {} });
    }
  });
});

describe('selection', () => {
  it('offers every catalog action except the contextual resume', () => {
    expect([...ELIGIBLE_QUICK_ACTIONS].sort()).toEqual(ids.filter(id => id !== 'train.resume').sort());
  });

  it('defaults to the four daily actions', () => {
    expect(DEFAULT_QUICK_ACTIONS).toEqual(['train.start', 'food.log', 'supplement.log', 'water.log']);
  });

  it('does not go past four', () => {
    const full: QuickActionId[] = ['train.start', 'food.log', 'supplement.log', 'water.log'];
    expect(QUICK_ACTION_LIMIT).toBe(4);
    expect(addQuickAction(full, 'weight.log')).toEqual(full);
    expect(addQuickAction(removeQuickAction(full, 'food.log'), 'weight.log')).toEqual(['train.start', 'supplement.log', 'water.log', 'weight.log']);
  });

  it('does not repeat an action', () => {
    expect(addQuickAction(['food.log'], 'food.log')).toEqual(['food.log']);
  });

  it('moves one place up or down and stays put at the ends', () => {
    const list: QuickActionId[] = ['food.log', 'water.log', 'weight.log'];
    expect(moveQuickAction(list, 'water.log', -1)).toEqual(['water.log', 'food.log', 'weight.log']);
    expect(moveQuickAction(list, 'water.log', 1)).toEqual(['food.log', 'weight.log', 'water.log']);
    expect(moveQuickAction(list, 'food.log', -1)).toEqual(list);
    expect(moveQuickAction(list, 'weight.log', 1)).toEqual(list);
    expect(moveQuickAction(list, 'sleep.log', 1)).toEqual(list);
  });

  it('drops ids that no longer exist, repeats, the contextual id and anything past the limit', () => {
    expect(normalizeQuickActions(['gone.log', 'water.log', 7, null, 'train.resume', 'water.log', 'constructor', 'food.log', 'weight.log', 'steps.log', 'sleep.log']))
      .toEqual(['water.log', 'food.log', 'weight.log', 'steps.log']);
  });
});

describe('quickActionItems', () => {
  const favorites: QuickActionId[] = ['food.log', 'train.start', 'water.log', 'weight.log'];
  const shown = (session: TrainingSessionState) => quickActionItems(favorites, session, scheme).map(item => [item.id, item.title]);

  it('with no session confirmed, keeps the order and says Iniciar', () => {
    expect(shown('none')).toEqual([
      ['food.log', 'Registrar comida'], ['train.start', 'Iniciar entrenamiento'], ['water.log', 'Registrar agua'], ['weight.log', 'Registrar peso'],
    ]);
  });

  it('with a session confirmed, Continuar replaces Iniciar and goes first, without a fifth action', () => {
    expect(shown('active')).toEqual([
      ['train.resume', 'Continuar entrenamiento'], ['food.log', 'Registrar comida'], ['water.log', 'Registrar agua'], ['weight.log', 'Registrar peso'],
    ]);
  });

  it.each(['unknown', 'unreadable'] as const)('with the session %s, does not assume there is none', session => {
    expect(shown(session)).toEqual([
      ['food.log', 'Registrar comida'], ['train.start', 'Entrenar'], ['water.log', 'Registrar agua'], ['weight.log', 'Registrar peso'],
    ]);
  });

  it.each(['active', 'none', 'unknown', 'unreadable'] as const)('adds no training action that was not picked (%s)', session => {
    expect(quickActionItems(['food.log'], session, scheme).map(item => item.id)).toEqual(['food.log']);
  });

  it('is empty without an account, and with nothing picked', () => {
    expect(quickActionItems(null, 'active', scheme)).toEqual([]);
    expect(quickActionItems([], 'none', scheme)).toEqual([]);
  });

  it('never returns more than four, nor an id outside the catalog', () => {
    const stored = [...ELIGIBLE_QUICK_ACTIONS, 'gone.log'] as QuickActionId[];
    const items = quickActionItems(stored, 'none', scheme);
    expect(items).toHaveLength(4);
    expect(items.every(item => ids.includes(item.id))).toBe(true);
  });

  it('links to i/<id> with the given scheme and no parameters', () => {
    expect(quickActionItems(['water.log'], 'none', 'ownlevel-daily')).toEqual([
      { id: 'water.log', title: 'Registrar agua', url: 'ownlevel-daily://i/water.log' },
    ]);
    expect(quickActionItems(['train.start'], 'active', scheme)[0].url).toBe('ownlevel-dev://i/train.resume');
  });
});

describe('per-account storage', () => {
  beforeEach(() => resetQuickActionsForTests());

  it('an account with nothing stored gets the defaults, and reading writes nothing', async () => {
    const port = memoryPort();
    expect((await loaded(port)).getSnapshot()).toEqual({ status: 'ready', favorites: DEFAULT_QUICK_ACTIONS, persistenceFailed: false });
    expect(port.setItem).not.toHaveBeenCalled();
  });

  it('the selection and its order survive a restart', async () => {
    const port = memoryPort();
    const store = await loaded(port);
    await store.update(current => moveQuickAction(current, 'water.log', -1));
    expect((await loaded(port)).getSnapshot().favorites).toEqual(['train.start', 'food.log', 'water.log', 'supplement.log']);
  });

  it('consecutive changes are stored in order', async () => {
    const port = memoryPort();
    const store = await loaded(port);
    void store.update(current => removeQuickAction(current, 'food.log'));
    void store.update(current => addQuickAction(current, 'sleep.log'));
    await store.update(current => moveQuickAction(current, 'sleep.log', -1));
    expect(JSON.parse(port.data.get(quickActionsKey('owner'))!)).toEqual(['train.start', 'supplement.log', 'sleep.log', 'water.log']);
  });

  it('an empty selection is kept: it is not turned back into the defaults', async () => {
    const port = memoryPort();
    await (await loaded(port)).update(() => []);
    expect((await loaded(port)).getSnapshot().favorites).toEqual([]);
  });

  it('another account does not see them', async () => {
    const port = memoryPort();
    await (await loaded(port, 'a')).update(() => ['weight.log']);
    expect((await loaded(port, 'b')).getSnapshot().favorites).toEqual(DEFAULT_QUICK_ACTIONS);
    expect((await loaded(port, 'a')).getSnapshot().favorites).toEqual(['weight.log']);
  });

  it('keeps one store per account, so switching accounts switches stores', () => {
    const port = memoryPort();
    expect(quickActionsStore('a', port)).toBe(quickActionsStore('a', port));
    expect(quickActionsStore('a', port)).not.toBe(quickActionsStore('b', port));
  });

  it('a normal logout leaves them for that account; deleting the account removes them and only them', async () => {
    const port = memoryPort();
    await (await loaded(port, 'a')).update(() => ['weight.log']);
    await (await loaded(port, 'b')).update(() => ['sleep.log']);
    await clearAccountLocalData(port, 'a');
    expect(port.data.has(quickActionsKey('a'))).toBe(false);
    expect(port.data.has(quickActionsKey('b'))).toBe(true);
  });

  it('stored ids that no longer exist are dropped', async () => {
    const port = memoryPort();
    port.data.set(quickActionsKey('owner'), JSON.stringify(['gone.log', 'weight.log']));
    expect((await loaded(port)).getSnapshot().favorites).toEqual(['weight.log']);
  });

  it.each(['not json', '{"a":1}', 'null'])('a stored value that is not a selection (%s) reads as the defaults', async raw => {
    const port = memoryPort();
    port.data.set(quickActionsKey('owner'), raw);
    expect((await loaded(port)).getSnapshot().favorites).toEqual(DEFAULT_QUICK_ACTIONS);
  });

  it('a failed read is not an empty or default selection, is not written over, and a retry recovers it', async () => {
    const port = memoryPort();
    port.data.set(quickActionsKey('owner'), JSON.stringify(['weight.log']));
    port.getItem.mockRejectedValueOnce(new Error('disk'));
    const store = await loaded(port);
    expect(store.getSnapshot()).toEqual({ status: 'unreadable', favorites: null, persistenceFailed: false });
    await store.update(() => ['food.log']);
    expect(port.setItem).not.toHaveBeenCalled();
    await store.load();
    expect(store.getSnapshot().favorites).toEqual(['weight.log']);
  });

  it('nothing changes before the selection was read', async () => {
    const port = memoryPort();
    const store = new QuickActionsStore(port, 'owner');
    await store.update(() => ['food.log']);
    expect(store.getSnapshot().status).toBe('loading');
    expect(port.setItem).not.toHaveBeenCalled();
  });

  it('a failed write keeps the choice on screen and says so', async () => {
    const port = memoryPort();
    const store = await loaded(port);
    port.setItem.mockRejectedValueOnce(new Error('disk'));
    await store.update(() => ['food.log']);
    expect(store.getSnapshot()).toEqual({ status: 'ready', favorites: ['food.log'], persistenceFailed: true });
  });
});
