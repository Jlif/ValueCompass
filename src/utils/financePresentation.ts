import type { FinanceData, MetricRow } from '../services/finance';

export function periodLabel(period: string, reportType?: string): string {
  const [year, month] = period.split('-');
  if (reportType === '年报') return `${year}A`;
  if (reportType === '中报') return `${year}H`;
  if (reportType === '一季报') return `${year}Q1`;
  if (reportType === '三季报') return `${year}Q3`;
  return month === '12' ? `${year}A` : month === '06' ? `${year}H` : `${year}${month}`;
}

export function currencyLabel(currency?: string): string {
  if (!currency) return '';
  if (currency.includes('人民币')) return 'CNY';
  if (currency.includes('美元')) return 'USD';
  if (currency.includes('港')) return 'HKD';
  return currency;
}

export function reportBasis(reportType?: string): string {
  return reportType === '一季报' || reportType === '中报' || reportType === '三季报'
    ? '累计'
    : '';
}

export function annualPeriods(finance: FinanceData, limit = 5): string[] {
  const ordered = finance.periodOrder ?? Object.keys(finance.indicator).sort();
  const annual = ordered.filter((period) => {
    const reportType = finance.periods?.[period]?.reportType;
    return reportType ? reportType === '年报' : period.endsWith('-12-31');
  });
  const source = annual.length > 0
    ? annual
    : ordered.filter((period) => period.endsWith('-12-31'));
  return source.slice(-limit);
}

export function metricValue(
  finance: FinanceData,
  period: string,
  row: MetricRow | undefined
): number | null {
  if (!row) return null;
  const raw = finance[row.src]?.[period]?.[row.key] ?? null;
  const value = row.transform ? row.transform(raw) : raw;
  return value != null && Number.isFinite(value) ? value : null;
}

export function amountInYi(value: number | null | undefined): number | null {
  return value == null || !Number.isFinite(value) ? null : value / 1e8;
}
