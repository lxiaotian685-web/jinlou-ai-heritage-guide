const { getSpots, getSiteMap, getErrorMessage } = require('../../services/api');
const { getFavoriteSpotIds, toggleFavoriteSpot, clearFavoriteSpotIds } = require('../../utils/favorites');
const { getVisitedSpotIds, toggleVisitedSpot, clearVisitedSpotIds } = require('../../utils/visit-progress');
const { buildRouteProgress } = require('../../utils/route-progress');
const { getStudyOverview } = require('../../utils/study-progress');
const { getDisplaySettings, saveDisplaySettings, getDisplayClass } = require('../../utils/display-settings');
const { getRecentSpotIds, clearRecentSpots } = require('../../utils/recent-spots');
const { getAllSpotNotes, clearSpotNotes } = require('../../utils/spot-notes');

function getValidIds(ids, spots) {
  const validIds = new Set(spots.map((spot) => spot.id));
  return ids.filter((id) => validIds.has(id));
}

function normalizeSelectedRoute(rawRoute) {
  if (!rawRoute || typeof rawRoute !== 'object' || Array.isArray(rawRoute)) return null;
  const points = (Array.isArray(rawRoute.points) ? rawRoute.points : [])
    .filter((point) => point && typeof point === 'object' && point.siteNumber !== undefined && point.siteNumber !== null && point.siteNumber !== '');
  return points.length ? { ...rawRoute, points } : null;
}

function buildCenterState(spots, sitePoints) {
  const safeSitePoints = (Array.isArray(sitePoints) ? sitePoints : []).filter((item) => item && typeof item === 'object');
  const favoriteIds = getValidIds(getFavoriteSpotIds(), spots);
  const visitedIds = getValidIds(getVisitedSpotIds(), spots);
  const favorites = new Set(favoriteIds);
  const visited = new Set(visitedIds);
  const spotById = new Map(spots.map((spot) => [spot.id, spot]));
  const notes = getAllSpotNotes();
  const selectedRoute = normalizeSelectedRoute(wx.getStorageSync('selectedTourRoute'));
  return {
    favoriteSpots: spots.filter((spot) => favorites.has(spot.id)),
    visitedSpots: spots.filter((spot) => visited.has(spot.id)),
    recentSpots: getRecentSpotIds().map((id) => spotById.get(id)).filter(Boolean),
    notedSpots: Object.entries(notes).map(([id, note]) => {
      const spot = spotById.get(id);
      return spot ? { ...spot, rating: Number(note.rating) || 0, ratingText: note.rating ? `${note.rating} 星` : '未评分', noteText: String(note.text || '') } : null;
    }).filter(Boolean).sort((left, right) => right.rating - left.rating),
    visitedCount: visitedIds.length,
    totalCount: spots.length,
    progressPercent: spots.length ? Math.round(visitedIds.length / spots.length * 100) : 0,
    selectedRoute,
    routeProgress: selectedRoute && safeSitePoints.length ? buildRouteProgress(selectedRoute, safeSitePoints, visitedIds) : null,
    studyOverview: getStudyOverview(spots, safeSitePoints),
  };
}

Page({
  data: {
    spots: [], sitePoints: [], favoriteSpots: [], visitedSpots: [], recentSpots: [], notedSpots: [],
    visitedCount: 0, totalCount: 0, progressPercent: 0,
    selectedRoute: null, routeProgress: null, studyOverview: null,
    offlineNotice: '', loading: true, error: '',
    displayClass: '', displaySettings: { fontSize: 'normal', highContrast: false },
  },
  onLoad() { this.loadData(); },
  onShow() {
    this.setData({ displayClass: getDisplayClass(), displaySettings: getDisplaySettings() });
    if (this.data.spots.length) this.refreshLocalState();
  },
  setFontSize(event) {
    const displaySettings = saveDisplaySettings({ fontSize: event.currentTarget.dataset.size });
    this.setData({ displaySettings, displayClass: getDisplayClass() });
  },
  toggleContrast() {
    const displaySettings = saveDisplaySettings({ highContrast: !this.data.displaySettings.highContrast });
    this.setData({ displaySettings, displayClass: getDisplayClass() });
  },
  async loadData() {
    this.setData({ loading: true, error: '', offlineNotice: '' });
    const [spotOutcome, mapOutcome] = await Promise.all([
      getSpots().then((value) => ({ ok: true, value })).catch((error) => ({ ok: false, error })),
      getSiteMap().then((value) => ({ ok: true, value })).catch((error) => ({ ok: false, error })),
    ]);
    if (!spotOutcome.ok) {
      this.setData({ loading: false, error: getErrorMessage(spotOutcome.error, '暂时无法读取游览资料。') });
      return;
    }
    const spotValue = spotOutcome.value || {};
    const spots = Array.isArray(spotValue.data) ? spotValue.data : [];
    const mapValue = mapOutcome.ok ? (mapOutcome.value || {}) : null;
    const sitePoints = mapValue && Array.isArray(mapValue.data) ? mapValue.data : [];
    const notices = [spotValue._cache?.notice, mapValue?._cache?.notice];
    if (!mapValue) notices.push('点位资料未能更新，路线进度与研学回顾可能不完整。');
    this.setData({
      spots, sitePoints,
      ...buildCenterState(spots, sitePoints),
      offlineNotice: notices.filter(Boolean).join(' '),
      loading: false,
    });
  },
  refreshLocalState() {
    this.setData(buildCenterState(this.data.spots, this.data.sitePoints));
  },
  openSpot(event) {
    wx.navigateTo({ url: `/pages/spot-detail/index?id=${encodeURIComponent(event.currentTarget.dataset.id)}` });
  },
  removeFavorite(event) {
    toggleFavoriteSpot(event.currentTarget.dataset.id);
    this.refreshLocalState();
  },
  removeVisited(event) {
    toggleVisitedSpot(event.currentTarget.dataset.id);
    this.refreshLocalState();
  },
  openRoute() {
    wx.switchTab({ url: '/pages/guide/index' });
  },
  openSpots() {
    wx.navigateTo({ url: '/pages/spots/index' });
  },
  handlePendingAction(event) {
    const action = event.currentTarget.dataset.action;
    if (action === 'ar') {
      wx.switchTab({ url: '/pages/panoramas/index' });
      return;
    }
    if (action === 'route') {
      wx.switchTab({ url: '/pages/guide/index' });
      return;
    }
    if (action === 'spots') {
      wx.navigateTo({ url: '/pages/spots/index' });
    }
  },
  clearRoute() {
    wx.showModal({
      title: '清除当前路线？', content: '收藏和已游览记录不会受到影响。',
      success: ({ confirm }) => {
        if (!confirm) return;
        wx.removeStorageSync('selectedTourRoute');
        this.refreshLocalState();
      },
    });
  },
  clearFavorites() {
    this.confirmClear('清空全部收藏？', '只会清除当前手机保存的收藏。', () => clearFavoriteSpotIds());
  },
  clearVisited() {
    this.confirmClear('清空游览记录？', '15点进度会恢复为0，收藏和路线不受影响。', () => clearVisitedSpotIds());
  },
  clearNotes() {
    this.confirmClear('清空全部私人记录？', '所有景点评分和私人笔记都会被清除，收藏与游览进度不受影响。', () => clearSpotNotes());
  },
  clearAll() {
    this.confirmClear('清空全部本机游览记录？', '收藏、已游览进度、当前路线、最近浏览和私人记录都会被清除，且无法撤销。AR 观察记录不会被清除。', () => {
      clearFavoriteSpotIds();
      clearVisitedSpotIds();
      clearSpotNotes();
      clearRecentSpots();
      wx.removeStorageSync('selectedTourRoute');
    });
  },
  openPrivacy() { wx.navigateTo({ url: '/pages/privacy/index' }); },
  confirmClear(title, content, action) {
    wx.showModal({
      title, content, confirmColor: '#a6402d',
      success: ({ confirm }) => {
        if (!confirm) return;
        action();
        this.refreshLocalState();
        wx.showToast({ title: '已清除', icon: 'none' });
      },
    });
  },
});
