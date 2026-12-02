# 自定义Hook

<cite>
**本文引用的文件**
- [useInView.ts](file://src/hooks/useInView.ts)
- [useSpeech.ts](file://src/hooks/useSpeech.ts)
- [AnimationArea.tsx](file://src/components/ui/AnimationArea.tsx)
- [SpeakingIndicator.tsx](file://src/components/ui/SpeakingIndicator.tsx)
- [ProcessDetailPage.tsx](file://src/components/layout/ProcessDetailPage.tsx)
- [generate-narration-audio.py](file://scripts/generate-narration-audio.py)
- [types.ts](file://src/data/types.ts)
</cite>

## 更新摘要
**变更内容**
- useSpeech Hook完全重构：从浏览器TTS语音合成改为预录制MP3音频播放
- 简化API接口：仅保留speak(audioUrl, onEnd)和stop()方法
- 移除复杂的语音选择算法和本地存储偏好管理
- 新增音频生成脚本支持批量生成讲解音频
- 更新组件集成方式，使用getNarrationAudioUrl函数获取音频URL

## 目录
1. [简介](#简介)
2. [项目结构](#项目结构)
3. [核心组件](#核心组件)
4. [架构总览](#架构总览)
5. [详细组件分析](#详细组件分析)
6. [依赖关系分析](#依赖关系分析)
7. [性能考量](#性能考量)
8. [故障排查指南](#故障排查指南)
9. [结论](#结论)
10. [附录：开发指导与最佳实践](#附录开发指导与最佳实践)

## 简介
本项目提供了两个关键的自定义Hook：
- useInView：基于 Intersection Observer API 的视口可见性检测与懒加载控制，用于在元素进入视口时才渲染昂贵的动画组件，提升首屏性能与用户体验。
- useSpeech：**已重构**封装预录制MP3音频播放功能，提供简化的播放/停止接口，替代了之前的浏览器TTS语音合成功能，提供更稳定、高质量的中文语音讲解体验。

这两个Hook分别服务于"性能优化"和"可访问性增强"的目标，通过解耦逻辑与UI，实现跨组件的高复用与一致体验。

## 项目结构
与Hook直接相关的核心目录与文件如下：
- hooks：存放自定义Hook（useInView、useSpeech）
- components/ui：通用UI组件（AnimationArea、SpeakingIndicator）
- components/layout：页面级组件（ProcessDetailPage）
- scripts：音频生成工具脚本
- data：类型定义与数据加载入口（types）

```mermaid
graph TB
subgraph "应用入口"
A["ProcessDetailPage.tsx"]
end
subgraph "Hook层"
H1["useInView.ts"]
H2["useSpeech.ts"]
end
subgraph "UI组件"
C["AnimationArea.tsx"]
D["SpeakingIndicator.tsx"]
end
subgraph "音频资源"
E["public/narration/*.mp3"]
F["generate-narration-audio.py"]
end
subgraph "数据类型"
G["types.ts"]
end
A --> C
A --> H2
C --> H1
C --> D
H2 --> E
F --> E
G --> A
```

**图表来源**
- [ProcessDetailPage.tsx:1-200](file://src/components/layout/ProcessDetailPage.tsx#L1-L200)
- [useInView.ts:1-32](file://src/hooks/useInView.ts#L1-L32)
- [useSpeech.ts:1-42](file://src/hooks/useSpeech.ts#L1-L42)
- [AnimationArea.tsx:1-29](file://src/components/ui/AnimationArea.tsx#L1-L29)
- [SpeakingIndicator.tsx:1-27](file://src/components/ui/SpeakingIndicator.tsx#L1-L27)
- [generate-narration-audio.py:1-69](file://scripts/generate-narration-audio.py#L1-L69)
- [types.ts:1-33](file://src/data/types.ts#L1-L33)

## 核心组件
- useInView：返回 ref 与 isInView 状态，结合 Intersection Observer 实现懒加载与节流渲染；支持阈值与根边距配置。
- **useSpeech（已重构）**：提供 speak(audioUrl, onEnd) 和 stop() 两个核心方法；内部使用原生 HTML AudioElement 播放预录制的MP3音频文件，不再依赖浏览器TTS API。

**章节来源**
- [useInView.ts:1-32](file://src/hooks/useInView.ts#L1-L32)
- [useSpeech.ts:1-42](file://src/hooks/useSpeech.ts#L1-L42)

## 架构总览
下图展示了重构后的Hook与组件之间的交互关系及数据流向。

```mermaid
sequenceDiagram
participant UI as "ProcessDetailPage.tsx"
participant Hook as "useSpeech.ts"
participant Audio as "HTML AudioElement"
participant File as "MP3文件"
participant Ind as "SpeakingIndicator.tsx"
UI->>Hook : speak(getNarrationAudioUrl(step.id), onEnd)
Hook->>Audio : new Audio(audioUrl)
Audio->>File : 加载 /narration/{id}.mp3
Audio-->>Hook : play() 播放音频
Hook-->>UI : onEnd回调触发
UI->>Ind : 当 isSpeaking 为真时渲染指示器
UI->>Hook : stop() 停止播放
Hook->>Audio : pause(), currentTime = 0
```

**图表来源**
- [ProcessDetailPage.tsx:82-91](file://src/components/layout/ProcessDetailPage.tsx#L82-L91)
- [useSpeech.ts:23-38](file://src/hooks/useSpeech.ts#L23-L38)
- [SpeakingIndicator.tsx:1-27](file://src/components/ui/SpeakingIndicator.tsx#L1-L27)

## 详细组件分析

### useInView Hook 分析
- 设计模式与复用策略
  - 基于 Hook 的状态与副作用封装，将 DOM 观察逻辑与组件渲染解耦，便于在多个组件中复用。
  - 通过 ref 暴露被观察元素，返回 isInView 控制是否渲染昂贵内容，实现"懒加载"。
- 参数配置
  - threshold：交叉比例阈值，默认 0.1，越小越容易触发。
  - rootMargin：根边距，默认 '0px'，可提前或延后触发。
- 返回值结构
  - ref：指向被观察的 HTML 元素。
  - isInView：布尔值，表示元素是否进入视口。
- 生命周期管理
  - 在 useEffect 中创建 IntersectionObserver 并 observe，组件卸载时 disconnect，避免内存泄漏。
- 使用场景
  - 在长列表或复杂SVG动画区域仅在可见时渲染，减少初始渲染压力。
- 性能影响
  - 降低不必要的昂贵计算与DOM节点创建，改善滚动流畅度。

```mermaid
flowchart TD
Start(["调用 useInView(options)"]) --> Init["初始化 ref 与 isInView 状态"]
Init --> Effect["useEffect 创建 IntersectionObserver"]
Effect --> Observe["observer.observe(ref.current)"]
Observe --> Entry{"回调 entry.isIntersecting ?"}
Entry --> |是| SetTrue["setIsInView(true)"]
Entry --> |否| SetFalse["setIsInView(false)"]
SetTrue --> Render["上层根据 isInView 渲染/不渲染动画"]
SetFalse --> Render
Render --> Cleanup["组件卸载时 disconnect()"]
Cleanup --> End(["结束"])
```

**图表来源**
- [useInView.ts:15-28](file://src/hooks/useInView.ts#L15-L28)

**章节来源**
- [useInView.ts:1-32](file://src/hooks/useInView.ts#L1-L32)

### useSpeech Hook 分析（已重构）
- **重大变更**：从浏览器TTS语音合成完全迁移到预录制MP3音频播放
- 设计模式与复用策略
  - 简化为纯音频播放控制器，专注于HTML AudioElement的生命周期管理。
  - 提供统一的播放/停止接口，隐藏底层音频处理的复杂性。
- **新API设计**
  - speak(audioUrl, onEnd)：播放指定音频URL，支持完成回调
  - stop()：立即停止播放并清理资源
  - getNarrationAudioUrl(stepId)：生成标准音频文件路径
- **音频资源管理**
  - 使用 useRef 缓存当前音频实例，避免重复创建
  - 自动处理音频错误和完成事件
  - 支持并发播放控制，新播放会自动停止旧音频
- **与组件的集成**
  - ProcessDetailPage 通过 handleSpeak 函数管理播放状态
  - SpeakingIndicator 提供视觉反馈，显示"语音讲解中..."状态
  - 音频文件遵循统一命名规范：/narration/{stepId}.mp3

```mermaid
sequenceDiagram
participant Comp as "ProcessDetailPage"
participant Hook as "useSpeech"
participant Audio as "HTML AudioElement"
participant FS as "文件系统"
Comp->>Hook : speak('/narration/silicon-purification.mp3', onEnd)
Hook->>Audio : new Audio(url)
Audio->>FS : 加载MP3文件
Audio-->>Hook : play() 开始播放
Hook-->>Comp : onEnd 回调触发
Comp->>Hook : stop()
Hook->>Audio : pause(), currentTime=0
```

**图表来源**
- [useSpeech.ts:23-38](file://src/hooks/useSpeech.ts#L23-L38)
- [ProcessDetailPage.tsx:82-91](file://src/components/layout/ProcessDetailPage.tsx#L82-L91)

**章节来源**
- [useSpeech.ts:1-42](file://src/hooks/useSpeech.ts#L1-L42)
- [ProcessDetailPage.tsx:1-200](file://src/components/layout/ProcessDetailPage.tsx#L1-L200)
- [SpeakingIndicator.tsx:1-27](file://src/components/ui/SpeakingIndicator.tsx#L1-L27)

### 音频生成与管理
- **音频生成脚本**：scripts/generate-narration-audio.py
  - 使用 Microsoft Edge TTS 服务生成高质量中文语音
  - 从 src/data/steps/*.ts 中的 narration 字段提取文本
  - 输出到 public/narration/ 目录，文件名与步骤ID对应
  - 支持后续替换为真人配音文件
- **音频文件结构**：public/narration/{stepId}.mp3
  - 每个工艺步骤对应一个MP3文件
  - 文件命名与数据模型中的 id 字段保持一致
  - 可通过Python脚本批量生成或手动替换

**章节来源**
- [generate-narration-audio.py:1-69](file://scripts/generate-narration-audio.py#L1-L69)

### 组件集成与使用场景
- **ProcessDetailPage**
  - 使用 useSpeech Hook 管理音频播放状态
  - 通过 getNarrationAudioUrl 生成音频URL
  - 提供播放/停止按钮，切换 isSpeaking 状态
- **AnimationArea**
  - 通过 useInView 控制动画组件的懒加载
  - 接收 isSpeaking 状态，显示 SpeakingIndicator
- **SpeakingIndicator**
  - 渲染脉冲动画条形，模拟"语音中"视觉效果
  - 提供无障碍友好的状态提示

```mermaid
graph LR
PDP["ProcessDetailPage.tsx"] --> US["useSpeech.ts"]
PDP --> AA["AnimationArea.tsx"]
AA --> UIV["useInView.ts"]
AA --> SI["SpeakingIndicator.tsx"]
US --> MP3["/narration/*.mp3"]
SI --> PDP
```

**图表来源**
- [ProcessDetailPage.tsx:82-91](file://src/components/layout/ProcessDetailPage.tsx#L82-L91)
- [AnimationArea.tsx:11-28](file://src/components/ui/AnimationArea.tsx#L11-L28)
- [useSpeech.ts:23-38](file://src/hooks/useSpeech.ts#L23-L38)

**章节来源**
- [ProcessDetailPage.tsx:1-200](file://src/components/layout/ProcessDetailPage.tsx#L1-L200)
- [AnimationArea.tsx:1-29](file://src/components/ui/AnimationArea.tsx#L1-L29)
- [SpeakingIndicator.tsx:1-27](file://src/components/ui/SpeakingIndicator.tsx#L1-L27)

## 依赖关系分析
- useInView 依赖浏览器原生 IntersectionObserver，无外部依赖。
- **useSpeech（已重构）** 依赖原生 HTML AudioElement 和文件系统，不再依赖 Web Speech API。
- ProcessDetailPage 依赖 useSpeech 和 AnimationArea，管理完整的用户交互流程。
- 音频资源通过 Python 脚本生成，遵循标准化的文件命名约定。

```mermaid
graph TB
UIV["useInView.ts"] --> |观察| DOM["HTML 元素"]
USP["useSpeech.ts"] --> |播放| AUDIO["HTML AudioElement"]
AUDIO --> |加载| MP3["/narration/*.mp3"]
PDP["ProcessDetailPage.tsx"] --> USP
PDP --> AA["AnimationArea.tsx"]
AA --> UIV
AA --> SI["SpeakingIndicator.tsx"]
GEN["generate-narration-audio.py"] --> MP3
```

**图表来源**
- [useInView.ts:19-27](file://src/hooks/useInView.ts#L19-L27)
- [useSpeech.ts:26-37](file://src/hooks/useSpeech.ts#L26-L37)
- [ProcessDetailPage.tsx:82-91](file://src/components/layout/ProcessDetailPage.tsx#L82-L91)
- [generate-narration-audio.py:44-48](file://scripts/generate-narration-audio.py#L44-L48)

**章节来源**
- [useInView.ts:1-32](file://src/hooks/useInView.ts#L1-L32)
- [useSpeech.ts:1-42](file://src/hooks/useSpeech.ts#L1-L42)
- [ProcessDetailPage.tsx:1-200](file://src/components/layout/ProcessDetailPage.tsx#L1-L200)

## 性能考量
- useInView
  - 通过阈值与根边距微调触发时机，避免过早/过晚渲染造成抖动或浪费。
  - 卸载时断开观察器，防止内存泄漏与后台持续计算。
- **useSpeech（已重构）**
  - 使用原生 HTML AudioElement，比Web Speech API更轻量且兼容性更好。
  - 预录制音频文件避免了实时语音合成的计算开销。
  - 音频文件缓存由浏览器自动处理，首次加载后可快速重复播放。
  - 简单的状态管理减少了不必要的重渲染。
- 组件层面
  - AnimationArea 仅在 isInView 为真时渲染动画组件，显著降低初始渲染成本。
  - SpeakingIndicator 使用 useMemo 生成固定高度序列，避免每次渲染都重新计算。

**章节来源**
- [useInView.ts:15-28](file://src/hooks/useInView.ts#L15-L28)
- [useSpeech.ts:23-38](file://src/hooks/useSpeech.ts#L23-L38)
- [AnimationArea.tsx:12-22](file://src/components/ui/AnimationArea.tsx#L12-L22)
- [SpeakingIndicator.tsx:4-7](file://src/components/ui/SpeakingIndicator.tsx#L4-L7)

## 故障排查指南
- **音频无法播放**
  - 确认音频文件存在于 public/narration/ 目录下，文件名与步骤ID匹配。
  - 检查浏览器是否允许自动播放音频（可能需要用户交互）。
  - 验证音频文件格式是否为标准的MP3格式。
- **音频质量不佳**
  - 使用 generate-narration-audio.py 脚本重新生成音频文件。
  - 可替换为更高品质的录音文件，保持相同文件名即可。
- **动画不出现**
  - 检查 useInView 的阈值与根边距设置是否过于严格。
  - 确保传入的 ref 正确绑定到真实DOM元素。
- **停止无效**
  - 调用 stop() 后需确保没有新的 speak() 在短时间内再次触发。
  - 检查是否有未清理的事件监听器。

**章节来源**
- [useSpeech.ts:34-37](file://src/hooks/useSpeech.ts#L34-L37)
- [generate-narration-audio.py:44-48](file://scripts/generate-narration-audio.py#L44-L48)
- [useInView.ts:15-28](file://src/hooks/useInView.ts#L15-L28)

## 结论
本项目通过 useInView 与重构后的 useSpeech 两个自定义Hook，实现了"性能优先"的懒加载与"质量可靠"的预录制音频讲解。useSpeech Hook的重构移除了对浏览器TTS API的依赖，转而使用稳定的HTML AudioElement播放预录制音频，提供了更一致的用户体验和更好的性能表现。建议在新功能开发中遵循本文档的模式与最佳实践，确保一致性与可维护性。

## 附录：开发指导与最佳实践
- **设计模式**
  - 将平台API（如 IntersectionObserver、HTML AudioElement）封装为Hook，暴露稳定、简洁的接口。
  - 使用 useRef 缓存昂贵对象（如音频实例），避免重复创建。
  - 在 useEffect 中注册/清理副作用，确保组件卸载时释放资源。
- **参数与返回值**
  - useInView：options 包含 threshold 与 rootMargin；返回 ref 与 isInView。
  - **useSpeech（已重构）**：返回 speak(audioUrl, onEnd) 和 stop()；内部处理音频生命周期管理。
- **音频管理最佳实践**
  - 使用 getNarrationAudioUrl 函数生成标准音频URL，确保文件命名一致性。
  - 通过 Python 脚本批量生成音频文件，便于维护和更新。
  - 支持后续替换为真人配音，无需修改前端代码。
- **使用场景**
  - 在需要高质量语音讲解的场景中，优先使用预录制音频而非实时TTS。
  - 对于长列表、复杂动画等场景，配合 useInView 实现懒加载策略。
- **性能与内存**
  - 避免在高频渲染路径中进行昂贵操作；将计算移至 useCallback/useMemo。
  - 及时断开观察器与清理音频资源，防止内存泄漏。
- **无障碍与可访问性**
  - 为语音状态提供可视反馈（如 SpeakingIndicator），并保持文案简洁明确。
  - 为音频功能提供明确的播放/停止控制，尊重用户偏好。
- **开发建议**
  - 为Hook编写清晰的注释与类型定义，便于团队协作。
  - 在组件中通过 props 明确传递 isSpeaking、animationKey 等关键状态，保证Hook与UI解耦。
  - 对外暴露的Hook尽量只做"状态与副作用"，不直接渲染UI，保持职责单一。