const { createPlayback } = require('../../utils/narration-playback');

const RATES = [0.75, 1, 1.25, 1.5];

Component({
  properties: {
    src: { type: String, value: '', observer: 'resetSource' },
    title: { type: String, value: '语音讲解' },
    transcript: { type: String, value: '' },
  },
  data: {
    rates: RATES,
    rate: 1,
    playing: false,
    loading: false,
    currentTime: 0,
    duration: 0,
    currentLabel: '00:00',
    durationLabel: '00:00',
    dragging: false,
    error: '',
  },
  lifetimes: {
    attached() {
      this.playback = createPlayback(this);
      const savedRate = Number(wx.getStorageSync('narrationPlaybackRate'));
      if (RATES.includes(savedRate)) this.setData({ rate: savedRate });
    },
    detached() { this.destroy(); },
  },
  methods: {
    resetSource() {
      if (!this.playback) return;
      this.playback.destroy();
      this.setData({ playing: false, loading: false, currentTime: 0, duration: 0, currentLabel: '00:00', durationLabel: '00:00', dragging: false, error: '' });
    },
    toggle() {
      if (!this.data.src) return this.setData({ error: '暂无可播放音频，请阅读下方文字稿。' });
      if (this.data.playing) return this.playback.pause();
      if (!this.playback.getAudio()) this.prepare();
      this.setData({ loading: true, error: '' });
      this.playback.play();
    },
    prepare() {
      const audio = this.playback.load(this.data.src, this.data.rate);
      audio.onCanplay(() => this.setData({ loading: false }));
      audio.onPlay(() => {
        this.setData({ playing: true, loading: false, error: '' });
        this.triggerEvent('play', this.eventDetail());
      });
      audio.onPause(() => {
        this.setData({ playing: false, loading: false });
        this.triggerEvent('pause', this.eventDetail());
      });
      audio.onStop(() => this.setData({ playing: false, loading: false }));
      audio.onEnded(() => {
        this.setData({ playing: false, loading: false, currentTime: this.data.duration, currentLabel: this.formatTime(this.data.duration) });
        this.triggerEvent('ended', this.eventDetail());
      });
      audio.onTimeUpdate(() => {
        if (this.data.dragging) return;
        const currentTime = audio.currentTime || 0;
        const duration = audio.duration || this.data.duration;
        this.setData({ currentTime, duration, currentLabel: this.formatTime(currentTime), durationLabel: this.formatTime(duration) });
      });
      audio.onError((error) => {
        const detail = this.eventDetail();
        detail.errCode = error.errCode || -1;
        this.playback.destroy();
        this.setData({ playing: false, loading: false, error: '音频加载失败，请检查网络后重试。' });
        this.triggerEvent('error', detail);
      });
    },
    retry() {
      this.playback.destroy();
      this.setData({ error: '' });
      this.toggle();
    },
    startDrag(event) {
      const currentTime = Number(event.detail.value) || 0;
      this.setData({ dragging: true, currentTime, currentLabel: this.formatTime(currentTime) });
    },
    finishDrag(event) {
      const currentTime = Number(event.detail.value) || 0;
      this.playback.seek(currentTime);
      this.setData({ dragging: false, currentTime, currentLabel: this.formatTime(currentTime) });
    },
    changeRate(event) {
      const rate = Number(event.currentTarget.dataset.rate);
      if (!RATES.includes(rate)) return;
      try {
        this.playback.setRate(rate);
        wx.setStorageSync('narrationPlaybackRate', rate);
        this.setData({ rate, error: '' });
      } catch (error) {
        this.setData({ error: '当前设备不支持该播放速度，已保持原速度。' });
      }
    },
    stopForHandoff() {
      this.playback.stop();
      this.setData({ playing: false, loading: false });
    },
    eventDetail() {
      return { title: this.data.title, currentTime: this.data.currentTime, duration: this.data.duration };
    },
    formatTime(seconds) {
      const value = Math.max(0, Math.floor(Number(seconds) || 0));
      return `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`;
    },
    destroy() {
      if (this.playback) this.playback.destroy();
    },
  },
});
