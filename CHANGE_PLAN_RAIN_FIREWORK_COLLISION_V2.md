# Smile Rain 雨幕、烟花与碰撞体优化计划

> 文档状态：待确认，尚未实施  
> 计划版本：v1.1.0  
> 当前生产地址：https://ar-smile-rain.vercel.app  
> 当前源码地址：https://github.com/suki0dayo/ar-smile-rain

## 1. 目标与范围

本轮修改解决三个相互关联的问题：

1. 将大量独立雨滴改为一张全屏无缝雨幕贴图，降低 CPU 更新、对象池和绘制开销，同时提升雨滴可见度。
2. 缩小烟花亮点，并通过速度对齐的彗星贴图实现拖尾，不额外创建历史轨迹粒子。
3. 使用实时脸部轮廓生成更紧凑的碰撞椭圆，并让烟花始终在脸部左右安全区域爆炸，避免在下巴正下方提前碰撞。

本轮不增加后端、音频识别、粒子间碰撞、多人识别或通用物理引擎。

## 2. 已确认的现状与根因

### 2.1 雨滴

当前 `RainEmitter`：

- 使用最多 500 个独立 `Particle`。
- 每帧遍历活动雨滴，更新速度、位置和回收状态。
- 使用运行时生成的 `8×32` 细线纹理。
- 节能模式下雨滴宽度、透明度与 Canvas DPR 都较低，因此在摄像头画面上不够明显。

雨滴本身没有参与碰撞，所以可以安全替换成单个全屏雨幕层。

### 2.2 烟花

当前烟花使用 `32×32` 径向光斑，缩放范围为 `0.32–1.04`，最大视觉尺寸可接近 33px。烟花容器的旋转属性还是静态的，因此无法根据速度方向表现拖尾。

### 2.3 爆点与碰撞体

当前爆点存在以下问题：

- 爆点数量随机为 1 或 2。
- 单爆点可以出现在屏幕中央 `25%–75%` 的水平范围。
- 爆点高度位于屏幕 `58%–78%`，容易落在脸部正下方。
- 爆点生成不读取实时 `HeadCollider`，无法避开脸部。

当前碰撞体使用全部 478 个关键点的屏幕轴对齐包围盒，再设置：

```text
radiusX = 人脸包围盒宽度 × 0.55
radiusY = 人脸包围盒高度 × 0.62
```

其中纵向边界会显著延伸到下巴以下，是烟花在脸下方提前反弹的另一项原因。

## 3. 目标架构

```mermaid
flowchart LR
  A[ExpressionStateMachine] --> B[TransitionController]
  B --> C[RainLayer / 单个 TilingSprite]
  B --> D[FireworkPlacement]
  E[Face Oval Landmarks] --> F[HeadColliderTracker]
  F --> D
  D --> G[左右双爆点]
  G --> H[FireworkEmitter / 彗星粒子]
  F --> I[EllipseCollisionSolver]
  H --> I
  C --> J[PixiJS Renderer]
  I --> J
```

雨幕从 O(雨滴数量) 的 CPU 更新改为 O(1)；烟花仍保持 O(烟花粒子数量) 的单碰撞体检测。

## 4. 详细修改方案

### 4.1 单层全屏雨幕

#### 资源

新增一张仓库内透明 PNG：

```text
public/textures/rain-sheet.png
```

贴图规格：

- 尺寸：`512×512px`。
- 必须上下、左右无缝平铺。
- 预先包含约 40–60 条雨丝。
- 雨丝长度约 `22–46px`，宽度约 `2–3px`。
- 混合不同亮度、长度与少量横向偏移，避免明显重复图案。
- 蓝白色亮芯加透明渐隐尾部，不使用远程素材。

#### 渲染实现

用 `RainLayer` 替代 `RainEmitter`：

- 内部只创建一个 PixiJS `TilingSprite`。
- `resize()` 时让雨幕始终覆盖整个 Pixi Canvas。
- 每次效果更新只修改 `tilePosition.x`、`tilePosition.y` 和 `alpha`。
- 纵向滚动速度目标值为 `780px/s`。
- 横向风速目标值为 `28px/s`。
- 使用基于秒的增量，确保 30/45/60 FPS 下速度一致。
- 页面不可见或摄像头未启动时停止滚动和显示。
- 不创建雨滴数组、不使用雨滴对象池、不运行逐雨滴循环。

#### 雨势控制

`TransitionController` 继续输出 `0–1` 的 `rainIntensity`，保留：

- 微笑时 400ms 渐入。
- 大笑时 500ms 渐出。
- 回到微笑时 500ms 恢复。
- 回到中性时停止并渐隐。

高级设置中的“雨滴数量”改名为“雨势强度”，范围改为 `20%–100%`。它控制雨幕最大透明度和小幅速度系数，不再代表真实粒子数。

建议预设：

| 预设 | 雨势强度 | 最大透明度 | 速度系数 |
|---|---:|---:|---:|
| 节能 | 55% | 0.55 | 0.90 |
| 均衡 | 70% | 0.65 | 1.00 |
| 高质量 | 85% | 0.75 | 1.08 |

三个预设仍然只使用一个 `TilingSprite`，雨势差异不会增加绘制对象数量。

### 4.2 小尺寸烟花与单粒子拖尾

#### 资源

新增：

```text
public/textures/firework-comet.png
```

贴图规格：

- 尺寸建议为 `8×48px`。
- 亮点位于贴图底部，向上形成透明渐隐尾部。
- 亮点直径约 5–7 个贴图像素。
- 使用白色透明纹理，由 Pixi `tint` 继续生成金、粉、青三种颜色。

#### 粒子表现

- Particle 锚点改为 `anchorX = 0.5`、`anchorY = 1`，使粒子坐标代表彗星亮点而非贴图中心。
- `ParticleContainer.dynamicProperties.rotation` 改为 `true`。
- 每帧根据当前速度更新：

```text
rotation = atan2(vy, vx) - π / 2
```

- 碰撞发生后速度已经反射，下一次显示更新会自动让拖尾跟随新方向。
- 亮点视觉直径目标为 `3–6px`。
- 拖尾长度目标为 `12–30px`，根据粒子速度轻微伸缩。
- 继续使用加色混合与现有寿命衰减。
- 只有亮点坐标参与椭圆碰撞，拖尾不参与碰撞。
- 不增加额外的轨迹粒子池，因此烟花粒子预算保持不变。

### 4.3 脸部左右双爆点

新增一个纯计算模块 `FireworkPlacement`，将爆点计算从 `FireworkEmitter` 中分离，便于确定性测试。

#### 有脸时

- 每次固定创建两个爆点，分别位于实时脸部左侧和右侧。
- 以碰撞椭圆为基础生成扩大禁入区：

```text
safeRadiusX = radiusX × 1.45 + 24px
safeRadiusY = radiusY × 1.35 + 24px
```

- 候选爆点必须满足扩大椭圆外部条件。
- 左侧爆点限制在脸部左边界之外，并约束在屏幕 `10%–40%` 区域。
- 右侧爆点限制在脸部右边界之外，并约束在屏幕 `60%–90%` 区域。
- 爆点高度围绕脸部中心上下随机约 `±10%` 屏幕高度，并限制在屏幕 `32%–72%`。
- 两侧高度加入轻微错位，避免完全镜像的机械感。
- 每侧最多进行 8 次候选采样；仍无合法位置时回退到屏幕安全边缘。

#### 无脸时

回退到固定双爆点：

```text
left  = (0.24 × width, 0.64 × height)
right = (0.76 × width, 0.61 × height)
```

#### 粒子方向

- 每个爆点分配总粒子数的一半。
- 保留基本圆形爆炸。
- 将初始方向以约 25% 权重轻微偏向脸部中心，让一部分粒子更稳定地撞击脸部左右边界。
- 偏置只在脸部可见时使用；无脸时保持标准径向分布。

### 4.4 使用 Face Oval 生成紧凑碰撞体

`HeadColliderTracker` 改为只读取 MediaPipe face oval 外轮廓索引，不再使用全部 478 个点计算范围。

计算步骤：

1. 映射 face oval 点到镜像后的屏幕坐标。
2. 使用眼角点 33 和 263 计算旋转角。
3. 先把轮廓点旋转到眼睛对齐的局部坐标。
4. 在局部坐标计算最小/最大范围，避免倾斜脸部导致屏幕轴对齐包围盒膨胀。
5. 将局部椭圆中心重新旋转回屏幕坐标。
6. 使用以下目标比例：

```text
radiusX = 轮廓局部宽度 × 0.52
radiusY = 轮廓局部高度 × 0.54
centerY = 局部中心向上移动轮廓高度的 2%
```

预期结果：

- 左右边界只比真实脸部轮廓多约 2%。
- 下方边界只略微超过下巴，不再延伸过多。
- 上方为额头保留约 5%–6% 的空间。
- 继续使用当前 `0.25` EMA 平滑中心、半径与旋转角。
- 继续保留调试碰撞轮廓开关，以便真机校准。

`EllipseCollisionSolver` 的局部坐标、梯度法线和速度反射公式保持不变；本轮主要修正碰撞体来源和尺寸。

### 4.5 设置数据迁移

`PerformanceSettings` 中：

```text
删除 maxRainParticles
新增 rainIntensity: number
```

范围为 `20–100`。

本地存储 key 从：

```text
smile-rain-performance-v1
```

升级为：

```text
smile-rain-performance-v2
```

首次读取时，如果只存在 v1 设置，则执行一次迁移：

```text
rainIntensity = clamp(round(20 + (maxRainParticles - 50) / 450 × 80), 20, 100)
```

迁移不会清除用户的帧率、DPR、灵敏度、烟花粒子数和自动性能保护设置。

自动性能保护不再尝试减少雨滴数量；雨幕已经是单显示对象。`budgetScale` 只影响烟花粒子预算，后续降级仍然降低 DPR 和推理 FPS。

## 5. 需要修改的具体文件

### 5.1 新增文件

| 文件 | 内容 |
|---|---|
| `public/textures/rain-sheet.png` | 512×512 无缝透明雨幕贴图 |
| `public/textures/firework-comet.png` | 8×48 白色透明彗星拖尾贴图 |
| `src/effects/RainLayer.ts` | 单个 `TilingSprite` 的创建、尺寸更新、滚动和透明度控制 |
| `src/effects/FireworkPlacement.ts` | 脸部左右双爆点、安全椭圆排除和无脸回退算法 |
| `tests/firework-placement.test.ts` | 左右分布、禁入区、窄屏回退和无脸回退测试 |
| `tests/head-collider-tracker.test.ts` | face oval、旋转映射、纵向边界和 EMA 测试 |

### 5.2 删除文件

| 文件 | 原因 |
|---|---|
| `src/effects/RainEmitter.ts` | 独立雨滴粒子系统由单个全屏 `RainLayer` 替代 |

### 5.3 修改文件

| 文件 | 具体修改 |
|---|---|
| `src/render/EffectsRenderer.ts` | 使用 Pixi `Assets` 加载两张本地贴图；接入 `RainLayer`；删除运行时 `createRainTexture()` 和 `createSparkTexture()`；将 collider 传给烟花 burst；resize 时调整雨幕尺寸 |
| `src/effects/FireworkEmitter.ts` | 使用彗星贴图、尾端锚点、动态旋转和小尺寸缩放；调用 `FireworkPlacement`；双爆点分配；面向脸部的轻微速度偏置 |
| `src/tracking/HeadColliderTracker.ts` | 仅选取 face oval；先旋转到眼睛对齐坐标再计算范围；应用 0.52/0.54 半径与 -2% 中心偏移 |
| `src/config.ts` | 替换雨粒子上下限与发射率配置；增加雨幕速度/透明度、彗星尺寸、爆点禁入区和碰撞体比例配置；预设改为雨势强度 |
| `src/types.ts` | `PerformanceSettings.maxRainParticles` 改为 `rainIntensity`；必要时新增 `BurstCenter` 类型 |
| `src/ui/ControlPanel.ts` | 修改雨势设置绑定；增加 v1→v2 localStorage 迁移；同步百分比输出 |
| `index.html` | “雨滴数量”改为“雨势强度”；range 改为 20–100，输出增加 `%` |
| `src/performance/PerformanceGovernor.ts` | 明确 `budgetScale` 只缩放烟花预算；保持 DPR/帧率降级流程 |
| `tests/ellipse-collision.test.ts` | 增加彗星亮点在旋转椭圆边界反射、边界外分离的回归用例 |
| `tests/particle-budget.test.ts` | 去除对雨粒子预算语义的描述；确认雨幕不受粒子池预算影响，烟花池仍有硬上限 |
| `README.md` | 更新功能、架构图、性能预设、雨幕实现和碰撞说明 |
| `TESTING.md` | 增加雨幕单层、拖尾方向、双爆点和真实脸部边界的验收矩阵 |
| `package.json` | 版本从 1.0.0 更新到 1.1.0 |
| `package-lock.json` | 同步项目版本；不计划增加运行时依赖 |
| `public/screenshot.png` | 完成视觉验收后，视效果决定是否更新为能体现新雨幕/烟花的截图 |

### 5.4 预期无需修改的文件

| 文件 | 原因 |
|---|---|
| `src/effects/TransitionController.ts` | 现有 `rainIntensity` 渐变和烟花上升沿触发逻辑可直接复用 |
| `src/effects/ParticlePool.ts` | 继续供烟花粒子使用 |
| `src/physics/EllipseCollisionSolver.ts` | 碰撞数学公式正确，本轮只调整碰撞体尺寸与来源 |
| `src/face/*`、`src/workers/face.worker.ts` | Worker 返回的 478 个关键点已包含所需 face oval 点，无需改变推理协议 |
| `src/camera/CameraService.ts` | 摄像头流程不受影响 |
| `vercel.json` | 构建与输出目录不变 |

如果实现过程中类型或测试证明上述“无需修改”文件存在必要调整，必须在提交说明中单独列出原因，不能顺带扩大修改范围。

## 6. 实施顺序

### 阶段 0：建立基线

1. 确认 `main` 与远程同步且工作区干净。
2. 新建分支 `feat/rain-firework-collision-v2`。
3. 运行现有 `npm test` 和 `npm run build`，保存基线结果。

### 阶段 1：雨幕替换

1. 准备并检查无缝雨幕 PNG。
2. 新建 `RainLayer.ts`。
3. 在 `EffectsRenderer` 接入 `TilingSprite`。
4. 删除 `RainEmitter.ts` 和雨滴粒子预算计算。
5. 先验证 NEUTRAL/SMILE/LAUGH 的渐入渐出，再进入烟花修改。

### 阶段 2：碰撞体修正

1. 在 `HeadColliderTracker` 加入 face oval 索引。
2. 实现旋转局部坐标范围计算。
3. 调整椭圆比例与垂直偏移。
4. 使用调试轮廓在正脸、倾斜和左右移动时验证边界。
5. 补齐自动化测试。

### 阶段 3：爆点与烟花外观

1. 新建并测试 `FireworkPlacement`。
2. 固定脸部可见时的左右双爆点。
3. 接入禁入区与窄屏回退。
4. 换用彗星贴图、尾端锚点和动态旋转。
5. 调整亮点、拖尾、速度偏置与寿命。
6. 检查反弹后拖尾方向是否立即跟随速度。

### 阶段 4：设置与迁移

1. 更新类型、预设和 HTML 控件。
2. 实现 v1→v2 设置迁移。
3. 验证旧用户设置不会导致 `NaN`、越界或启动失败。
4. 更新性能保护的预算语义。

### 阶段 5：完整验证

1. 运行全部单元测试。
2. 运行 `npm run build`。
3. 桌面 Chrome/Edge 本地测试。
4. 使用移动视口检查 390×844 和横屏布局。
5. 在真实摄像头下测试正脸、倾斜、左右移动和快速大笑。
6. 连续运行五分钟，观察帧率、粒子数量和内存是否稳定。
7. 在隔离副本中运行 `npm ci && npm test && npm run build`。

### 阶段 6：文档与版本

1. 更新 README 功能说明、架构图和预设表。
2. 更新 TESTING 真机矩阵。
3. 将项目版本升级到 `1.1.0`。
4. 必要时替换 README 截图。
5. 确认不存在远程图片和未跟踪资源。

### 阶段 7：提交与发布

1. 提交功能分支，建议提交拆分为：
   - `refactor: replace rain particles with tiled rain layer`
   - `feat: add comet trails and face-aware burst placement`
   - `fix: tighten face oval collision bounds`
   - `test: cover burst placement and collider tracking`
   - `docs: document effect rendering v1.1`
2. 推送功能分支并检查 GitHub 文件、PNG 和测试内容。
3. 合并到 `main` 后再次执行生产构建。
4. 因当前 Vercel 未连接 GitHub 自动部署，使用已登录 CLI 执行生产部署。
5. 确认别名仍为 `https://ar-smile-rain.vercel.app`。
6. 验证以下资源全部返回 HTTP 200：
   - `/`
   - `/models/face_landmarker.task`
   - `/wasm/vision_wasm_internal.wasm`
   - `/textures/rain-sheet.png`
   - `/textures/firework-comet.png`
7. 在生产 HTTPS 页面重新测试摄像头权限和实际表情效果。
8. 打标签 `v1.1.0` 并推送。
9. 重新生成本地 `ar-smile-rain-source.zip`。

## 7. 自动化测试要求

必须新增或保持以下测试：

- 脸部可见时始终返回两个爆点。
- 两个爆点分别位于脸部左侧和右侧。
- 爆点不进入扩大后的脸部禁入椭圆。
- 脸部靠近屏幕边缘时仍能得到屏幕内合法位置。
- 无脸时使用稳定的左右回退位置。
- face oval 旋转后生成的碰撞体中心和角度正确。
- 碰撞体下边界不超过下巴轮廓约定范围。
- EMA 平滑不会因角度跨越 `±π` 发生跳变。
- 彗星亮点进入椭圆时速度反射到外部。
- 烟花粒子池仍不超过 800 的硬上限。
- 1200ms 烟花冷却和 LAUGH 上升沿规则保持不变。
- 雨幕更新不创建粒子对象，不依赖雨滴数组。

## 8. 手工视觉验收标准

### 雨幕

- 节能模式中雨滴在普通室内摄像头背景上清晰可见。
- 不出现明显的 512px 平铺接缝或整块图案跳动。
- 微笑与大笑切换时只改变雨势，不突然清屏。
- 30 FPS 与 60 FPS 下滚动速度视觉一致。

### 烟花

- 单个亮点视觉直径约 3–6px，不再表现为大光球。
- 每个亮点具有清晰但不过长的 12–30px 拖尾。
- 拖尾始终位于速度反方向。
- 碰撞后拖尾方向跟随反射速度，不穿过脸部继续保持旧方向。

### 爆点与碰撞

- 检测到脸时每次都在左右各出现一个爆点。
- 爆点本身不位于脸部下方或碰撞椭圆内部。
- 左右移动或倾斜头部时，爆点安全区和碰撞体跟随更新。
- 粒子接近脸部左右和额头边缘时发生可见反弹。
- 粒子不会在距离下巴明显过远的位置提前反弹。

## 9. 性能验收

- 雨幕只有一个 `TilingSprite`，不再存在雨粒子活动数组。
- 雨幕每帧只更新位置偏移和透明度。
- 雨幕不增加额外滤镜、模糊 pass 或第二个全屏层。
- 烟花拖尾不使用额外历史粒子。
- 节能模式在同一设备上的平均 FPS 不低于修改前。
- 连续运行五分钟后烟花活动数量回落，内存不持续增长。
- 推理任务队列继续保持最多 1 个。

## 10. 风险与处理

| 风险 | 处理方式 |
|---|---|
| 雨幕平铺图案明显 | 使用真正无缝的 512×512 贴图，并错开雨丝长度、亮度和位置 |
| 全屏透明层增加 fill rate | 只使用单层、无滤镜、低透明度 TilingSprite，并继续受 DPR 上限控制 |
| 雨势设置迁移失败 | 使用 v2 key、严格 clamp，并为旧 `maxRainParticles` 提供一次性映射 |
| 小屏幕左右空间不足 | 使用扩大椭圆拒绝采样与屏幕边缘确定性回退 |
| 彗星贴图碰撞位置错位 | 将亮点放在贴图底端，设置 `anchorY = 1`，粒子坐标即碰撞点 |
| 旋转脸部导致碰撞体膨胀 | 在眼睛对齐的局部坐标中计算 face oval 范围 |
| 新视觉参数过亮 | 先以节能预设验收，透明度和尺寸集中配置，避免散落魔法数值 |

## 11. 回滚方案

如果生产验证失败：

1. 保留 Vercel 上一个成功的 v1.0.0 部署，不删除旧部署。
2. 将生产别名重新指向上一个稳定部署，或重新部署 `main` 的 v1.0.0 提交。
3. GitHub 使用普通 revert 提交回退，不使用强制重置。
4. localStorage v2 与 v1 使用不同 key，因此回滚不会破坏旧版设置。
5. 修复后重新执行完整测试与生产发布流程。

## 12. 完成定义

只有同时满足以下条件才视为完成：

- [ ] 雨滴系统已替换为单个全屏无缝雨幕层。
- [ ] 页面不存在独立雨滴粒子更新循环。
- [ ] 烟花亮点明显缩小，并具有随速度旋转的拖尾。
- [ ] 脸部可见时烟花固定在左右两个安全区域爆炸。
- [ ] 爆点不进入扩大后的脸部禁入区。
- [ ] 碰撞体只基于 face oval，并且下边界贴近下巴。
- [ ] 自动化测试、生产构建和干净安装全部通过。
- [ ] 桌面和至少一台真实手机完成摄像头验收。
- [ ] README、TESTING、版本号和截图按需要更新。
- [ ] GitHub `main`、Vercel 生产环境和本地源码压缩包内容一致。

