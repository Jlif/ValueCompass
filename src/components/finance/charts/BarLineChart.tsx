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

export function BarLineChart({ data, labels }: Props) {
  const hasRightAxis = data.series.some((item) => item.axis === 'right');
  const left = CHART_MARGIN.left;
  const right = CHART_WIDTH - (hasRightAxis ? 54 : CHART_MARGIN.right);
  const top = CHART_MARGIN.top;
  const bottom = CHART_HEIGHT - CHART_MARGIN.bottom;
  const leftSeries = data.series.filter((item) => item.axis === 'left');
  const rightSeries = data.series.filter((item) => item.axis === 'right');
  const leftDomain = valuesDomain(leftSeries.flatMap((item) => item.values), true);
  const rightDomain = valuesDomain(rightSeries.flatMap((item) => item.values), false);
  const leftTicks = ticksFor(leftDomain);
  const rightTicks = ticksFor(rightDomain);
  const step = (right - left) / Math.max(labels.length, 1);
  const xAt = (index: number) => left + step * (index + 0.5);
  const barSeries = leftSeries.filter((item) => item.kind === 'bar');
  const groupWidth = step * 0.62;
  const barWidth = groupWidth / Math.max(barSeries.length, 1);
  const zeroY = scaleY(0, leftDomain, top, bottom);

  return (
    <div className="finance-chart">
      <div className="finance-legend">
        {data.series.map((item) => (
          <span key={item.key} className="finance-legend-item">
            <i className={item.kind === 'line' ? 'line' : ''} style={{ background: item.color }} />
            {item.label}
          </span>
        ))}
      </div>
      <svg
        className="finance-chart-svg"
        viewBox={`0 0 ${CHART_WIDTH} ${CHART_HEIGHT}`}
        role="img"
        aria-label="年度收入利润与现金流图"
      >
        {leftTicks.map((tick) => {
          const y = scaleY(tick, leftDomain, top, bottom);
          return (
            <g key={`left-${tick}`}>
              <line x1={left} x2={right} y1={y} y2={y} className="finance-grid-line" />
              <text x={left - 9} y={y + 3} textAnchor="end" className="finance-axis-label">
                {formatAxisValue(tick, leftSeries[0]?.format ?? 'amount')}
              </text>
            </g>
          );
        })}
        {hasRightAxis && rightTicks.map((tick) => {
          const y = scaleY(tick, rightDomain, top, bottom);
          return (
            <text
              key={`right-${tick}`}
              x={right + 9}
              y={y + 3}
              textAnchor="start"
              className="finance-axis-label finance-axis-right"
            >
              {formatAxisValue(tick, 'percent')}
            </text>
          );
        })}
        <line x1={left} x2={right} y1={zeroY} y2={zeroY} className="finance-zero-line" />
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
        {barSeries.map((item, seriesIndex) =>
          item.values.map((value, index) => {
            if (value == null || !Number.isFinite(value)) return null;
            const x = xAt(index) - groupWidth / 2 + barWidth * seriesIndex;
            const valueY = scaleY(value, leftDomain, top, bottom);
            const y = Math.min(valueY, zeroY);
            const height = Math.max(1, Math.abs(zeroY - valueY));
            return (
              <rect
                key={`${item.key}-${index}`}
                x={x}
                y={y}
                width={Math.max(2, barWidth - 2)}
                height={height}
                rx="2"
                fill={item.color}
                opacity="0.92"
              >
                <title>{`${labels[index]} · ${item.label} ${formatValue(value, item.format)}`}</title>
              </rect>
            );
          })
        )}
        {rightSeries.map((item) => {
          const points = item.values.map((value, index) =>
            value == null
              ? null
              : { x: xAt(index), y: scaleY(value, rightDomain, top, bottom) }
          );
          return (
            <g key={item.key}>
              <path d={linePath(points)} fill="none" stroke={item.color} strokeWidth="2.2" />
              {points.map((point, index) =>
                point ? (
                  <circle
                    key={`${item.key}-${index}`}
                    cx={point.x}
                    cy={point.y}
                    r="3.5"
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
