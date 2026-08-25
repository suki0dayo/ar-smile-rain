import type { Landmark } from '../types';

export class DisplayCoordinateMapper {
  private scale = 1;
  private drawWidth = 0;
  private drawHeight = 0;
  private offsetX = 0;
  private offsetY = 0;
  private viewWidth = 0;

  update(viewWidth: number, viewHeight: number, videoWidth: number, videoHeight: number): void {
    this.viewWidth = viewWidth;
    if (videoWidth <= 0 || videoHeight <= 0) return;
    this.scale = Math.max(viewWidth / videoWidth, viewHeight / videoHeight);
    this.drawWidth = videoWidth * this.scale;
    this.drawHeight = videoHeight * this.scale;
    this.offsetX = (viewWidth - this.drawWidth) / 2;
    this.offsetY = (viewHeight - this.drawHeight) / 2;
  }

  map(point: Landmark): { x: number; y: number } {
    return {
      x: this.viewWidth - (this.offsetX + point.x * this.drawWidth),
      y: this.offsetY + point.y * this.drawHeight,
    };
  }
}
