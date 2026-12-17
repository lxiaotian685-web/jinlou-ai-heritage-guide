# 可复用讲解播放器交接

## 文件

- `frontend/miniprogram/components/narration-player/`
- `frontend/miniprogram/utils/narration-playback.js`

组件属性：`src`、`title`、`transcript`。事件：`play`、`pause`、`ended`、`error`；事件只包含标题、当前时间、总时长，错误事件另含错误码。

播放器支持暂停、拖动、0.75/1/1.25/1.5倍速、失败重试和整篇文字稿。播放管理器在新播放器开始时停止上一实例，避免两段音频同时播放。组件离开页面时销毁音频。

## 负责人接入示例

页面 JSON：

```json
{ "usingComponents": { "narration-player": "/components/narration-player/index" } }
```

页面 WXML：

```xml
<narration-player
  src="{{resolvedAudioUrl}}"
  title="{{activeNarration.languageLabel}}讲解"
  transcript="{{activeNarration.transcript}}"
  bind:play="onNarrationPlay"
  bind:error="onNarrationError"
/>
```

`src` 必须是组件可直接播放的 HTTP(S) 或本地文件地址。现有 `cloud://` 下载与缓存逻辑仍由负责人统一接入；不要把 `cloud://` 直接传给组件。

## 尚需真机验收

- iOS/Android 拖动和各档倍速实际能力；不支持的倍速需在接入层禁用。
- 切语种、换景点、前后台切换、播放结束、无效链接。
- 与景点详情页旧 `InnerAudioContext` 接入时，先移除旧实例，不能让两套播放器共存。
