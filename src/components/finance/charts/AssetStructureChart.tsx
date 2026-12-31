import type { AssetStructureData } from '../../../services/financeCharts';
import {
  CHART_HEIGHT,
  CHART_MARGIN,
  CHART_WIDTH,
  linePath,
  scaleY,
} from './chartUtils';

interface Props {
  data: AssetStructureData;
  labels: string[];
}

interface Segment {
  key: string;
  label: string;
  color: string;
  value: number;
  offset: number;
}

function yearSegments(data: AssetStructureData, yearIndex: number): Segment[] {
  const raw = data.categories.map((category) => ({
    key: category.key,
    label: category.label,
    color: category.color,
    value: Math.max(0, category.values[yearIndex] ?? 0),
  }));
  const sum = raw.reduce((total, item) => total + item.value, 0);
  const scale = sum > 100 ? 100 / sum : 1;
  let offset = 0;
  const segments = raw.map((item) => {
    const value = item.value * scale;
    const segment = { ...item, value, offset };
    offset += value;
    return segment;
  });
  if (sum < 100) {
    segments.push({
      key: 'other',
      label: '其他',
      color: 'var(--finance-7)',
      value: 100 - offset,
      offset,
    });
  }
  return segments.filter((segment) => segment.value > 0.05);
}

function donutSegments(data: AssetStructureData): Segment[] {
  return yearSegments(data, data.periods.length - 1);
}

function pointOnCircle(radius: number, angle: number): [number, number] {
  const radians = (angle * Math.PI) / 180;
  return [80 + radius * Math.cos(radians), 80 + radius * Math.sin(radians)];
}

function donutPath(start: number, end: number): string {
  const outerRadius = 68;
  const innerRadius = 48;
  if (end - start >= 99.999) {
    return [
      'M 80 12',
      'A 68 68 0 1 1 80 148',
      'A 68 68 0 1 1 80 12',
      'L 80 128',
      'A 48 48 0 1 0 80 32',
      'A 48 48 0 1 0 80 128',
      'Z',
    ].join(' ');
  }
  const startAngle = start * 3.6 - 90;
  const endAngle = end * 3.6 - 90;
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  const [outerStartX, outerStartY] = pointOnCircle(outerRadius, startAngle);
  const [outerEndX, outerEndY] = pointOnCircle(outerRadius, endAngle);
  const [innerEndX, innerEndY] = pointOnCircle(innerRadius, endAngle);
  const [innerStartX, innerStartY] = pointOnCircle(innerRadius, startAngle);

  return [
    `M ${outerStartX.toFixed(2)} ${outerStartY.toFixed(2)}`,
    `A ${outerRadius} ${outerRadius} 0 ${largeArc} 1 ${outerEndX.toFixed(2)} ${outerEndY.toFixed(2)}`,
    `L ${innerEndX.toFixed(2)} ${innerEndY.toFixed(2)}`,
    `A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerStartX.toFixed(2)} ${innerStartY.toFixed(2)}`,
    'Z',
  ].join(' ');
}

export function AssetStructureChart({ data, labels }: Props) {
  const left = CHART_MARGIN.left;
  const right = CHART_WIDTH - CHART_MARGIN.right;
  const top = CHART_MARGIN.top;
  const bottom = CHART_HEIGHT - CHART_MARGIN.bottom;
  const step = (right - left) / Math.max(labels.length, 1);
  const barWidth = step * 0.58;
  const latest = data.periods[data.periods.length - 1];
  const latestSegments = donutSegments(data);
  const lastLabel = labels[labels.length - 1];
  const hasDebtRatio = data.debtRatio.some((value) => value != null);
  const debtPoints = data.debtRatio.map((value, index) =>
    value == null
      ? null
      : { x: left + step * (index + 0.5), y: scaleY(value, [0, 100], top, bottom) }
  );

  return (
    <div className="finance-asset-layout">
      <div className="finance-asset-bars">
        <div className="finance-legend">
          {[...data.categories, { key: 'other', label: '其他', color: 'var(--finance-7)' }].map((item) => (
            <span key={item.key} className="finance-legend-item">
              <i style={{ background: item.color }} />
              {item.label}
            </span>
          ))}
          {hasDebtRatio && (
            <span className="finance-legend-item">
              <i className="line" style={{ background: 'var(--text-strong)' }} />
              资产负债率
            </span>
          )}
        </div>
        <svg
          className="finance-chart-svg"
          viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
          role="img"
          aria-label="年度资产结构图"
        >
          {[0, 25, 50, 75, 100].map((tick) => {
            const y = scaleY(tick, [0, 100], top, bottom);
            return (
              <g key={tick}>
                <line x1={left} x2={right} y1={y} y2={y} className="finance-grid-line" />
                <text x={left - 9} y={y + 3} textAnchor="end" className="finance-axis-label">
                  {tick}%
                </text>
              </g>
            );
          })}
          {labels.map((label, index) => {
            const segments = yearSegments(data, index);
            const x = left + step * (index + 0.5) - barWidth / 2;
            return (
              <g key={`${label}-${index}`}>
                <text
                  x={left + step * (index + 0.5)}
                  y={bottom + 22}
                  textAnchor="middle"
                  className="finance-axis-label"
                >
                  {label}
                </text>
                {segments.map((segment) => {
                  const start = segment.offset;
                  const end = start + segment.value;
                  const y = scaleY(end, [0, 100], top, bottom);
                  const height = Math.max(1, scaleY(start, [0, 100], top, bottom) - y);
                  return (
                    <rect
                      key={`${label}-${segment.key}`}
                      x={x}
                      y={y}
                      width={barWidth}
                      height={height}
                      fill={segment.color}
                      stroke="var(--bg)"
                      strokeWidth="1.5"
                    >
                      <title>
                        {`${label} · ${segment.label} ${segment.value.toFixed(1)}%`}
                      </title>
                    </rect>
                  );
                })}
              </g>
            );
          })}
          {hasDebtRatio && (
            <g>
              <path
                d={linePath(debtPoints)}
                fill="none"
                stroke="var(--text-strong)"
                strokeWidth="2"
              />
              {debtPoints.map((point, index) =>
                point ? (
                  <g key={`debt-${labels[index] ?? index}`}>
                    <circle
                      cx={point.x}
                      cy={point.y}
                      r="4"
                      fill="var(--bg)"
                      stroke="var(--text-strong)"
                      strokeWidth="2"
                    >
                      <title>{`${labels[index]} · 资产负债率 ${data.debtRatio[index]?.toFixed(1)}%`}</title>
                    </circle>
                    <text
                      x={point.x}
                      y={point.y - 9}
                      textAnchor="middle"
                      className="finance-debt-label"
                    >
                      {`${data.debtRatio[index]?.toFixed(1)}%`}
                    </text>
                  </g>
                ) : null
              )}
            </g>
          )}
        </svg>
      </div>
      <div className="finance-donut-panel">
        <div className="finance-donut-title">最新年度 · {lastLabel}</div>
        <svg
          className="finance-donut-svg"
          viewBox="0 0 160 160"
          role="img"
          aria-label={`${latest} 年主要资产构成`}
        >
          <circle cx="80" cy="80" r="58" fill="none" stroke="var(--surface-divider)" strokeWidth="20" />
          {latestSegments.map((segment) => (
            <path
              key={segment.key}
              d={donutPath(segment.offset, segment.offset + segment.value)}
              fill={segment.color}
              stroke="var(--bg)"
              strokeWidth="1.5"
              shapeRendering="geometricPrecision"
            >
              <title>{`${segment.label} ${segment.value.toFixed(1)}%`}</title>
            </path>
          ))}
          <text x="80" y="76" textAnchor="middle" className="finance-donut-year">
            {lastLabel}
          </text>
          <text x="80" y="94" textAnchor="middle" className="finance-donut-caption">
            主要资产
          </text>
        </svg>
      </div>
    </div>
  );
}
