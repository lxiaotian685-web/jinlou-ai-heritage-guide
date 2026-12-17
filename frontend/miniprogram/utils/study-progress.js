/**
 * 研学回顾只读汇总工具。
 * 只封装当前手机已保存的本机记录：visitedSpotIds（utils/visit-progress.js）、
 * arStudyProgress:jinlou-woodcarving（pages/panoramas/index.js）与 selectedTourRoute，
 * 以及调用方传入的景点与点位数据；不创建重复状态，也不写入本机存储。
 */
const { getVisitedSpotIds } = require('./visit-progress');
const { buildRouteProgress } = require('./route-progress');

const AR_STUDY_PROGRESS_KEY = 'arStudyProgress:jinlou-woodcarving';
const AR_STUDY_TARGET_ID = 'jinlou-woodcarving';
const SELECTED_ROUTE_KEY = 'selectedTourRoute';
const DISCLAIMER = '以上记录只保存在当前手机，仅用于个人研学回顾，不代表实名证书或景区认证。';

// 与 pages/panoramas/index.js 中的 HOTSPOTS 保持一致（id、编号与标题）。
const HOTSPOTS = [
  { id: 'component', number: 1, title: '观察构件' },
  { id: 'carving', number: 2, title: '理解雕刻层次' },
  { id: 'gilding', number: 3, title: '查看饰金效果' },
];
const HOTSPOT_IDS = new Set(HOTSPOTS.map((item) => item.id));

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function readStorage(key) {
  if (typeof wx === 'undefined' || !wx || typeof wx.getStorageSync !== 'function') return undefined;
  try {
    return wx.getStorageSync(key);
  } catch (_error) {
    return undefined;
  }
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

function formatLocalTime(timestamp) {
  if (!timestamp) return '';
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '';
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}

function normalizeVisitedHotspots(value) {
  if (!Array.isArray(value)) return [];
  const seen = new Set();
  const result = [];
  for (const id of value) {
    if (typeof id === 'string' && HOTSPOT_IDS.has(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

function getArStudyProgress() {
  const stored = readStorage(AR_STUDY_PROGRESS_KEY);
  const record = isPlainObject(stored) ? stored : null;
  const visitedHotspots = record ? normalizeVisitedHotspots(record.visitedHotspots) : [];
  const storedCompletedAt = record && typeof record.completedAt === 'number' && Number.isFinite(record.completedAt) && record.completedAt > 0
    ? record.completedAt
    : 0;
  const completed = Boolean(record && record.targetId === AR_STUDY_TARGET_ID && storedCompletedAt > 0);
  const completedAt = completed ? storedCompletedAt : 0;
  const visitedSet = new Set(visitedHotspots);
  return {
    completed,
    completedAt,
    completedAtLabel: completed ? formatLocalTime(completedAt) : '',
    visitedHotspots,
    visitedCount: visitedHotspots.length,
    hotspotTotal: HOTSPOTS.length,
    hotspots: HOTSPOTS.map((item) => ({ ...item, visited: visitedSet.has(item.id) })),
  };
}

function normalizeSelectedRoute(rawRoute) {
  if (!isPlainObject(rawRoute) || !Array.isArray(rawRoute.points)) return null;
  const points = rawRoute.points.filter((point) => isPlainObject(point)
    && point.siteNumber !== undefined
    && point.siteNumber !== null
    && point.siteNumber !== '');
  return points.length ? { ...rawRoute, points } : null;
}

function getStudyOverview(spots, sitePoints) {
  const safeSpots = Array.isArray(spots) ? spots : [];
  const safeSitePoints = (Array.isArray(sitePoints) ? sitePoints : []).filter(isPlainObject);

  const validSpotIds = new Set(
    safeSpots
      .filter((spot) => spot && typeof spot.id === 'string' && spot.id)
      .map((spot) => spot.id),
  );
  let rawVisitedIds = [];
  try {
    rawVisitedIds = getVisitedSpotIds();
  } catch (_error) {
    rawVisitedIds = [];
  }
  const visitedIds = [];
  const seenVisited = new Set();
  if (Array.isArray(rawVisitedIds)) {
    for (const id of rawVisitedIds) {
      if (typeof id === 'string' && id && validSpotIds.has(id) && !seenVisited.has(id)) {
        seenVisited.add(id);
        visitedIds.push(id);
      }
    }
  }
  const visitedSet = new Set(visitedIds);
  const visitedSpots = safeSpots.filter((spot) => spot && typeof spot.id === 'string' && visitedSet.has(spot.id));
  const visitedCount = visitedSpots.length;
  const totalCount = safeSpots.length;

  const arTask = getArStudyProgress();
  const rawSelectedRoute = readStorage(SELECTED_ROUTE_KEY);
  const selectedTourRoute = normalizeSelectedRoute(rawSelectedRoute);

  const pendingItems = [];
  if (!arTask.completed) {
    pendingItems.push({
      key: 'ar-task',
      title: '继续 AR 木雕观察',
      description: arTask.visitedCount > 0
        ? `已找到 ${arTask.visitedCount}/${arTask.hotspotTotal} 枚线索，完成后解锁研学问答。`
        : '前往 AR 木雕寻宝，寻找 3 枚观察线索。',
      actionText: '去 AR 研学',
      action: 'ar',
    });
  }

  if (selectedTourRoute && safeSitePoints.length) {
    let routeProgress = null;
    try {
      routeProgress = buildRouteProgress(selectedTourRoute, safeSitePoints, visitedIds);
    } catch (_error) {
      routeProgress = null;
    }
    if (routeProgress && !routeProgress.isComplete && routeProgress.currentStop) {
      const currentName = routeProgress.currentStop.name || '未命名站点';
      const nextStop = routeProgress.nextStop;
      const description = nextStop
        ? `当前站：${currentName}；下一站：${nextStop.name || '未命名站点'}`
        : `当前站：${currentName}（本路线终点站）`;
      pendingItems.push({
        key: 'route-next',
        title: '继续当前路线',
        description,
        actionText: '回到导览',
        action: 'route',
      });
    }
  }

  if (visitedCount < totalCount) {
    pendingItems.push({
      key: 'unvisited',
      title: '继续游览',
      description: `还有 ${totalCount - visitedCount} 个景点未记录为已看。`,
      actionText: '查看景点',
      action: 'spots',
    });
  }

  return {
    visitedSpots,
    visitedCount,
    totalCount,
    arTask,
    pendingItems,
    pendingEmpty: pendingItems.length === 0,
    hasAnyRecord: visitedCount > 0 || arTask.completed || arTask.visitedCount > 0 || Boolean(selectedTourRoute),
    disclaimer: DISCLAIMER,
  };
}

module.exports = {
  AR_STUDY_PROGRESS_KEY,
  AR_STUDY_TARGET_ID,
  getArStudyProgress,
  getStudyOverview,
};
