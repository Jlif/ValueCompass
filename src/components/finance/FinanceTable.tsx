import type { FinanceData, MetricGroup } from '../../services/finance';
import {
  currencyLabel,
  metricValue,
  periodLabel,
  reportBasis,
} from '../../utils/financePresentation';

interface Props {
  finance: FinanceData;
  metricGroups: MetricGroup[];
  periods: string[];
  latestPeriod?: string;
  comparisonPeriod?: string;
}

function formatNumber(value: number | null, percent?: boolean, decimals = 2): string {
  if (value == null || Number.isNaN(value)) return '-';
  return percent ? `${value.toFixed(1)}%` : value.toFixed(decimals);
}

function MetricRows({
  title,
  group,
  periods,
  finance,
}: {
  title: string;
  group: MetricGroup;
  periods: string[];
  finance: FinanceData;
}) {
  return (
    <>
      <tr className="f10-group-row">
        <td colSpan={periods.length + 1}>{title}</td>
      </tr>
      {group.rows.map((row) => (
        <tr key={row.label}>
          <td className="f10-metric-label">{row.label}</td>
          {periods.map((period) => {
            const primary = formatNumber(metricValue(finance, period, row), row.pct);
            const alternative = row.alt
              ? metricValue(finance, period, { ...row, key: row.alt, alt: undefined })
              : null;
            return (
              <td key={period}>
                {row.alt ? `${primary} / ${formatNumber(alternative, row.pct)}` : primary}
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}

export function FinanceTable({
  finance,
  metricGroups,
  periods,
  latestPeriod,
  comparisonPeriod,
}: Props) {
  return (
    <div className="f10-table-wrap">
      <table className="f10-table">
        <thead>
          <tr>
            <th>指标</th>
            {periods.map((period) => {
              const meta = finance.periods?.[period];
              const isLatest = period === latestPeriod;
              const isComparison = period === comparisonPeriod;
              return (
                <th
                  key={period}
                  className={
                    isLatest
                      ? 'f10-period-latest'
                      : isComparison
                        ? 'f10-period-comparison'
                        : undefined
                  }
                >
                  {(isLatest || isComparison) && (
                    <span className="f10-period-badge">
                      {isLatest ? '最新' : '去年同期'}
                    </span>
                  )}
                  <span>{periodLabel(period, meta?.reportType)}</span>
                  {meta && (
                    <span className="f10-period-meta">
                      {[currencyLabel(meta.currency), meta.reportType, reportBasis(meta.reportType)]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {metricGroups.map((group) => (
            <MetricRows
              key={group.title}
              title={group.title}
              group={group}
              periods={periods}
              finance={finance}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}
