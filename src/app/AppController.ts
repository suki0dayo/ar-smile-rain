import { CameraService } from '../camera/CameraService';
import { ExpressionSmoother } from '../expression/ExpressionSmoother';
import { ExpressionStateMachine } from '../expression/ExpressionStateMachine';
import { TransitionController } from '../effects/TransitionController';
import { FaceInferenceService } from '../face/FaceInferenceService';
import { PerformanceGovernor } from '../performance/PerformanceGovernor';
import { EffectsRenderer } from '../render/EffectsRenderer';
import { DisplayCoordinateMapper } from '../tracking/DisplayCoordinateMapper';
import { HeadColliderTracker } from '../tracking/HeadColliderTracker';
import type { CameraState, EffectivePerformanceSettings, ExpressionState, FaceInferenceResult, PerformanceSettings } from '../types';
import { ControlPanel } from '../ui/ControlPanel';

export class AppController {
  private readonly video = getElement<HTMLVideoElement>('camera');
  private readonly overlay = getElement<HTMLElement>('permission-overlay');
  private readonly startButton = getElement<HTMLButtonElement>('start-camera');
  private readonly permissionMessage = getElement<HTMLElement>('permission-message');
  private readonly flash = getElement<HTMLElement>('flash');
  private readonly renderer = new EffectsRenderer(getElement<HTMLElement>('effects-host'));
  private readonly camera = new CameraService(this.video, (state) => this.updateCameraState(state));
  private readonly smoother = new ExpressionSmoother();
  private readonly mapper = new DisplayCoordinateMapper();
  private readonly colliderTracker = new HeadColliderTracker();
  private readonly transitions = new TransitionController();
  private readonly panel: ControlPanel;
  private readonly stateMachine: ExpressionStateMachine;
  private readonly governor: PerformanceGovernor;
  private inference: FaceInferenceService | null = null;
  private settings: PerformanceSettings;
  private effective: EffectivePerformanceSettings;
  private cameraActive = false;
  private running = true;
  private animationFrame = 0;
  private lastRenderAt = performance.now();
  private frameTimes: number[] = [];
  private lastTelemetryAt = 0;
  private toastTimer = 0;

  constructor() {
    this.panel = new ControlPanel((settings) => this.applySettings(settings));
    this.settings = this.panel.current;
    this.stateMachine = new ExpressionStateMachine(this.settings.sensitivity);
    this.governor = new PerformanceGovernor(this.settings, (effective) => this.handleDegrade(effective));
    this.effective = this.governor.settings;
  }

  async initialize(): Promise<void> {
    await this.renderer.initialize(this.effective);
    this.bindEvents();
    this.resize();
    this.animationFrame = requestAnimationFrame((now) => this.animate(now));
  }

  private bindEvents(): void {
    this.startButton.addEventListener('click', () => void this.startExperience());
    window.addEventListener('resize', () => this.resize(), { passive: true });
    window.addEventListener('orientationchange', () => window.setTimeout(() => this.resize(), 150));
    document.addEventListener('visibilitychange', () => {
      this.running = !document.hidden;
      if (this.running) this.lastRenderAt = performance.now();
    });
    window.addEventListener('beforeunload', () => this.destroy(), { once: true });
  }

  private async startExperience(): Promise<void> {
    this.startButton.disabled = true;
    this.permissionMessage.textContent = '';
    this.startButton.lastChild?.remove();
    this.startButton.append(' 正在连接…');
    try {
      await this.camera.start();
      this.cameraActive = true;
      this.overlay.classList.add('hidden');
      this.setModelStatus('加载模型…');
      this.inference?.destroy();
      this.inference = new FaceInferenceService(
        this.video,
        this.settings,
        (result) => this.handleFaceResult(result),
        () => {
          this.setModelStatus('兼容模式');
          this.showToast('已进入兼容模式，识别频率限制为 10 FPS');
        },
      );
      await this.inference.initialize();
      if (getElement<HTMLElement>('model-status').textContent !== '兼容模式') this.setModelStatus('Worker 就绪');
      this.resize();
    } catch (error) {
      if (this.cameraActive) {
        this.setModelStatus('加载失败');
        this.showToast('表情模型加载失败，请刷新后重试');
      } else {
        this.permissionMessage.textContent = cameraErrorMessage(error);
      }
    } finally {
      this.startButton.disabled = false;
      this.startButton.innerHTML = '<span class="camera-icon" aria-hidden="true"></span>重新尝试';
    }
  }

  private handleFaceResult(result: FaceInferenceResult): void {
    const scores = result.detected ? this.smoother.update(result.blendshapes) : { smile: 0, jaw: 0, squint: 0, laugh: 0 };
    const event = this.stateMachine.update(scores, result.detected, result.timestampMs);
    if (event) {
      this.transitions.handle(event);
      this.updateExpressionUi(event.current);
    }

    if (result.detected) {
      this.updateMapper();
      this.colliderTracker.update(result.landmarks, this.mapper, result.timestampMs);
    } else if (result.timestampMs - this.colliderTracker.current.updatedAt > 300) {
      this.colliderTracker.hide();
    }
  }

  private animate(now: number): void {
    this.animationFrame = requestAnimationFrame((next) => this.animate(next));
    if (!this.running) return;
    if (this.cameraActive) this.inference?.sample(now);

    const frameInterval = 1000 / this.effective.renderFps;
    if (now - this.lastRenderAt < frameInterval) return;
    const deltaSeconds = Math.min((now - this.lastRenderAt) / 1000, 0.05);
    this.lastRenderAt = now;
    const transition = this.transitions.update(now);
    if (transition.triggerFlash) this.triggerFlash();
    this.renderer.update(
      deltaSeconds,
      transition.rainIntensity,
      transition.triggerFirework,
      this.effective,
      this.colliderTracker.current,
      this.cameraActive,
    );
    this.renderer.render();
    this.trackFrame(now);
  }

  private trackFrame(now: number): void {
    this.frameTimes.push(now);
    while ((this.frameTimes[0] ?? now) < now - 2000) this.frameTimes.shift();
    if (now - this.lastTelemetryAt < 500) return;
    this.lastTelemetryAt = now;
    const elapsed = Math.max(1, now - (this.frameTimes[0] ?? now));
    const fps = this.frameTimes.length > 1 ? ((this.frameTimes.length - 1) * 1000) / elapsed : 0;
    getElement<HTMLElement>('fps-value').textContent = fps > 0 ? String(Math.round(fps)) : '--';
    this.effective = this.governor.evaluate(now, fps);
  }

  private applySettings(settings: PerformanceSettings): void {
    this.settings = settings;
    this.effective = this.governor.updateSource(settings);
    this.stateMachine.setSensitivity(settings.sensitivity);
    this.inference?.updateSettings(settings);
    this.renderer.resize(this.effective.maxDpr);
    this.showToast('性能设置已更新');
  }

  private handleDegrade(settings: EffectivePerformanceSettings): void {
    this.effective = settings;
    this.inference?.updateSettings(settings);
    this.renderer.resize(settings.maxDpr);
    this.showToast('设备负载较高，已自动降低特效密度');
  }

  private resize(): void {
    this.renderer.resize(this.effective.maxDpr);
    this.updateMapper();
  }

  private updateMapper(): void {
    const dimensions = this.camera.dimensions;
    this.mapper.update(window.innerWidth, window.innerHeight, dimensions.width, dimensions.height);
  }

  private updateCameraState(state: CameraState): void {
    const labels: Record<CameraState, string> = {
      idle: '待授权', requesting: '请求中', active: '已连接', denied: '权限拒绝', missing: '未检测到', busy: '被占用', error: '异常',
    };
    getElement<HTMLElement>('camera-status').textContent = labels[state];
  }

  private updateExpressionUi(state: ExpressionState): void {
    const labels = { NO_FACE: '等待人脸', NEUTRAL: '中性', SMILE: '微笑', LAUGH: '大笑' } as const;
    const hints = { NO_FACE: '将面部置于画面中央', NEUTRAL: '试着轻轻微笑', SMILE: '雨正在回应你', LAUGH: '烟花已点燃' } as const;
    const pill = getElement<HTMLElement>('expression-pill');
    pill.dataset.state = state;
    getElement<HTMLElement>('expression-label').textContent = labels[state];
    getElement<HTMLElement>('experience-hint').textContent = hints[state];
  }

  private triggerFlash(): void {
    this.flash.classList.remove('active');
    void this.flash.offsetWidth;
    this.flash.classList.add('active');
  }

  private setModelStatus(value: string): void {
    getElement<HTMLElement>('model-status').textContent = value;
  }

  private showToast(message: string): void {
    const toast = getElement<HTMLElement>('toast');
    window.clearTimeout(this.toastTimer);
    toast.textContent = message;
    toast.classList.add('show');
    this.toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3200);
  }

  private destroy(): void {
    cancelAnimationFrame(this.animationFrame);
    this.inference?.destroy();
    this.camera.stop();
    this.renderer.destroy();
  }
}

function getElement<T extends HTMLElement>(id: string): T {
  const element = document.getElementById(id);
  if (!element) throw new Error(`缺少界面元素 #${id}`);
  return element as T;
}

function cameraErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError') return '摄像头权限被拒绝，请在浏览器设置中允许后重试。';
    if (error.name === 'NotFoundError') return '未检测到可用摄像头。';
    if (error.name === 'NotReadableError') return '摄像头正被其他程序占用，请关闭后重试。';
  }
  return '无法启动摄像头，请检查设备与浏览器权限后重试。';
}
