# Smile Rain

> 微笑唤醒雨幕，大笑点燃双侧烟花。一个完全在浏览器本地运行的表情互动 AR 原型。

**在线体验：** https://ar-smile-rain.vercel.app

**源代码：** https://github.com/suki0dayo/ar-smile-rain

![Smile Rain 首屏](./public/screenshot.png)

## 核心功能

- 只有用户点击按钮后才请求前置摄像头权限，画面镜像并以 `cover` 方式显示。
- MediaPipe Face Landmarker 在浏览器本地识别单人脸 478 个关键点与表情 blendshape。
- `NEUTRAL / SMILE / LAUGH` 状态机带指数平滑、保持时间和迟滞，避免特效抖动。
- 微笑时单个 PixiJS `TilingSprite` 雨幕在 400ms 内渐入；大笑时雨幕淡出、闪光并触发一次烟花。
- 烟花固定从脸部左右两侧的安全区域炸开，粒子更小，并使用单张彗星贴图形成拖尾。
- Face Oval 轮廓生成实时旋转椭圆碰撞体；烟花亮点与椭圆发生 O(n) 可见反弹。
- 烟花粒子使用对象池和硬预算；雨幕始终只有一个显示对象，不随雨势增加粒子数。
- Worker 低频推理与高频渲染分离；Worker 不可用时进入 10 FPS 主线程兼容模式。
- 节能、均衡、高质量三种预设，以及雨势、烟花粒子数、帧率、DPR、灵敏度和碰撞轮廓设置。
- 页面进入后台后暂停采样、特效发射和渲染；卸载时释放摄像头、Worker 与 PixiJS。

## v1.1.0 视觉与碰撞更新

- 将逐粒子雨滴替换为 512×512 无缝透明雨幕贴图，雨势滑块改为 20%–100%。
- 新增 8×48 彗星贴图；烟花亮点约 3–6px、拖尾约 12–30px，不额外生成拖尾粒子。
- 检测 Face Oval，并在扩张后的脸部安全椭圆之外分别选择左、右爆点。
- 无人脸时使用稳定的双侧回退爆点；有人脸时给约 25% 的初速度偏向脸部，以保留碰撞可见度。
- 设置存储升级为 `smile-rain-performance-v2`；旧版雨滴数量会自动换算为雨势，旧键仍保留用于回滚。

详细实施方案见 [CHANGE_PLAN_RAIN_FIREWORK_COLLISION_V2.md](./CHANGE_PLAN_RAIN_FIREWORK_COLLISION_V2.md)。

## 技术架构

```mermaid
flowchart LR
  A[CameraService 720p] --> B[低分辨率帧采样]
  B --> C[FaceInferenceWorker]
  C --> D[ExpressionSmoother]
  D --> E[ExpressionStateMachine]
  C --> F[HeadColliderTracker]
  E --> G[TransitionController]
  G --> H[RainLayer 单显示对象]
  G --> I[FireworkEmitter]
  F --> J[FireworkPlacement]
  F --> K[EllipseCollisionSolver]
  I --> K
  H --> L[PixiJS Renderer]
  K --> L
  M[PerformanceGovernor] --> B
  M --> I
  M --> L
```

显示分支保持 30/45/60 FPS 的摄像头预览和特效；推理分支只传入 256/320px 的最新帧，并保证队列长度不超过 1。

## 本地运行

环境要求：Node.js 20.19 或更高版本。

```bash
npm install
npm run dev
```

摄像头 API 仅在 `localhost` 或 HTTPS 安全上下文中可用。其他命令：

```bash
npm test
npm run build
npm run preview
```

`postinstall` 会把固定版本的 MediaPipe WASM 复制到 `public/wasm`。人脸模型位于 `public/models/face_landmarker.task`，运行时不依赖第三方 CDN。

## 性能预设

| 参数 | 节能（默认） | 均衡 | 高质量 |
|---|---:|---:|---:|
| 表情识别 FPS | 12 | 15 | 20 |
| 特效目标 FPS | 30 | 45 | 60 |
| 推理输入边长 | 256px | 256px | 320px |
| Canvas DPR 上限 | 1 | 1.5 | 2 |
| 雨势强度 | 55% | 70% | 85% |
| 单次烟花粒子数 | 180 | 320 | 600 |

自动性能保护只缩减烟花粒子预算，并按需降低 DPR 或帧率；单层雨幕不参与粒子预算缩放，也不会修改用户保存的设置。

## 隐私与兼容性

摄像头画面、人脸关键点和表情结果只在当前设备内存中处理。项目没有后端，不上传、录制或保存照片、视频、生物特征或推理结果。

推荐使用当前稳定版桌面 Chrome/Edge、Android Chrome 或 iOS Safari。弱光、脸部遮挡、过大侧脸角度和多人同时入镜会降低识别稳定性。

## 测试与发布

自动化测试覆盖表情状态、烟花冷却、旋转椭圆碰撞、Face Oval 拟合、双侧爆点安全区、设置迁移、对象池上限和性能降级。完整的自动化与真机验收矩阵见 [TESTING.md](./TESTING.md)。

Vercel 使用 `vercel.json` 中的 Vite 构建配置，生产输出目录为 `dist`。正式发布后应在真实 HTTPS 地址重新测试摄像头授权与三档设备性能。

## 已知限制

- 仅识别一个人脸，不进行多人选择、声音笑声检测或人体分割。
- 不计算烟花粒子之间的碰撞；所有烟花粒子只与一个头部椭圆碰撞。
- 浏览器节能策略、设备温度与摄像头规格会影响实际帧率。
