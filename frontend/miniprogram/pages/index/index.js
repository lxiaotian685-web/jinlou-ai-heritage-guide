const { getDisplaySettings, saveDisplaySettings, getDisplayClass } = require('../../utils/display-settings');
const { getHome, getSiteMap, getErrorMessage } = require('../../services/api');
const { getVisitedSpotIds } = require('../../utils/visit-progress');
const { buildRouteProgress } = require('../../utils/route-progress');

const ROUTE_PROGRESS_UNAVAILABLE = '暂时无法读取路线进度';

const DEFAULT_HERO_IMAGES = [
  '/images/jinlou-home-slide-1.jpg',
  '/images/jinlou-home-slide-2.jpg',
  '/images/jinlou-home-slide-3.jpg',
  '/images/jinlou-home-slide-4.jpg',
  '/images/jinlou-home-slide-5.jpg',
  '/images/jinlou-home-slide-6.jpg',
];

const DEFAULT_HERO_SLIDES = buildHeroSlides();

function buildHeroSlides(primaryImage, configuredImages) {
  const images = Array.isArray(configuredImages) && configuredImages.length
    ? configuredImages.slice(0, 8)
    : (primaryImage && primaryImage !== '/images/jinlou-home-hero-v2.jpg' ? [primaryImage, ...DEFAULT_HERO_IMAGES] : DEFAULT_HERO_IMAGES);
  return images.map((image, index) => ({
    image,
    previousImage: images[(index - 1 + images.length) % images.length],
    nextImage: images[(index + 1) % images.length],
  }));
}

Page({
  data: {
    displayClass: '',
    continueCard: null,
    homeLoading: false,
    homeNotice: '',
    homeError: '',
    homeHasRemote: false,
    home: {
      heroImage: DEFAULT_HERO_IMAGES[0],
      title: '一座金楼，半部岭南往事',
      subtitle: '循着木雕、园林与旧宅，慢慢走进碧江。',
    },
    heroSlides: DEFAULT_HERO_SLIDES,
    activeHero: DEFAULT_HERO_SLIDES[0],
    heroCurrent: 0,
    displaySettings: { fontSize: 'normal', highContrast: false },
  },
  onLoad() {
    if (wx.getStorageSync('onboardingSeen')) return;
    wx.setStorageSync('onboardingSeen', true);
    wx.showModal({ title: '欢迎使用碧江金楼导览', content: '你可以开始游览、规划路线或开始研学，也能收藏景点、标记已游览，并在“我的游览”集中查看进度。', showCancel: false });
  },
  onShow() {
    this.setData({ displayClass: getDisplayClass(), displaySettings: getDisplaySettings() });
    this.loadHome();
    this.loadContinueCard();
  },
  async loadHome() {
    if (this._homeLoading) return;
    this._homeLoading = true;
    this.setData({ homeLoading: true });
    try {
      const result = await getHome();
      if (!result?.data) {
        this.setData({
          homeLoading: false,
          homeNotice: '',
          homeError: '首页内容暂时无法读取，请稍后重试。',
        });
        return;
      }
      const home = { ...this.data.home, ...result.data };
      const heroSlides = buildHeroSlides(home.heroImage, home.heroImages);
      this.setData({
        home,
        heroSlides,
        activeHero: heroSlides[0],
        heroCurrent: 0,
        homeLoading: false,
        homeNotice: result._cache?.notice || '',
        homeError: '',
        homeHasRemote: true,
      });
    } catch (error) {
      // 云端首页配置未启用或断网时，保留包内默认图文，并给出可重试提示。
      this.setData({
        homeLoading: false,
        homeNotice: '',
        homeError: getErrorMessage(error, '网络不可用，请稍后重试。'),
      });
    } finally {
      this._homeLoading = false;
    }
  },
  handleHeroChange(event) {
    const heroCurrent = event.detail.current;
    this.setData({ heroCurrent, activeHero: this.data.heroSlides[heroCurrent] || null });
  },
  toggleFontSize() {
    const fontSize = this.data.displaySettings.fontSize === 'large' ? 'normal' : 'large';
    const displaySettings = saveDisplaySettings({ fontSize });
    this.setData({ displaySettings, displayClass: getDisplayClass() });
  },
  async loadContinueCard() {
    const rawRoute = wx.getStorageSync('selectedTourRoute') || null;
    const selectedRoute = rawRoute && typeof rawRoute === 'object' && !Array.isArray(rawRoute) && Array.isArray(rawRoute.points)
      ? rawRoute
      : null;
    const requestToken = (this._continueRequestToken || 0) + 1;
    this._continueRequestToken = requestToken;
    if (!selectedRoute) return this.setData({ continueCard: null });
    const routeTitle = typeof selectedRoute.name === 'string' && selectedRoute.name.trim() ? selectedRoute.name.trim() : '当前路线';
    try {
      const mapResult = await getSiteMap();
      if (this._continueRequestToken !== requestToken) return;
      const sitePoints = (Array.isArray(mapResult?.data) ? mapResult.data : [])
        .filter((item) => item && typeof item === 'object');
      const progress = sitePoints.length
        ? buildRouteProgress(selectedRoute, sitePoints, getVisitedSpotIds())
        : null;
      if (!progress || !progress.totalCount) {
        this.setData({ continueCard: {
          type: 'route', title: routeTitle, description: ROUTE_PROGRESS_UNAVAILABLE, buttonText: '继续路线',
        } });
        return;
      }
      this.setData({ continueCard: {
        type: 'route', title: routeTitle,
        description: progress.isComplete ? '这条路线已经全部完成' : `已完成 ${progress.completedCount}/${progress.totalCount}${progress.currentStop ? ` · 当前：${progress.currentStop.name}` : ''}`,
        buttonText: '继续路线',
      } });
    } catch (_error) {
      if (this._continueRequestToken !== requestToken) return;
      this.setData({ continueCard: { type: 'route', title: routeTitle, description: ROUTE_PROGRESS_UNAVAILABLE, buttonText: '继续路线' } });
    }
  },
  continueVisit() {
    if (this.data.continueCard) wx.switchTab({ url: '/pages/guide/index' });
  },
  onShareAppMessage() {
    return { title: '碧江金楼智慧导览', path: '/pages/index/index' };
  },
  onShareTimeline() {
    return { title: '碧江金楼智慧导览' };
  },
  goToSpots() {
    wx.navigateTo({ url: '/pages/spots/index' });
  },
  goToRoutes() {
    wx.navigateTo({ url: '/pages/routes/index' });
  },
  goToArStudy() {
    wx.switchTab({ url: '/pages/panoramas/index' });
  },
  goToAssistant() {
    wx.navigateTo({ url: '/pages/assistant/index' });
  },
  goToVisitCenter() {
    wx.navigateTo({ url: '/pages/visit-center/index' });
  },
});
