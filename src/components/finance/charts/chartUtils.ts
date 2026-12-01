import type { FinanceValueFormat } from '../../../services/financeCharts';

export const CHART_WIDTH = 640;
export const CHART_HEIGHT = 250;
export const CHART_MARGIN = { top: 18, right: 18, bottom: 38, left: 54 };

export interface Point {
  x: number;
  y: number;
}

export function valuesDomain(
  values: Array<number | null>,
  includeZero: boolean
): [number, number] {
  const finite = values.filter((value): value is number => value != null && Number.isFinite(value));
  if (finite.length === 0) return [0, 1];
  let min = Math.min(...finite);
  let max = Math.max(...finite);
  if (includeZero) {
    min = Math.min(0, min);
    max = Math.max(0, max);
  }
  if (min === max) {
    const delta = Math.abs(min) * 0.15 || 1;
    return [min - delta, max + delta];
  }
  const padding = (max - min) * 0.1;
  return [min - padding, max + padding];
}

export function ticksFor([min, max]: [number, number], count = 4): number[] {
  return Array.from({ length: count + 1 }, (_, index) => min + ((max - min) * index) / count);
}

export function scaleY(value: number, domain: [number, number], top: number, bottom: number): number {
  const [min, max] = domain;
  return bottom - ((value - min) / (max - min)) * (bottom - top);
}

export function linePath(points: Array<Point | null>): string {
  let path = '';
  let drawing = false;
  for (const point of points) {
    if (!point) {
      drawing = false;
      continue;
    }
    path += `${drawing ? 'L' : 'M'}${point.x.toFixed(1)},${point.y.toFixed(1)} `;
    drawing = true;
  }
  return path.trim();
}

export function formatValue(value: number | null, format: FinanceValueFormat): string {
  if (value == null || !Number.isFinite(value)) return '-';
  if (format === 'percent') return `${value.toFixed(1)}%`;
  if (format === 'ratio') return value.toFixed(2);
  const abs = Math.abs(value);
  if (abs >= 10000) return `${(value / 10000).toFixed(2)}万亿`;
  if (abs >= 1000) return `${value.toFixed(0)}亿`;
  return `${value.toFixed(1)}亿`;
}

export function formatAxisValue(value: number, format: FinanceValueFormat): string {
  if (format === 'percent') return `${value.toFixed(0)}%`;
  if (format === 'ratio') return value.toFixed(1);
  if (Math.abs(value) >= 10000) return `${(value / 10000).toFixed(1)}万亿`;
  return `${value.toFixed(0)}`;
}
