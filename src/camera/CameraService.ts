import type { CameraState } from '../types';

export class CameraService {
  private stream: MediaStream | null = null;

  constructor(
    private readonly video: HTMLVideoElement,
    private readonly onStateChange: (state: CameraState) => void,
  ) {}

  async start(): Promise<void> {
    this.stop();
    this.onStateChange('requesting');
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: 'user',
          width: { ideal: 1280 },
          height: { ideal: 720 },
          frameRate: { ideal: 30, max: 60 },
        },
      });
      this.video.srcObject = this.stream;
      await waitForMetadata(this.video);
      await this.video.play();
      this.video.classList.add('ready');
      this.onStateChange('active');
    } catch (error) {
      const name = error instanceof DOMException ? error.name : 'UnknownError';
      const state: CameraState = name === 'NotAllowedError'
        ? 'denied'
        : name === 'NotFoundError'
          ? 'missing'
          : name === 'NotReadableError'
            ? 'busy'
            : 'error';
      this.onStateChange(state);
      throw error;
    }
  }

  stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) track.stop();
    }
    this.stream = null;
    this.video.srcObject = null;
    this.video.classList.remove('ready');
  }

  get dimensions(): { width: number; height: number } {
    return { width: this.video.videoWidth, height: this.video.videoHeight };
  }
}

function waitForMetadata(video: HTMLVideoElement): Promise<void> {
  if (video.readyState >= HTMLMediaElement.HAVE_METADATA && video.videoWidth > 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(() => reject(new Error('摄像头画面加载超时')), 10_000);
    video.addEventListener('loadedmetadata', () => {
      window.clearTimeout(timeout);
      resolve();
    }, { once: true });
  });
}
