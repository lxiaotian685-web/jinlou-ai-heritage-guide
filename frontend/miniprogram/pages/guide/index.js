const { getSiteMap, getErrorMessage } = require('../../services/api');
const { getVisitedSpotIds } = require('../../utils/visit-progress');
const { buildRouteProgress } = require('../../utils/route-progress');
const { getDisplayClass } = require('../../utils/display-settings');

const MAP_V2_POINT_POSITIONS = {
  4: [70, 21],
  8: [82, 55],
  9: [50, 44],
  13: [38, 20],
  14: [17, 63],
};

function applyMapV2Position(point, numberKey = 'number') {
  const position = MAP_V2_POINT_POSITIONS[point?.[numberKey]];
  return position ? { ...point, positionX: position[0], positionY: position[1] } : point;
}

function toFiniteNumber(value) {
  if (value === null || value === undefined || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizeRoutePoint(rawPoint, index) {
  if (!rawPoint || typeof rawPoint !== 'object') return null;
  const siteNumber = toFiniteNumber(rawPoint.siteNumber);
  const rawNumber = toFiniteNumber(rawPoint.number);
  const number = rawNumber !== null ? rawNumber : (siteNumber !== null ? siteNumber : index + 1);
  const applied = siteNumber !== null ? applyMapV2Position({ ...rawPoint, siteNumber }, 'siteNumber') : rawPoint;
  const positionX = toFiniteNumber(applied.positionX);
  const positionY = toFiniteNumber(applied.positionY);
  return {
    ...applied,
    number,
    siteNumber,
    name: typeof applied.name === 'string' && applied.name.trim() ? applied.name.trim() : `点位 ${number}`,
    positionX,
    positionY,
    stopKey: `${siteNumber !== null ? siteNumber : 'x'}-${index}`,
  };
}

function normalizeSelectedRoute(rawRoute) {
  if (!rawRoute || typeof rawRoute !== 'object' || Array.isArray(rawRoute)) return null;
  const points = (Array.isArray(rawRoute.points) ? rawRoute.points : [])
    .map((point, index) => normalizeRoutePoint(point, index))
    .filter(Boolean);
  return {
    ...rawRoute,
    name: typeof rawRoute.name === 'string' && rawRoute.name.trim() ? rawRoute.name.trim() : '未命名游线',
    theme: typeof rawRoute.theme === 'string' ? rawRoute.theme.trim() : '',
    points,
  };
}

function getStopStatus(point) {
  if (point.isVisited) return '已完成';
  if (point.isCurrent) return '当前站';
  return '待游览';
}

function getRouteState(rawRoute, sitePoints) {
  const selectedRoute = normalizeSelectedRoute(rawRoute);
  if (!selectedRoute) return { selectedRoute: null, routeProgress: null, routeDisplayPoints: [], routeStops: [] };
  const safeSitePoints = (Array.isArray(sitePoints) ? sitePoints : []).filter((item) => item && typeof item === 'object');
  if (!safeSitePoints.length) {
    return {
      selectedRoute,
      routeProgress: null,
      routeDisplayPoints: [],
      routeStops: selectedRoute.points.map((point) => ({ ...point, statusText: '' })),
    };
  }
  const routeProgress = buildRouteProgress(selectedRoute, safeSitePoints, getVisitedSpotIds());
  if (!routeProgress) return { selectedRoute, routeProgress: null, routeDisplayPoints: [], routeStops: [] };
  const points = (Array.isArray(routeProgress.points) ? routeProgress.points : []).map((point) => {
    const applied = applyMapV2Position(point, 'siteNumber');
    return { ...applied, statusText: getStopStatus(point) };
  });
  const routeDisplayPoints = points.filter((point) => Number.isFinite(point.positionX) && Number.isFinite(point.positionY));
  return {
    selectedRoute,
    routeProgress: {
      ...routeProgress,
      points,
      currentStop: routeProgress.currentStop ? applyMapV2Position(routeProgress.currentStop, 'siteNumber') : null,
      nextStop: routeProgress.nextStop ? applyMapV2Position(routeProgress.nextStop, 'siteNumber') : null,
    },
    routeDisplayPoints,
    routeStops: points,
  };
}

Page({
  data: {
    displayClass: '',
    selectedRoute: null,
    routeProgress: null,
    routeDisplayPoints: [],
    routeStops: [],
    sitePoints: [],
    activePoint: null,
    mapNotice: '',
    mapError: '',
    mapMeta: null,
    offlineNotice: '',
    mapLoading: true,
  },
  onLoad() {
    this.loadSiteMap();
  },
  onShow() {
    const selectedRoute = wx.getStorageSync('selectedTourRoute') || null;
    this.setData({
      displayClass: getDisplayClass(),
      ...getRouteState(selectedRoute, this.data.sitePoints),
    }, () => this.drawRoute());
  },
  openSpots() {
    wx.navigateTo({ url: '/pages/spots/index' });
  },
  openRoutes() {
    wx.navigateTo({ url: '/pages/routes/index' });
  },
  openItinerary() {
    wx.navigateTo({ url: '/pages/itinerary/index' });
  },
  async loadSiteMap() {
    this.setData({ mapLoading: true, mapError: '', offlineNotice: '' });
    try {
      const result = await getSiteMap();
      const rawPoints = result && Array.isArray(result.data) ? result.data : [];
      const sitePoints = rawPoints
        .filter((point) => point && typeof point === 'object')
        .map((point) => applyMapV2Position(point));
      const meta = result && result.meta && typeof result.meta === 'object' ? result.meta : null;
      this.setData({
        sitePoints,
        activePoint: null,
        mapNotice: meta && typeof meta.notice === 'string' ? meta.notice : '',
        mapMeta: meta,
        offlineNotice: result?._cache?.notice || '',
        mapError: '',
        mapLoading: false,
        ...getRouteState(this.data.selectedRoute, sitePoints),
      }, () => this.drawRoute());
    } catch (error) {
      this.setData({
        sitePoints: [],
        activePoint: null,
        mapNotice: '',
        mapMeta: null,
        offlineNotice: '',
        mapLoading: false,
        mapError: getErrorMessage(error, '现场点位暂时无法读取，请稍后重试。'),
        ...getRouteState(this.data.selectedRoute, []),
      }, () => this.drawRoute());
    }
  },
  clearRoute() {
    wx.showModal({
      title: '清除当前路线？',
      content: '清除后导览图不再显示这条路线；已游览记录和收藏不会受到影响。',
      confirmText: '清除路线',
      confirmColor: '#a6402d',
      success: ({ confirm }) => {
        if (!confirm) return;
        wx.removeStorageSync('selectedTourRoute');
        this.setData({ selectedRoute: null, routeProgress: null, routeDisplayPoints: [], routeStops: [] }, () => this.drawRoute());
        wx.showToast({ title: '已清除当前路线', icon: 'none' });
      },
    });
  },
  selectPoint(event) {
    const activePoint = this.data.sitePoints.find((item) => item.number === Number(event.currentTarget.dataset.number));
    if (activePoint) this.setData({ activePoint });
  },
  clearPoint() {
    this.setData({ activePoint: null });
  },
  openPointSpot() {
    const spotId = this.data.activePoint?.spotId;
    if (!spotId) return;
    wx.navigateTo({ url: `/pages/spot-detail/index?id=${encodeURIComponent(spotId)}` });
  },
  openCurrentStop() {
    const spotId = this.data.routeProgress?.currentStop?.spotId;
    if (!spotId) return wx.showToast({ title: '当前站点暂时无法打开', icon: 'none' });
    return wx.navigateTo({ url: `/pages/spot-detail/index?id=${encodeURIComponent(spotId)}` });
  },
  drawRoute() {
    const query = this.createSelectorQuery();
    query.select('#routeCanvas').fields({ node: true, size: true }).exec((result) => {
      const canvasInfo = result && result[0];
      if (!canvasInfo || !canvasInfo.node || !canvasInfo.width || !canvasInfo.height) return;
      const { node: canvas, width, height } = canvasInfo;
      const context = canvas.getContext('2d');
      if (!context) return;
      const pixelRatio = wx.getWindowInfo ? wx.getWindowInfo().pixelRatio : 2;
      canvas.width = width * pixelRatio;
      canvas.height = height * pixelRatio;
      context.scale(pixelRatio, pixelRatio);
      context.clearRect(0, 0, width, height);
      const points = (Array.isArray(this.data.routeDisplayPoints) ? this.data.routeDisplayPoints : [])
        .filter((point) => Number.isFinite(point.positionX) && Number.isFinite(point.positionY));
      if (points.length < 2) return;
      context.beginPath();
      points.forEach((point, index) => {
        const x = width * point.positionX / 100;
        const y = height * point.positionY / 100;
        if (index === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      });
      context.strokeStyle = 'rgba(128, 42, 34, 0.92)';
      context.lineWidth = 4;
      context.setLineDash([5, 5]);
      context.lineCap = 'round';
      context.lineJoin = 'round';
      context.stroke();
    });
  },
});
