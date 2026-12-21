# C 工作包交接（林同学：地图路线联动、研学回顾、首页与弱网体验）

- 分支：`nationals/lin-guide-study`，基线 `4c7b3ef`（在 `a9f86e9` 上仅加入交接文档）。
- 日期：2026-12-17。
- 范围：`docs/nationals/TEAM_HANDOFF_20261212.md` 的 C 节全部条目（C1–C4）。本轮把两批内容一次性整理在一个 PR 中（用户要求一次性完成并提交），没有直推 `main`。

## 一、文件改动清单（全部在工作区）

修改（C 独占页面）：

- `frontend/miniprogram/pages/guide/index.js`、`index.wxml`、`index.wxss`
- `frontend/miniprogram/pages/index/index.js`、`index.wxml`、`index.wxss`
- `frontend/miniprogram/pages/visit-center/index.js`、`index.wxml`、`index.wxss`

新增：

- `frontend/miniprogram/utils/study-progress.js`（只读聚合工具）
- `backend/test/study-progress.test.js`（`study-progress` 单元测试；位置不在 C 独占目录枚举内，作为 C 包配套测试，请负责人确认接受该位置）
- `docs/nationals/lin/STORAGE_KEY_MAPPING.md`、`ACCEPTANCE_MATRIX.md`、`HANDOFF.md`（本文件）

未修改的公共/共享文件：`app.json`、`services/api.js`、`app.wxss`、`styles/archive.wxss`、`utils/route-progress.js`、`utils/itinerary-planner.js`、`utils/visit-progress.js`、云函数、`backend/src`、`backend/scripts/acceptance-check.js`、`pages/panoramas/*`、`pages/routes/*`、`pages/itinerary/*`、`README.md`、`package.json`。

## 二、行为说明

### C1 导览页路线联动（`pages/guide/`）

- 已选路线区块移到地图之后、15 点位索引之前的最前内容区：显示路线名/主题、已完成 X/Y 与进度条、当前站与下一站（或“本路线终点站”）、逐站状态（已完成 / 当前站 / 待游览）；地图上继续用 Canvas 绘制路线并给点位加 visited/current 状态。
- 清除路线改为先弹确认（`清除当前路线？`），确认后删除 `selectedTourRoute`、重置路线状态与画布并提示；取消不变。
- 未选路线时显示空状态卡片：`查看推荐游线`（`/pages/routes/index`）与 `个性规划`（`/pages/itinerary/index`）。
- 站点资料未就绪时不计算虚假路线进度：`sitePoints` 为空（加载中、空列表或失败）时 `routeProgress` 为 `null`、不画路线点位，仅列出路线站点名并提示“正在读取点位资料…”（加载中）或“暂时无法读取路线进度。”（空列表/失败）；加载成功后再计算。`loadSiteMap` 失败会清空 `sitePoints` 并重新计算路线状态，不再保留旧进度/旧覆盖层。
- 加载/空白/失败重试/缓存：`mapLoading` 有独立加载卡；失败设置 `mapError` 并有“重新加载”按钮；成功但 0 点位有空状态与重试；使用缓存时保留 `offlineNotice`（`api.js` 的缓存时间提示）。
- 保留手绘示意图与“不作为现场导航”说明；不调用定位 API，不承诺最短步行距离。
- 交互细节：地图点位 `aria-label` 带状态（路线点位）或景点名（普通点位）；触控热区与按钮高度增大（`.text-btn`、`.point-item`、地图点位透明热区），大字模式下关键按钮达到 96rpx 下限；修复完成提示对比度与大字号下状态文字。

### C2 研学回顾（`utils/study-progress.js` + `pages/visit-center/`）

`frontend/miniprogram/utils/study-progress.js`（CommonJS，只读，不新增存储键、不写/删存储、`require` 时不访问 `wx`）：

- 导出常量：`AR_STUDY_PROGRESS_KEY = 'arStudyProgress:jinlou-woodcarving'`、`AR_STUDY_TARGET_ID = 'jinlou-woodcarving'`。
- `getArStudyProgress()` → `{ completed, completedAt, completedAtLabel, visitedHotspots, visitedCount, hotspotTotal, hotspots }`：
  - `hotspots` 固定 3 项，镜像 `pages/panoramas/index.js` 的 `HOTSPOTS`：`component/1/观察构件`、`carving/2/理解雕刻层次`、`gilding/3/查看饰金效果`；
  - `completed` 仅当存储为非空对象、`targetId === 'jinlou-woodcarving'` 且 `completedAt` 为有限正数；`visitedHotspots` 仅保留已知 id 并去重；`completedAtLabel` 为本地时间 `YYYY-MM-DD HH:mm`（未完成时 `''`）；
  - 对字符串、数组、空对象、未知 id 等损坏数据安全归一化。
- `getStudyOverview(spots, sitePoints)` → `{ visitedSpots, visitedCount, totalCount, arTask, pendingItems, pendingEmpty, hasAnyRecord, disclaimer }`：
  - 只读既有键：`visitedSpotIds`（经 `utils/visit-progress.js`）、`arStudyProgress:jinlou-woodcarving`、`selectedTourRoute`；按 `spots` 白名单过滤已访问 id；
  - 路线先归一化（要求普通对象、`points` 为数组且含有效 `siteNumber` 点位对象，过滤掉 `null` 项），`sitePoints` 过滤非对象；`sitePoints` 为空时不推导路线待办（无法判定哪些站已访问）；`buildRouteProgress` 调用带 try/catch；
  - `pendingItems` 项形状 `{ key, title, description, actionText, action }`，`action ∈ 'ar' | 'route' | 'spots'`：未完成 AR → `ar-task`；存在未完成路线（且站点资料可用）→ `route-next`（`当前站：X；下一站：Y` 或 `当前站：X（本路线终点站）`）；已看数量不足 15 → `unvisited`；全部完成时 `pendingItems: []`、`pendingEmpty: true`；
  - `hasAnyRecord` 为 `visitedCount > 0 || arTask.completed || arTask.visitedCount > 0 || Boolean(有效 selectedTourRoute)`（空对象/损坏路线不算）；
  - `disclaimer`：`以上记录只保存在当前手机，仅用于个人研学回顾，不代表实名证书或景区认证。`
  - `spots` / `sitePoints` 为 `null` / `undefined` / 非数组 / 空数组时安全返回。

`pages/visit-center/` 新增“研学回顾”卡片（15 点进度卡之后、当前路线卡之前）：

- 已看景点数量与可换行标签；金楼木雕观察任务（3 个热点状态、完成状态/时间、继续/再次体验按钮）；待继续内容（按 `pendingItems` 渲染按钮，`pendingEmpty` 显示“本机记录里暂无可继续的任务”）；无任何记录时显示空状态与“开始 AR木雕寻宝 / 查看全部景点”入口；底部固定显示本地声明。
- 新事件：`handlePendingAction(event)` 按 `data-action` 分发：`ar` → `switchTab('/pages/panoramas/index')`、`route` → `switchTab('/pages/guide/index')`、`spots` → `navigateTo('/pages/spots/index')`；`openSpots()` → `navigateTo('/pages/spots/index')`。
- `buildCenterState(spots, sitePoints)` 纳入 `studyOverview`，因此 `loadData`、`onShow`、各类清除后的 `refreshLocalState` 都会重算。
- `loadData` 改为分别处理 `getSpots()` / `getSiteMap()`：景点资料可用就渲染页面（即使站点地图失败/无缓存），站点地图失败时追加“点位资料未能更新，路线进度与研学回顾可能不完整。”提示并隐藏路线进度计算；仅景点资料失败才显示整页错误卡 + 重试。
- 当前路线卡在无站点资料时显示“点位资料暂未更新，暂时无法计算路线进度。”，不再展示用空站点算出的错误进度。
- 原有加载/错误重试、离线提示、进度、收藏/最近/笔记/已看清单、显示设置、隐私入口全部保留；四个空清单补“去景点列表”入口；重复操作按钮补充带景点名的 `aria-label`；字号分段按钮补充选中态 `aria-label`。
- 术语与文案：`推荐路线` 改为 `推荐游线`；AR 入口统一用“AR木雕寻宝”；“本机数据管理”与 `clearAll` 确认弹窗明确说明“AR 观察记录不会被清除”。

### C3 首页三项主任务（`pages/index/`）

- 三项主任务置顶卡片（沿用 B 蚝壳青灰风格）：`开始游览` → `/pages/spots/index`（`goToSpots`）、`规划路线` → `/pages/routes/index`（新增 `goToRoutes`，该页含推荐游线与“开始规划”入口）、`开始研学` → `switchTab('/pages/panoramas/index')`（`goToArStudy`）；按钮文案中保留精确 `AR木雕寻宝` 以匹配 `acceptance-check.js` 的既有断言。
- 大字模式切换保留在卡片内（`toggleFontSize` / `displaySettings`）；新增 `.font-large` 规则（任务按钮、状态提示、空状态、更多入口等换行不溢出）。
- 保留二次入口：常见问题/AI 问答（`goToAssistant`）、我的游览/研学回顾（`goToVisitCenter`）；保留 `continueCard` 继续游览；未选路线时“继续游览”区块显示空状态（“还没有选择路线” + 去规划路线按钮）。
- 首页数据状态：`homeLoading` 防重复请求；成功显示数据；使用缓存时显示 `_cache.notice`（CACHED / 已缓存）；失败时保留当前内容并显示“更新失败”提示 + “重新加载”按钮，文案区分“上次加载的图文”与“内置默认图文”（`homeHasRemote`）。
- `loadContinueCard` 对 `selectedTourRoute` 做普通对象 + `points` 数组校验，并用请求序号防止慢请求覆盖新状态；站点接口返回空列表、异常或失败时，继续游览卡显示“暂时无法读取路线进度”（不显示虚假的“已完成 0/N”），与导览页口径一致；`heroSlides` 始终有默认回退，`{{home.title}}`/`{{home.subtitle}}` 绑定保留；首启引导与分享处理保留。

### C4 状态一致性

- 导览：加载卡 / 失败错误卡 + 重试 / 0 点位空状态 / `offlineNotice` 缓存提示；站点不可用时不展示错误路线进度。
- 首页：缓存提示 / 更新失败提示 + 重试 / 默认回退不空白。
- 我的游览：加载卡 / 错误卡 + 重试 / 缓存提示 / 部分资料失败时仍渲染可用部分。
- 全部只复用 `services/api.js` 既有缓存与 `utils/study-progress.js` 只读汇总；未新增全局 API、存储键或音频下载。

## 三、验证记录（实际执行）

- `node --check`：`pages/guide/index.js`、`pages/index/index.js`、`pages/visit-center/index.js`、`utils/study-progress.js`、`backend/test/study-progress.test.js` 全部通过。
- `cd backend && node --test test/study-progress.test.js`：10/10 通过（空存储、完成 AR + 已看景点、路线当前/下一站、终点站/路线完成、全部完成、非数组/非对象损坏值、混合数组与空对象、热点归一化、损坏路线点位与 sitePoints、空输入/常量/只读/require 安全）。
- `cd backend && (unset DEEPSEEK_API_KEY; npm.cmd test)`：72/72 通过（62 基线 + 10 新增）。注意：本机环境带 `DEEPSEEK_API_KEY` 时，既有的两条 provider/assistant 测试在基线就失败（65/67），与本次改动无关。
- `cd backend && npm.cmd run acceptance:check`：通过，结论“核心自动检查全部通过，等待人工体验验收。”（`全景入口已替换` 检查通过）。
- 静态检查（临时脚本，仓库外）：三个页面 WXML 事件处理名全部存在（缺失 0）；WXML 标签配对无错误；WXSS 花括号配对；`utils/study-progress.js` 无 `setStorageSync` / `removeStorageSync`；改动文件无定位 API、无密钥。
- Node Mock `Page`/`wx` 页面状态流验证（临时脚本，仓库外）：覆盖导览空路线/加载/失败/重试/清除、站点未加载不显示虚假进度、首页加载/缓存/失败/重试/主任务跳转/字号切换、我的游览空/部分/完成状态、清除动作、部分资料失败容错（28 项修复点检查通过）。
- **未执行**：微信开发者工具编译/预览与真机截图。本机 IDE 服务可启动，但 `cli auto` 报“需要重新登录”，无法完成扫码登录；真机与模拟器视觉/交互验收仍需补做。

## 四、仍需微信开发者工具 / 真机验证

1. 微信开发者工具（登录后）编译 `frontend/`，确认新增 WXML 嵌套三元、字符串拼接与样式正常渲染，无控制台报错。
2. 导览链路：选路线（推荐/个性）→ 地图与路线区块显示同一路线 → 景点详情标记已游览 → 返回导览看已完成/当前站/下一站更新 → 清除路线（确认/取消）→ 重进或切页状态一致；模拟断网后看缓存提示与未缓存错误重试。
3. 研学回顾：完成 AR 三线索 + 答题 → 我的游览显示已完成、时间与热点状态 → 标记已看景点/选路线后待继续项正确 → 全部完成后待办为空 → 清空全部后已看/路线归零且 AR 记录保留（页面已说明）。
4. 首页：三项主任务跳转正确；大字/高对比/标准模式 320–390px 无溢出；断网时缓存/失败提示与重试。
5. 我的游览：仅景点失败/仅站点失败/双失败三种情况下页面行为与提示；重复按钮读屏标签可区分。

## 五、已知限制与决策

- **`clearAll` 不清 AR 观察记录**：`arStudyProgress:jinlou-woodcarving` 属于 AR 页（负责人接入），保持既有存储与清除语义不变；已在“我的游览”说明文字与确认弹窗中明确告知“AR 观察记录不会被清除”。如产品希望“清空全部”也清 AR，需负责人确认后另行调整。
- **两批 PR**：本轮按用户要求在一个 PR 中交付两批内容；如需拆成“第一批最小可用 / 第二批体验修正”两个 PR，可按文件或提交拆分。
- **`backend/test/study-progress.test.js`**：位于 C 独占目录枚举之外，仅新增测试文件、不改既有测试/脚本；请负责人确认是否接受。
- **`pages/panoramas/` 未改动**：`study-progress.js` 中的热点 id/编号/标题是镜像常量；若 AR 页调整热点，需同步更新 `utils/study-progress.js` 的 `HOTSPOTS`。
- **路线进度依赖 sitePoints**：`utils/route-progress.js` 需要站点资料把 `siteNumber` 映射到 `spotId`；站点资料缺失时不显示进度/当前站，避免用空站点算出错误结果。
- **验收脚本约束**：`acceptance-check.js` 要求首页模板包含精确 `AR木雕寻宝`（无空格），后续修改首页文案时不要删掉该字符串。
- **共享样式遗留**：`styles/archive.wxss` 的 `.arc-text-btn` 注释写“保持 88rpx 触控高度”但实现为 `min-height: 64rpx`（既有问题，公共文件归负责人）；本包未改共享样式，已在页面内自带 `guide` 的 `.text-btn` 触控高度修正。
- **测试文件规模**：`backend/test/study-progress.test.js` 约 288 有效行，超过单文件 250 行的整洁建议；因覆盖空/完成/路线/损坏数据等 10 组用例且仓库现有 `backend/test/api.test.js` 更大，未再拆分，避免新增更多 C 范围外文件。
