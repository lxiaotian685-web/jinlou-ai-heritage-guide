# C 工作包验收矩阵（林同学：地图路线联动、研学回顾、首页与弱网体验）

分支：`nationals/lin-guide-study`。依据：`docs/nationals/TEAM_HANDOFF_20261212.md` 的 C 节与“公共文件与合并规则”。

## 状态口径

- **自动化（已执行，2026-12-17）**：
  - `node --test backend/test/study-progress.test.js` → **10/10 通过**；
  - `cd backend && (unset DEEPSEEK_API_KEY; npm.cmd test)` → **72/72 通过**（62 基线 + 10 新增）。若环境保留 `DEEPSEEK_API_KEY`，基线即有 2 条 provider/assistant 测试失败（65/67），与本包无关；
  - `cd backend && npm.cmd run acceptance:check` → **核心自动检查全部通过**（`全景入口已替换` 通过，结论“核心自动检查全部通过，等待人工体验验收。”）；
  - `node --check` 覆盖 5 个 JS 文件 → 全部通过；
  - 仓库外临时脚本：WXML 事件处理名缺失 0、WXML 标签配对错误 0、WXSS 花括号配对、无定位 API、`study-progress.js` 无存储写/删调用；Mock `Page`/`wx` 页面状态流（28 项修复点检查）全部通过。
- **手工 / 真机（未执行）**：微信开发者工具编译与真机/模拟器验收仍需补做。本机 IDE 服务可启动，但 `cli auto` 报“需要重新登录”，无法扫码登录，故**没有**开发者工具截图或真机结论。
- 历史测试数字不作为本轮结果引用。

## 一、C 工作项到实现与验证的映射

| 编号 | C 工作项 | 实现位置（关键点） | 自动化证据 | 手工 / 真机验证仍需执行 | 当前状态 |
|---|---|---|---|---|---|
| C1 | 导览路线联动：突出已选路线、已完成点位、下一站；支持清除路线；不依赖自动定位、不承诺最短步行距离 | `pages/guide/index.js`：`normalizeSelectedRoute`、`getRouteState`（站点资料为空时 `routeProgress: null`、`routeStops` 仅列名称）、`onShow` 重读 `selectedTourRoute` + `getVisitedSpotIds()`、`clearRoute` 确认后移除键并重置；`pages/guide/index.wxml`：路线卡在地图之后最前、进度/当前站/下一站/逐站状态、清除确认、空路线卡（推荐游线/个性规划）；`pages/guide/index.wxss`：触控高度、大字、对比度、空/加载/失败状态样式 | Node Mock 状态流（仓库外临时脚本）：空路线、进度计算与已游览更新、清除确认/取消、失败/重试、站点未加载不显示虚假进度、失败后清空旧进度/旧覆盖层；WXML 事件绑定 0 缺失；`study-progress.test.js` 的路线待办用例不执行 `pages/guide/index.js`，仅作工具函数层证据 | 微信开发者工具 + 真机：选路线→地图→标记已游览→当前/下一站与进度更新→清除路线（确认/取消）→切页/重进一致；断网看缓存提示与未缓存错误重试；点地图编号只弹景点资料卡、不触发定位授权；手绘示意与“不作为现场导航”文案可见 | 工具层 + 页面状态流模拟通过；真机/开发者工具待验证 |
| C2 | 研学回顾：整合 AR 观察完成记录与游览记录为已看景点、观察任务、待继续内容；仅本机，不伪装实名证书或景区认证 | `utils/study-progress.js`（只读聚合，见 `HANDOFF.md` 契约）；`pages/visit-center/index.js`：`buildCenterState` 纳入 `studyOverview`、`normalizeSelectedRoute`、`handlePendingAction`（ar/route/spots）、`openSpots`、`loadData` 部分失败容错；`pages/visit-center/index.wxml`：研学回顾卡（已看景点标签、3 个观察热点与完成时间、待继续项、空状态、免责声明）、路线无站点提示、四个清单空状态入口、读屏标签；`pages/visit-center/index.wxss`：大字/高对比/换行样式 | `backend/test/study-progress.test.js` **10/10 通过**：空存储、完成 AR + 已看景点、路线当前/下一站、终点站与完成、全部完成、损坏值归一化、热点保留、损坏路线与 sitePoints、空输入/常量/只读/require 安全；Node Mock 状态流：空/部分/完成状态与 `study-progress` 一致，`ar`/`route`/`spots` 分发正确，`clearAll` 后已看/路线归零且 AR 保留（与页面说明一致） | 微信开发者工具 + 真机：完成 AR 三线索并答题→我的游览显示完成状态/时间/热点→标记景点已看与选路线→待继续项正确→全部完成后待办为空→清除/清空后状态符合说明；页面注明“仅保存在当前手机，不代表实名证书或景区认证”；大字/高对比下标签换行不溢出 | 工具函数与单测通过；页面集成与真机/开发者工具待验证 |
| C3 | 首页三项主任务：突出开始游览、规划路线、开始研学，沿用现有视觉风格，统一大字模式、空状态和按钮反馈 | `pages/index/index.js`：`goToSpots`/`goToRoutes`（`/pages/routes/index`）/`goToArStudy`（`switchTab`）、`loadHome` 状态（`homeLoading`/`homeNotice`/`homeError`/`homeHasRemote`）、`loadContinueCard` 路线校验与请求序号、空站点列表/失败时回退“暂时无法读取路线进度”；`pages/index/index.wxml`：三项主任务卡（含精确 `AR木雕寻宝`）、大字切换、继续游览 + 无路线空状态、更多入口（问答、我的游览）、缓存/更新失败提示+重试；`pages/index/index.wxss`：`.font-large` 与高对比适配 | 仓库外 Mock 状态流：三个主任务目的地与 API 正确、字号切换写入 `displaySettings`、`loadHome` 成功/缓存/失败/重试与防重复、`loadContinueCard` 有效/损坏路线/空站点列表与失败回退、`homeHasRemote`；`acceptance:check` 的“首页文案绑定”“全景入口已替换”“首页叠放轮播图”全部通过；WXML 事件绑定 0 缺失 | 微信开发者工具 + 真机：三项主任务点击正确；选路线、标记一个景点已游览后首页与导览页进度一致；点位接口空列表/失败时首页显示“暂时无法读取路线进度”而非“已完成 0/N”；大字/高对比/标准模式 320–390px 无横向溢出；断网时缓存/更新失败提示与重试；无路线空状态与去规划路线按钮 | 页面状态流模拟 + 集中验收通过；真机/开发者工具待验证 |
| C4 | 加载、空白、失败重试与已有缓存提示：先使用现有缓存机制，不新增大体积音频预下载 | `pages/guide`：`mapLoading`/`mapError`/`offlineNotice`/重试/0 点位空状态；`pages/index`：加载/缓存/更新失败/重试/默认回退；`pages/visit-center`：`loading`/`error`/重试/`offlineNotice`、部分资料失败仍渲染可用部分、路线无站点提示；全部复用 `services/api.js` 既有 `apiCache:*` | 仓库外 Mock 状态流：导览成功/缓存/失败/重试/空点位，首页成功/缓存/失败/重试，我的游览仅景点失败/仅站点失败/双失败路径；集中验收通过；未新增缓存键（见 `STORAGE_KEY_MAPPING.md`） | 微信开发者工具 Network 断网 + 真机飞行模式：有缓存时展示缓存内容与时间提示；清空缓存后断网显示未缓存错误/空状态与重试；恢复网络重试成功；不新增音频预下载 | 页面状态流模拟通过；真机/开发者工具待验证 |

## 二、C 验收条款逐条追踪

| 验收条款（来自交接文档 C 节） | 对应工作项 | 自动化证据 | 手工 / 真机验证步骤 | 当前状态 |
|---|---|---|---|---|
| 选路线→地图→完成点位→下一站→清除路线状态一致 | C1、C4 | 仓库外导览状态流脚本（进度/当前/下一站/清除确认/失败重试）；`study-progress.test.js` 的路线待办用例验证工具层当前/下一站/完成逻辑（不执行导览页面） | 在开发者工具/真机走完整链路并切页、重进核对路线名、已完成数、当前站、下一站、清除后空状态一致；同时核对首页续游卡与我的游览路线卡 | 页面状态流模拟通过；真机待验证 |
| 重进页面记录正确 | C1、C2 | `study-progress.test.js` 空/完成/路线/损坏数据用例（10/10 通过）；页面 `onShow`/`loadData` 读取路径由状态流脚本覆盖 | 标记景点、完成 AR、选路线后关闭重进（含切换标签页/重新编译启动），核对已看景点、AR 状态/时间、路线进度与清除后的状态一致 | 单测 + 模拟通过；真机待验证 |
| 大字模式无溢出 | C1、C2、C3 | 无自动化视觉溢出判定；样式静态检查（`.font-large` 规则、WXML 宽度约束）由审查代理与 `node --check`/括号检查覆盖 | 微信开发者工具 + 真机：标准/大字/高对比三种状态，在 320–390px 宽度检查首页三主任务、导览路线卡与点位列表、我的游览研学回顾卡文字换行、按钮不重叠、无横向滚动 | 待真机 / 开发者工具验证（本机 CLI 需重新登录） |
| 断网可看已缓存内容并区分未缓存 | C1、C2、C3、C4 | 仓库外状态流覆盖 `_cache.notice` 缓存与无缓存错误/重试分支；`services/api.js` 未修改 | 断网 + 有缓存/无缓存两种场景对比三页显示与重试；恢复网络后重试成功 | 状态流模拟通过；真机待验证 |
| 不把地图示意点当作 GPS 定位 | C1 | 静态检索：改动文件无 `wx.getLocation`/`wx.chooseLocation`/`wx.startLocationUpdate*`/`wx.getFuzzyLocation`；保留“手绘布局示意 · 不作为现场导航”“地图点位 · 手绘示意”“编号不代表游览顺序”等文案 | 点地图编号只出现景点资料卡/跳转详情，不触发定位授权弹窗；页面无距离/步行时间/导航箭头承诺 | 静态核对通过；真机待确认无定位弹窗 |

## 三、存储键（摘要）

详见 `docs/nationals/lin/STORAGE_KEY_MAPPING.md`。`utils/study-progress.js` **不新增存储键、只读不写**：只读 `visitedSpotIds`（经 `utils/visit-progress.js`）、`arStudyProgress:jinlou-woodcarving`、`selectedTourRoute`，其余键（`favoriteSpotIds`、`recentSpotIds`、`spotNotes`、`displaySettings`、`narrationPlaybackRate`、`cloudAudioCache:<fileID>`、`onboardingSeen`、`apiCache:<path>`）语义不变。

## 四、边界与规则检查清单

| 检查项 | 结果 | 依据 |
|---|---|---|
| 只改 C 范围文件 | 通过（附注） | 改动为 `pages/guide/*`、`pages/index/*`、`pages/visit-center/*`、新增 `utils/study-progress.js`、`docs/nationals/lin/*`；另新增 `backend/test/study-progress.test.js`（C 独占目录枚举之外的配套测试，请负责人确认接受） |
| 不修改共享/公共文件 | 通过 | `git status` 确认未改 `app.json`、`services/api.js`、`app.wxss`、`styles/archive.wxss`、`utils/route-progress.js`、`utils/itinerary-planner.js`、`utils/visit-progress.js`、云函数、`backend/src`、`backend/scripts/acceptance-check.js`、`pages/panoramas`、`pages/routes`、`pages/itinerary`、`README.md` |
| 不新增存储键 | 通过 | `study-progress.test.js` 每个场景断言 `setStorageSync`/`removeStorageSync` 调用为 0；页面只操作既有键 |
| 研学工具只读 | 通过 | 源码无写/删调用，`require` 时不访问 `wx`；`study-progress.test.js` 覆盖 |
| 无定位 / GPS API | 通过 | 改动文件静态检索 0 命中 |
| 无最短距离 / 导航承诺 | 通过 | 仅保留否定性提示“不作为现场导航”；无距离/时长/导航路线承诺 |
| 无虚构数据 / 认证声明 | 通过 | 固定免责声明原文；无认证/实名声明；未新增未经核实内容 |
| 无密钥 / 敏感数据 | 通过 | 改动文件无密钥/口令/用户数据；未提交数据库或 `node_modules` |
| 不越界修改其他工作包 | 通过 | `pages/panoramas/`（AR 写入端）、`pages/assistant/`、`pages/itinerary/` 未修改 |
| 文档与实现一致 | 通过 | `HANDOFF.md` 覆盖 C1–C4 与完整文件清单；本矩阵状态与最终测试/验收结果同步 |

## 五、自动化测试用例清单（`backend/test/study-progress.test.js`，10 项，全部通过）

1. `empty storage yields no AR study, no visited spots, and both initial pending tasks`
2. `completed AR plus visited spots reports normalized summary, formatted local time, and stays read-only`
3. `incomplete selected route reports the current stop and the next stop`
4. `route terminus wording applies when only the last stop remains, and completion drops route-next`
5. `all records complete yields an empty pending list and pendingEmpty`
6. `non-array visited ids and non-object AR or route values are ignored`
7. `mixed visited ids, empty AR object, and empty route object are normalized`
8. `known hotspot ids survive unknown ids, duplicates, and mismatched or missing completion data`
9. `malformed route points and sitePoints are handled without throwing or writing`
10. `guardrails: constants, empty inputs, read-only storage, and no wx access on require`

## 六、依赖与待完成项

- 微信开发者工具登录后：编译 `frontend/`，按第二节逐条走查并保存截图/录屏。
- 真机：断网缓存/未缓存、大字/高对比、路线链路、AR 记录联动、`switchTab`/`navigateTo` 跳转与返回刷新、冷启动存储保留。
- 负责人确认：是否接受 `backend/test/study-progress.test.js` 位置；是否需要把本轮合并交付拆成两批 PR；若希望“清空全部”也清除 AR 记录，需负责人确认后另行修改清理语义。
