import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false, logLevel: 'error', appType: 'custom', optimizeDeps: { noDiscovery: true },
  server: { middlewareMode: true, watch: null, ws: false }
});
const key = 'kubotseh-profile-v1';
const storage = new Map();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: name => storage.get(name) ?? null,
  setItem: (name, value) => storage.set(name, value)
}});
try {
  const { ProfileStore } = await server.ssrLoadModule('/src/game/data/profile/ProfileStore.ts');
  const { RunProfile } = await server.ssrLoadModule('/src/game/data/profile/RunProfile.ts');

  const fresh = new ProfileStore();
  fresh.save();
  assert.deepEqual(JSON.parse(storage.get(key)), {
    version: 2, level: 1, unlockedModules: [], experience: 0, gold: 0,
    tutorialCompleted: false, trophies: { slots: [], pending: null }
  });

  const old = {
    gold: 30, experience: 10988, tutorialCompleted: true,
    trophies: { slots: ['rabbit', null, 'star'], pending: 'robot' }
  };
  for (const data of [old, { ...old, version: 1 }]) {
    storage.set(key, JSON.stringify(data));
    const store = new ProfileStore();
    assert.equal(store.player.level, 1);
    assert.deepEqual(store.player.unlockedModules, []);
    store.player.unlockModule('arcade');
    store.player.unlockModule('arcade');
    store.save();
    const expected = { ...old, version: 2, level: 1, unlockedModules: ['arcade'] };
    assert.deepEqual(JSON.parse(storage.get(key)), expected);
    assert.deepEqual(new ProfileStore().player.serialize(), expected);
  }
  storage.set(key, JSON.stringify({ version: 1, tutorialCompleted: true }));
  assert.equal(new ProfileStore().player.tutorialCompleted, true);

  const current = { ...old, version: 2, level: 7, unlockedModules: ['arcade', 'canteen'] };
  storage.set(key, JSON.stringify(current));
  const existing = new ProfileStore();
  assert.deepEqual(existing.player.serialize(), current);
  assert.equal(existing.player.incubatorQuestCompleted,false);
  existing.player.completeIncubatorQuest();
  existing.save();
  assert.equal(new ProfileStore().player.incubatorQuestCompleted,true);
  for (const raw of ['{', 'null', '[]', '{}', '{"version":1,"coins":12}',
    JSON.stringify({ ...current, incubatorQuestCompleted: 'false' }),
    JSON.stringify({ ...current, version: undefined }), JSON.stringify({ ...current, gold: undefined }),
    JSON.stringify({ ...current, version: 3 }), JSON.stringify({ ...current, unlockedModules: null })]) {
    storage.set(key, raw);
    new ProfileStore().save();
    existing.save();
    assert.equal(storage.get(key), raw);
  }
  const unavailable = new ProfileStore();
  storage.set(key, JSON.stringify(current));
  unavailable.save();
  assert.deepEqual(JSON.parse(storage.get(key)), current);

  const run = new RunProfile();
  run.addCoins(100);
  run.spendCoins(15);
  const snapshot = JSON.parse(JSON.stringify(run.serialize()));
  assert.deepEqual(snapshot, { version: 1, coins: 85 });
  run.spendCoins(10);
  assert.equal(RunProfile.deserialize(snapshot).coins, 85);
  for (const invalid of [old, current, null, { version: 2, coins: 85 }, { version: 1, coins: -1 }]) {
    assert.equal(RunProfile.deserialize(invalid), undefined);
  }
  assert.equal(storage.size, 1);
  console.log('Profile migrations, protected autosave and run data round-trip OK.');
} finally {
  await server.close();
}
