import type { FinanceChartData } from '../../../services/financeCharts';
import {
  CHART_HEIGHT,
  CHART_MARGIN,
  CHART_WIDTH,
  formatAxisValue,
  formatValue,
  linePath,
  scaleY,
  ticksFor,
  valuesDomain,
} from './chartUtils';

interface Props {
  data: FinanceChartData;
  labels: string[];
}

export function TrendChart({ data, labels }: Props) {
  const left = CHART_MARGIN.left;
  const top = CHART_MARGIN.top;
  const right = CHART_WIDTH - CHART_MARGIN.right;
  const bottom = CHART_HEIGHT - CHART_MARGIN.bottom;
  const domain = valuesDomain(data.series.flatMap((item) => item.values), false);
  const ticks = ticksFor(domain);
  const step = (right - left) / Math.max(labels.length, 1);
  const xAt = (index: number) => left + step * (index + 0.5);

  return (
    <div className="finance-chart">
      <div className="finance-legend">
        {data.series.map((item) => (
          <span key={item.key} className="finance-legend-item">
            <i style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
      <svg
        className="finance-chart-svg"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label="年度盈利指标趋势图"
      >
        {ticks.map((tick) => {
          const y = scaleY(tick, domain, top, bottom);
          return (
            <g key={tick}>
              <line x1={left} x2={right} y1={y} y2={y} className="finance-grid-line" />
              <text x={left - 9} y={y + 3} textAnchor="end" className="finance-axis-label">
                {formatAxisValue(tick, 'percent')}
              </text>
            </g>
          );
        })}
        {labels.map((label, index) => (
          <text
            key={`${label}-${index}`}
            x={xAt(index)}
            y={bottom + 22}
            textAnchor="middle"
            className="finance-axis-label"
          >
            {label}
          </text>
        ))}
        {data.series.map((item) => {
          const points = item.values.map((value, index) =>
            value == null
              ? null
              : { x: xAt(index), y: scaleY(value, domain, top, bottom) }
          );
          return (
            <g key={item.key}>
              <path d={linePath(points)} fill="none" stroke={item.color} strokeWidth="2.4" />
              {points.map((point, index) =>
                point ? (
                  <circle
                    key={`${item.key}-${index}`}
                    cx={point.x}
                    cy={point.y}
                    r="4"
                    fill="var(--surface)"
                    stroke={item.color}
                    strokeWidth="2"
                  >
                    <title>{`${labels[index]} · ${item.label} ${formatValue(item.values[index], item.format)}`}</title>
                  </circle>
                ) : null
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
