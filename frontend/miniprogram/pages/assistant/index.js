const { askAssistant, getSpot, getAssistantSuggestions, getErrorMessage } = require('../../services/api');
const { getDisplayClass } = require('../../utils/display-settings');

const FALLBACK_QUESTIONS = [
  '金楼为什么叫金楼？',
  '金楼是什么年代建造的？',
  '苏丕文与金楼有什么关系？',
  '这里的木雕看什么？',
  '有哪些重点看点？',
  '建议游览多久？',
].map((question, index) => ({ id: `fallback-${index}`, question }));

function verificationStatusLabel(status) {
  if (status === 'web-reference') return '联网资料';
  if (status === 'verified-public-reference') return '公开资料';
  return '项目整理资料';
}

function normalizeSources(sources = []) {
  return sources.map((source, index) => {
    const normalized = typeof source === 'string'
      ? { id: `legacy-${index}`, title: source, organization: '', url: '', verificationStatus: 'pending-review', scope: '' }
      : source;
    return normalized?.title ? { ...normalized, verificationLabel: verificationStatusLabel(normalized.verificationStatus) } : null;
  }).filter(Boolean);
}

function publicStatusLabel(status) {
  if (status === 'public') return '项目资料可供参考，模型整理内容仍需核验';
  if (status === 'not-ready') return '暂无正式答案';
  return '参考资料';
}

const MODE_LABELS = {
  fixed_fact: '固定信息',
  web_rag: '联网检索 + 模型整理',
  web_fallback: '联网资料摘要（模型暂不可用）',
  knowledge_rag: '资料检索 + 模型整理',
  rule_fallback: '资料检索（规则回答）',
  not_ready: '资料库暂未收录',
};

Page({
  async onLoad(options = {}) {
    this.loadSuggestions();
    if (!options.spotId) return;
    try {
      const spot = (await getSpot(options.spotId)).data;
      if (!spot?.name) return;
      const modes = { craft: '这里有哪些值得观察的工艺细节？', story: '这里有哪些有资料依据的历史？不要编造故事。', family: '请用适合儿童的语言解释这里，并给一个观察问题；不编造历史。' };
      const question = `${spot.name}：${modes[options.mode] || modes.craft}`.slice(0, 200);
      this.setData({ contextName: spot.name, inputQuestion: question, questionLength: question.length });
    } catch (_error) { wx.showToast({ title: '景点资料暂不可用，可直接提问', icon: 'none' }); }
  },
  onShow() { this.setData({ displayClass: getDisplayClass() }); },
  data: {
    sending: false,
    loadingSuggestions: true,
    inputQuestion: '',
    questionLength: 0,
    selectedQuestion: '',
    answer: null,
    sourcesExpanded: false,
    quickQuestions: FALLBACK_QUESTIONS,
  },
  async loadSuggestions() {
    try {
      const result = await getAssistantSuggestions();
      const quickQuestions = (result.data || []).filter((item) => item?.question);
      this.setData({ quickQuestions: quickQuestions.length ? quickQuestions : FALLBACK_QUESTIONS, loadingSuggestions: false });
    } catch (_error) {
      this.setData({ quickQuestions: FALLBACK_QUESTIONS, loadingSuggestions: false });
    }
  },
  handleQuestionInput(event) {
    const inputQuestion = event.detail.value || '';
    this.setData({ inputQuestion, questionLength: inputQuestion.length });
  },
  chooseQuickQuestion(event) {
    const question = event.currentTarget.dataset.question;
    this.setData({ inputQuestion: question, questionLength: question.length });
    this.loadAnswer(question);
  },
  submitQuestion() {
    const question = this.data.inputQuestion.trim();
    if (!question) return wx.showToast({ title: '请先输入问题', icon: 'none' });
    return this.loadAnswer(question);
  },
  retryLastQuestion() {
    return this.loadAnswer(this.data.selectedQuestion);
  },
  toggleSources() {
    this.setData({ sourcesExpanded: !this.data.sourcesExpanded });
  },
  copySourceUrl(event) {
    const url = event.currentTarget.dataset.url;
    if (url) wx.setClipboardData({ data: url });
  },
  inspectSource(event) {
    const source = this.data.answer?.sources?.[Number(event.currentTarget.dataset.index)];
    if (!source) return;
    wx.showModal({ title: source.title.slice(0, 30), content: `${source.verificationLabel}\n${source.scope || '此来源为参考依据，不代表模型回答已获景区核实。'}\n${source.url || '项目整理资料，暂无公开链接。'}`, showCancel: false });
  },
  async loadAnswer(question) {
    if (!question || this.data.sending) return;
    this.setData({ selectedQuestion: question, inputQuestion: question, questionLength: question.length, answer: null, sourcesExpanded: false, sending: true });
    try {
      const result = await askAssistant(question);
      const data = result.data || {};
      this.setData({
        answer: {
          text: data.answer,
          notice: data.notice,
          modeLabel: MODE_LABELS[data.mode] || '',
          fallbackHint: data.mode === 'rule_fallback' ? '模型暂不可用或超时，已改用规则回答。' : '',
          requestId: data.requestId || '',
          sources: normalizeSources(data.sources),
          publicStatus: publicStatusLabel(data.publicStatus),
        },
        sending: false,
      });
    } catch (error) {
      this.setData({
        answer: { text: getErrorMessage(error, '资料加载失败，请检查网络后重试。'), sources: [], isError: true, canRetry: true },
        sending: false,
      });
    }
  },
});
