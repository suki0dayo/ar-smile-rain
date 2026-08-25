# Smile Rain

> 微笑唤醒雨滴，大笑点燃烟花。一个完全在浏览器本机运行的表情互动 AR 原型。

**Live Demo：** https://ar-smile-rain.vercel.app  
**Source Code：** https://github.com/suki0dayo/ar-smile-rain

![Smile Rain 首屏](./public/screenshot.png)

## 核心功能

- 用户点击后才请求前置摄像头权限，预览画面镜像并全屏 `cover` 显示。
- MediaPipe Face Landmarker 在浏览器端识别单人脸、478 个关键点与表情 blendshape。
- `NEUTRAL / SMILE / LAUGH` 状态机使用指数平滑、保持时间与迟滞，避免效果抖动。
- 微笑时雨滴在 400ms 内渐入；进入大笑时雨势渐弱、闪光并仅触发一次烟花。
- 烟花粒子与实时头部旋转椭圆发生可见反弹，碰撞复杂度为 O(n)。
- PixiJS v8 `ParticleContainer`、对象池和硬预算限制避免运行时持续增长。
- Worker 低频推理与高频渲染分离；Worker 不可用时自动进入 10 FPS 主线程兼容模式。
- 节能、均衡、高质量三种预设，以及粒子数、帧率、DPR、灵敏度和碰撞轮廓设置。
- 最近两秒持续低帧率时自动降低有效粒子预算、DPR 或推理频率，不覆盖用户保存的偏好。
- 页面进入后台后暂停采样、粒子发射和渲染；卸载时停止摄像头并销毁 Worker/Pixi。

## 技术架构

```mermaid
flowchart LR
  A[CameraService 720p] --> B[低分辨率帧采样]
  B --> C[FaceInferenceWorker]
  C --> D[ExpressionSmoother]
  D --> E[ExpressionStateMachine]
  C --> F[HeadColliderTracker]
  E --> G[TransitionController]
  G --> H[RainEmitter]
  G --> I[FireworkEmitter]
  F --> J[EllipseCollisionSolver]
  I --> J
  H --> K[PixiJS Renderer]
  J --> K
  L[PerformanceGovernor] --> B
  L --> H
  L --> I
  L --> K
```

显示分支保持清晰的摄像头预览与 30/45/60 FPS 特效；推理分支只传入 256/320px 的最新帧，并保证队列长度不超过 1。

## 本地运行

环境要求：Node.js 20.19 或更高版本。

```bash
npm install
npm run dev
```

打开终端给出的本地地址。摄像头 API 在 `localhost` 或 HTTPS 安全上下文中可用。

其他命令：

```bash
npm test          # 运行自动化测试
npm run build     # 类型检查并生成 dist
npm run preview   # 本地预览生产构建
```

`postinstall` 会把 MediaPipe WASM 从固定版本依赖复制到 `public/wasm`；人脸模型已放在 `public/models/face_landmarker.task`，运行时不依赖第三方 CDN。

## 性能预设

| 参数 | 节能（默认） | 均衡 | 高质量 |
|---|---:|---:|---:|
| 表情识别 FPS | 12 | 15 | 20 |
| 特效目标 FPS | 30 | 45 | 60 |
| 推理输入边长 | 256 px | 256 px | 320 px |
| Canvas DPR 上限 | 1 | 1.5 | 2 |
| 最大雨滴数 | 120 | 220 | 350 |
| 单次烟花粒子数 | 180 | 320 | 600 |

用户设置只保存在当前浏览器的 `localStorage`。自动性能保护仅改变当次运行的有效预算。

## 摄像头与浏览器兼容

- 推荐：桌面 Chrome/Edge、Android Chrome、iOS Safari 的当前稳定版。
- 首次进入不会自动请求权限；只有点击“开启摄像头”后才调用 `getUserMedia()`。
- 权限拒绝、未发现设备、摄像头被占用与模型加载失败都有独立提示。
- iOS Safari 或不支持 Worker 图像传输的环境会尝试主线程兼容模式。
- 正式部署必须使用 HTTPS；Vercel 默认提供 HTTPS。

## 隐私

摄像头画面、面部关键点与表情结果仅在当前设备内存中处理。本项目没有后端，不会上传、录制或保存照片、视频、生物特征或推理结果。

## 测试

自动化测试覆盖状态阈值与迟滞、保持时间、`LAUGH` 上升沿、1200ms 烟花冷却、旋转椭圆内外判断、速度反射、粒子池硬上限与性能降级。详细的自动化结果和真机矩阵见 [TESTING.md](./TESTING.md)。

## Vercel 部署

1. 将仓库发布为 GitHub Public repository。
2. 在 Vercel 选择 **New Project** 并导入仓库。
3. Framework Preset 选择 **Vite**。
4. Build Command 使用 `npm run build`。
5. Output Directory 使用 `dist`。
6. 部署后在真实 HTTPS 地址重新测试摄像头，并把 Production URL 更新到 README 顶部。

仓库中的 `vercel.json` 已包含构建与输出目录配置。

## 已知限制

- 仅识别一个人脸，不做多人选择、语音笑声检测或人体分割。
- 弱光、脸部遮挡、侧脸角度过大和多人同时入镜会降低识别稳定性。
- 不计算粒子之间的碰撞；所有烟花粒子只与一个头部椭圆碰撞。
- 浏览器节能策略、设备温度和摄像头规格会影响实际帧率。

## Vibecoding 复盘

最大风险是让同步推理与粒子物理共用渲染循环，并在每帧大笑时重复创建烟花。实现采用低频 Worker、状态上升沿触发、对象池和硬上限，保证推理不排队、烟花不失控，并保留主线程兼容回退。
