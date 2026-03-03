import type { PageSize } from '../types/layout';

export function pageDimensions(size: PageSize): { width: number; height: number } {
  if (size === 'A4_LANDSCAPE') {
    return { width: 842, height: 595 };
  }
  return { width: 792, height: 612 };
}

export function clampNorm(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.max(0, Math.min(1, value));
}
