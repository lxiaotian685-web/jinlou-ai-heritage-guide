import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const snapshot = JSON.parse(readFileSync(resolve(repositoryRoot, 'frontend/cloudfunctions/bijiang-api/data.json'), 'utf8'));
const spots = snapshot.spots.data;
const siteMap = snapshot.siteMap.data;
const routes = snapshot.routes.data;

const progressModulePath = resolve(repositoryRoot, 'frontend/miniprogram/utils/study-progress.js');
const {
  AR_STUDY_PROGRESS_KEY,
  AR_STUDY_TARGET_ID,
  getArStudyProgress,
  getStudyOverview,
} = require(progressModulePath);

const DISCLAIMER = '以上记录只保存在当前手机，仅用于个人研学回顾，不代表实名证书或景区认证。';
const ALLOWED_PENDING_ACTIONS = new Set(['ar', 'route', 'spots']);
const AR_COMPLETE = {
  targetId: AR_STUDY_TARGET_ID,
  completedAt: new Date(2026, 11, 17, 12, 5).getTime(),
  visitedHotspots: ['component', 'carving', 'gilding'],
};

function createWxMock(initial = {}) {
  const store = new Map(Object.entries(initial));
  let writeCount = 0;
  let removeCount = 0;
  globalThis.wx = {
    getStorageSync: (key) => (store.has(key) ? store.get(key) : ''),
    setStorageSync: (key, value) => {
      writeCount += 1;
      store.set(key, value);
    },
    removeStorageSync: (key) => {
      removeCount += 1;
      store.delete(key);
    },
  };
  return { store, getWriteCount: () => writeCount, getRemoveCount: () => removeCount };
}

function routePointSpotIds(route) {
  return route.points.map((point) => siteMap.find((item) => item.number === point.siteNumber)?.spotId || '');
}

function assertReadOnly(wxMock) {
  assert.equal(wxMock.getWriteCount(), 0, 'study-progress must not call wx.setStorageSync');
  assert.equal(wxMock.getRemoveCount(), 0, 'study-progress must not call wx.removeStorageSync');
}

function assertPendingShape(items) {
  for (const item of items) {
    assert.ok(item.key && typeof item.key === 'string');
    assert.ok(item.title && typeof item.title === 'string');
    assert.ok(item.description && typeof item.description === 'string');
    assert.ok(item.actionText && typeof item.actionText === 'string');
    assert.ok(ALLOWED_PENDING_ACTIONS.has(item.action), `unexpected action: ${item.action}`);
  }
}

function pendingKeys(overview) {
  return overview.pendingItems.map((item) => item.key);
}

test('empty storage yields no AR study, no visited spots, and both initial pending tasks', () => {
  const wxMock = createWxMock();

  const progress = getArStudyProgress();
  assert.equal(progress.completed, false);
  assert.equal(progress.visitedCount, 0);
  assert.equal(progress.hotspotTotal, 3);
  assert.deepEqual(progress.visitedHotspots, []);
  assert.deepEqual(progress.hotspots, [
    { id: 'component', number: 1, title: '观察构件', visited: false },
    { id: 'carving', number: 2, title: '理解雕刻层次', visited: false },
    { id: 'gilding', number: 3, title: '查看饰金效果', visited: false },
  ]);

  const overview = getStudyOverview(spots, siteMap);
  assert.equal(overview.visitedCount, 0);
  assert.equal(overview.totalCount, 15);
  assert.deepEqual(overview.visitedSpots, []);
  assert.equal(overview.arTask.completed, false);
  assert.equal(overview.pendingEmpty, false);
  assert.equal(overview.hasAnyRecord, false);
  assert.equal(overview.disclaimer, DISCLAIMER);
  assertPendingShape(overview.pendingItems);
  const byKey = new Map(overview.pendingItems.map((item) => [item.key, item]));
  assert.equal(byKey.get('ar-task')?.action, 'ar');
  assert.equal(byKey.get('unvisited')?.action, 'spots');
  assert.equal(byKey.has('route-next'), false);
  assertReadOnly(wxMock);
});

test('completed AR plus visited spots reports normalized summary, formatted local time, and stays read-only', () => {
  const wxMock = createWxMock({
    visitedSpotIds: ['jinlou', 'nilou'],
    [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE,
  });

  const progress = getArStudyProgress();
  assert.equal(progress.completed, true);
  assert.equal(progress.completedAt, AR_COMPLETE.completedAt);
  assert.equal(progress.completedAtLabel, '2026-12-17 12:05');
  assert.equal(progress.visitedCount, 3);
  assert.deepEqual(progress.visitedHotspots, ['component', 'carving', 'gilding']);
  assert.ok(progress.hotspots.every((item) => item.visited === true));

  const overview = getStudyOverview(spots, siteMap);
  assert.equal(overview.visitedCount, 2);
  assert.equal(overview.totalCount, 15);
  assert.deepEqual(overview.visitedSpots.map((spot) => spot.id), ['jinlou', 'nilou']);
  assert.equal(overview.arTask.completed, true);
  assert.equal(overview.hasAnyRecord, true);
  assert.equal(overview.pendingEmpty, false);
  assertPendingShape(overview.pendingItems);
  assert.deepEqual(pendingKeys(overview), ['unvisited']);
  assertReadOnly(wxMock);
});

test('incomplete selected route reports the current stop and the next stop', () => {
  const route = routes[0];
  const routeSpotIds = routePointSpotIds(route);
  assert.ok(routeSpotIds.length >= 3);
  assert.ok(routeSpotIds.every(Boolean), 'all route points must map to a spot id in the snapshot');

  const wxMock = createWxMock({
    visitedSpotIds: [routeSpotIds[0]],
    selectedTourRoute: route,
    [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE,
  });
  const overview = getStudyOverview(spots, siteMap);
  const item = overview.pendingItems.find((entry) => entry.key === 'route-next');
  assert.ok(item);
  assert.equal(item.action, 'route');
  assert.ok(item.description.includes(`当前站：${route.points[1].name}`));
  assert.ok(item.description.includes(`下一站：${route.points[2].name}`));
  assert.equal(overview.hasAnyRecord, true);
  assertPendingShape(overview.pendingItems);
  assertReadOnly(wxMock);
});

test('route terminus wording applies when only the last stop remains, and completion drops route-next', () => {
  const route = routes[0];
  const routeSpotIds = routePointSpotIds(route);
  let wxMock = createWxMock({
    visitedSpotIds: routeSpotIds.slice(0, -1),
    selectedTourRoute: route,
    [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE,
  });
  let overview = getStudyOverview(spots, siteMap);
  let item = overview.pendingItems.find((entry) => entry.key === 'route-next');
  assert.ok(item);
  assert.ok(item.description.includes(`当前站：${route.points[route.points.length - 1].name}`));
  assert.ok(item.description.includes('本路线终点站'));

  wxMock = createWxMock({
    visitedSpotIds: routeSpotIds,
    selectedTourRoute: route,
    [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE,
  });
  overview = getStudyOverview(spots, siteMap);
  assert.equal(pendingKeys(overview).includes('route-next'), false);
  assert.equal(pendingKeys(overview).includes('unvisited'), true);
  assertReadOnly(wxMock);
});

test('all records complete yields an empty pending list and pendingEmpty', () => {
  const wxMock = createWxMock({
    visitedSpotIds: spots.map((spot) => spot.id),
    selectedTourRoute: routes[0],
    [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE,
  });
  const overview = getStudyOverview(spots, siteMap);
  assert.equal(overview.visitedCount, 15);
  assert.equal(overview.totalCount, 15);
  assert.equal(overview.arTask.completed, true);
  assert.deepEqual(overview.pendingItems, []);
  assert.equal(overview.pendingEmpty, true);
  assert.equal(overview.hasAnyRecord, true);
  assertReadOnly(wxMock);
});

test('non-array visited ids and non-object AR or route values are ignored', () => {
  const wxMock = createWxMock({
    visitedSpotIds: 'not-array',
    [AR_STUDY_PROGRESS_KEY]: 'bad',
    selectedTourRoute: 'bad',
  });
  const progress = getArStudyProgress();
  assert.equal(progress.completed, false);
  assert.equal(progress.visitedCount, 0);
  assert.deepEqual(progress.visitedHotspots, []);

  const overview = getStudyOverview(spots, siteMap);
  assert.equal(overview.visitedCount, 0);
  assert.deepEqual(overview.visitedSpots, []);
  assert.equal(overview.arTask.completed, false);
  assert.equal(overview.hasAnyRecord, false);
  assert.deepEqual(pendingKeys(overview), ['ar-task', 'unvisited']);
  assertReadOnly(wxMock);
});

test('mixed visited ids, empty AR object, and empty route object are normalized', () => {
  const wxMock = createWxMock({
    visitedSpotIds: ['jinlou', 42, null, '', 'unknown-spot', { id: 'nilou' }, 'jinlou'],
    [AR_STUDY_PROGRESS_KEY]: {},
    selectedTourRoute: {},
  });
  const overview = getStudyOverview(spots, siteMap);
  assert.equal(overview.visitedCount, 1);
  assert.deepEqual(overview.visitedSpots.map((spot) => spot.id), ['jinlou']);
  assert.equal(overview.totalCount, 15);
  assert.equal(overview.arTask.completed, false);
  assert.equal(overview.hasAnyRecord, true, 'a valid visited spot still counts as a record');
  assert.equal(pendingKeys(overview).includes('route-next'), false);
  assert.deepEqual(pendingKeys(overview), ['ar-task', 'unvisited']);
  assertReadOnly(wxMock);
});

test('known hotspot ids survive unknown ids, duplicates, and mismatched or missing completion data', () => {
  let wxMock = createWxMock({
    [AR_STUDY_PROGRESS_KEY]: { targetId: 'other', visitedHotspots: ['unknown', 'component', 'component'] },
  });
  let progress = getArStudyProgress();
  assert.equal(progress.completed, false);
  assert.deepEqual(progress.visitedHotspots, ['component']);
  assert.equal(progress.visitedCount, 1);
  assert.equal(progress.hotspots.find((item) => item.id === 'component')?.visited, true);
  assert.equal(progress.hotspots.find((item) => item.id === 'carving')?.visited, false);

  wxMock = createWxMock({
    [AR_STUDY_PROGRESS_KEY]: { targetId: AR_STUDY_TARGET_ID, visitedHotspots: ['gilding', 'unknown', 'component', 'gilding'] },
  });
  progress = getArStudyProgress();
  assert.equal(progress.completed, false, 'a matching target without completedAt is not complete');
  assert.deepEqual(progress.visitedHotspots, ['gilding', 'component']);
  assert.equal(progress.completedAtLabel, '');
  assertReadOnly(wxMock);
});

test('malformed route points and sitePoints are handled without throwing or writing', () => {
  const validRoute = routes[0];
  const cases = [{ points: 'bad' }, { points: {} }, { points: [null] }, {}];
  for (const selectedTourRoute of cases) {
    const wxMock = createWxMock({ selectedTourRoute });
    const overview = getStudyOverview(spots, siteMap);
    assert.equal(pendingKeys(overview).includes('route-next'), false);
    assert.equal(overview.hasAnyRecord, false);
    assertReadOnly(wxMock);
  }

  let wxMock = createWxMock({
    selectedTourRoute: { name: '损坏混合路线', points: [null, validRoute.points[0], validRoute.points[1]] },
    [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE,
  });
  let overview = getStudyOverview(spots, siteMap);
  const routeItem = overview.pendingItems.find((item) => item.key === 'route-next');
  assert.ok(routeItem, 'valid points must survive filtering of null entries');
  assert.ok(routeItem.description.includes(`当前站：${validRoute.points[0].name}`));
  assert.ok(routeItem.description.includes(`下一站：${validRoute.points[1].name}`));
  assertReadOnly(wxMock);

  wxMock = createWxMock({ selectedTourRoute: validRoute, [AR_STUDY_PROGRESS_KEY]: AR_COMPLETE });
  overview = getStudyOverview(spots, [null]);
  assert.equal(pendingKeys(overview).includes('route-next'), false);
  assert.equal(overview.hasAnyRecord, true);
  assertReadOnly(wxMock);
});

test('guardrails: constants, empty inputs, read-only storage, and no wx access on require', () => {
  assert.equal(AR_STUDY_PROGRESS_KEY, 'arStudyProgress:jinlou-woodcarving');
  assert.equal(AR_STUDY_TARGET_ID, 'jinlou-woodcarving');

  const wxMock = createWxMock({
    visitedSpotIds: ['jinlou'],
    [AR_STUDY_PROGRESS_KEY]: { targetId: AR_STUDY_TARGET_ID, completedAt: Date.now(), visitedHotspots: ['component'] },
  });

  for (const args of [[null, null], [undefined, undefined], [[], []], [[], null], [null, []]]) {
    const overview = getStudyOverview(...args);
    assert.equal(overview.visitedCount, 0);
    assert.equal(overview.totalCount, 0);
    assert.deepEqual(overview.visitedSpots, []);
    assert.equal(overview.arTask.completed, true);
    assert.equal(overview.arTask.visitedCount, 1);
    assert.equal(overview.pendingItems.some((item) => item.key === 'unvisited'), false);
    assert.equal(overview.hasAnyRecord, true);
    assert.equal(overview.disclaimer, DISCLAIMER);
    assertPendingShape(overview.pendingItems);
  }
  const defaultOverview = getStudyOverview();
  assert.equal(defaultOverview.totalCount, 0);
  assert.equal(defaultOverview.hasAnyRecord, true);
  assert.deepEqual(pendingKeys(defaultOverview), []);
  assert.equal(defaultOverview.pendingEmpty, true);
  assertReadOnly(wxMock);

  const resolved = require.resolve(progressModulePath);
  const savedWx = globalThis.wx;
  delete require.cache[resolved];
  delete globalThis.wx;
  try {
    const fresh = require(progressModulePath);
    assert.equal(typeof fresh.getArStudyProgress, 'function');
    assert.equal(typeof fresh.getStudyOverview, 'function');
  } finally {
    globalThis.wx = savedWx;
    delete require.cache[resolved];
  }
});
