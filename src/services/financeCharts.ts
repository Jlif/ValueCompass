import type { FinanceData, MetricGroup, MetricRow } from './finance';
import { annualPeriods, metricValue } from '../utils/financePresentation.ts';

export type FinanceValueFormat = 'amount' | 'percent' | 'ratio';
export type FinanceSeriesKind = 'bar' | 'line';

export interface FinanceSeries {
  key: string;
  label: string;
  color: string;
  kind: FinanceSeriesKind;
  axis: 'left' | 'right';
  format: FinanceValueFormat;
  values: Array<number | null>;
}

export interface FinanceChartData {
  periods: string[];
  series: FinanceSeries[];
}

export interface AssetStructureCategory {
  key: string;
  label: string;
  color: string;
  values: number[];
}

export interface AssetStructureData {
  periods: string[];
  categories: AssetStructureCategory[];
  debtRatio: Array<number | null>;
}

export interface FinanceCharts {
  profitability: FinanceChartData | null;
  revenueProfit: FinanceChartData | null;
  cashflow: FinanceChartData | null;
  assets: AssetStructureData | null;
}

const COLORS = {
  primary: 'var(--finance-1)',
  warm: 'var(--finance-2)',
  green: 'var(--finance-3)',
  gold: 'var(--finance-4)',
  accent: 'var(--finance-5)',
  teal: 'var(--finance-6)',
  muted: 'var(--finance-7)',
};

function findRow(groups: MetricGroup[], labels: string[]): MetricRow | undefined {
  for (const group of groups) {
    for (const row of group.rows) {
      if (labels.includes(row.label)) return row;
    }
  }
  return undefined;
}

function valuesFor(
  finance: FinanceData,
  periods: string[],
  row: MetricRow | undefined
): Array<number | null> {
  return periods.map((period) => metricValue(finance, period, row));
}

function series(
  finance: FinanceData,
  periods: string[],
  row: MetricRow | undefined,
  options: Omit<FinanceSeries, 'values'>
): FinanceSeries | null {
  if (!row) return null;
  const values = valuesFor(finance, periods, row);
  return values.some((value) => value != null) ? { ...options, values } : null;
}

function compactSeries(items: Array<FinanceSeries | null>): FinanceSeries[] {
  return items.filter((item): item is FinanceSeries => item != null);
}

function percentageFromBalance(
  finance: FinanceData,
  period: string,
  keys: string[]
): number | null {
  const balance = finance.balance[period];
  const total = balance?.['总资产'];
  if (total == null || total === 0) return null;
  let sum = 0;
  let found = false;
  for (const key of keys) {
    const value = balance?.[key];
    if (value == null) continue;
    sum += value;
    found = true;
  }
  return found ? (sum / total) * 100 : null;
}

function buildAssetStructure(
  finance: FinanceData,
  periods: string[],
  groups: MetricGroup[],
  isHongKong: boolean
): AssetStructureData | null {
  if (periods.length === 0) return null;

  const debtRow = findRow(groups, ['资产负债率']);
  const debtRatio = valuesFor(finance, periods, debtRow);

  if (!isHongKong) {
    const definitions = [
      ['cash', '现金', '货币资金占比', COLORS.primary],
      ['inventory', '存货', '存货占比', COLORS.green],
      ['receivable', '应收款', '应收款占比', COLORS.gold],
      ['fixed', '固定资产', '固定资产占比', COLORS.warm],
      ['investment', '长期投资', '长期股权投资占比', COLORS.accent],
      ['goodwill', '商誉', '商誉占比', COLORS.teal],
    ] as const;
    const categories = definitions.flatMap(([key, label, rowLabel, color]) => {
      const row = findRow(groups, [rowLabel]);
      if (!row) return [];
      const values = periods.map((period) => metricValue(finance, period, row) ?? 0);
      if (!values.some((value) => value > 0)) return [];
      return [{
        key,
        label,
        color,
        values,
      }];
    });
    return categories.length > 0 ? { periods, categories, debtRatio } : null;
  }

  const definitions: Array<{
    key: string;
    label: string;
    color: string;
    keys: string[];
  }> = [
    { key: 'cash', label: '现金', color: COLORS.primary, keys: ['现金及等价物', '短期存款'] },
    { key: 'inventory', label: '存货', color: COLORS.green, keys: ['存货'] },
    { key: 'receivable', label: '应收款', color: COLORS.gold, keys: ['应收账款'] },
    { key: 'fixed', label: '固定资产', color: COLORS.warm, keys: ['物业厂房及设备', '投资物业'] },
    { key: 'investment', label: '长期投资', color: COLORS.accent, keys: ['联营公司权益'] },
    { key: 'goodwill', label: '商誉', color: COLORS.teal, keys: ['商誉'] },
  ];

  const categories = definitions.map((definition) => ({
    key: definition.key,
    label: definition.label,
    color: definition.color,
    values: periods.map((period) => percentageFromBalance(finance, period, definition.keys) ?? 0),
  }));
  return categories.some((category) => category.values.some((value) => value > 0))
    ? { periods, categories, debtRatio }
    : null;
}

export function buildFinanceCharts(
  finance: FinanceData,
  groups: MetricGroup[],
  isHongKong: boolean
): FinanceCharts {
  const periods = annualPeriods(finance);
  if (periods.length === 0) {
    return { profitability: null, revenueProfit: null, cashflow: null, assets: null };
  }

  const profitability = compactSeries([
    series(finance, periods, findRow(groups, ['ROE']), {
      key: 'roe',
      label: 'ROE',
      color: COLORS.primary,
      kind: 'line',
      axis: 'left',
      format: 'percent',
    }),
    series(finance, periods, findRow(groups, ['ROIC']), {
      key: 'roic',
      label: 'ROIC',
      color: COLORS.warm,
      kind: 'line',
      axis: 'left',
      format: 'percent',
    }),
    series(finance, periods, findRow(groups, ['净利率']), {
      key: 'net-margin',
      label: '净利率',
      color: COLORS.green,
      kind: 'line',
      axis: 'left',
      format: 'percent',
    }),
  ]);

  const revenueProfit = compactSeries([
    series(finance, periods, findRow(groups, ['营业收入(亿)', '营业额(亿)']), {
      key: 'revenue',
      label: isHongKong ? '营业额' : '营业收入',
      color: COLORS.primary,
      kind: 'bar',
      axis: 'left',
      format: 'amount',
    }),
    series(finance, periods, findRow(groups, ['归母净利(亿)', '股东应占溢利(亿)']), {
      key: 'profit',
      label: isHongKong ? '股东应占溢利' : '归母净利润',
      color: COLORS.warm,
      kind: 'bar',
      axis: 'left',
      format: 'amount',
    }),
    series(finance, periods, findRow(groups, ['营收同比', '营业额同比']), {
      key: 'revenue-growth',
      label: isHongKong ? '营业额同比' : '营收同比',
      color: COLORS.green,
      kind: 'line',
      axis: 'right',
      format: 'percent',
    }),
    series(finance, periods, findRow(groups, ['归母净利同比', '股东应占溢利同比']), {
      key: 'profit-growth',
      label: isHongKong ? '股东应占溢利同比' : '净利同比',
      color: COLORS.accent,
      kind: 'line',
      axis: 'right',
      format: 'percent',
    }),
  ]);

  const cashflow = compactSeries([
    series(finance, periods, findRow(groups, ['经营现金流CFO(亿)', '经营业务现金净额(亿)']), {
      key: 'cfo',
      label: '经营现金流',
      color: COLORS.green,
      kind: 'bar',
      axis: 'left',
      format: 'amount',
    }),
    series(finance, periods, findRow(groups, ['投资现金流CFI(亿)', '投资业务现金净额(亿)']), {
      key: 'cfi',
      label: '投资现金流',
      color: COLORS.gold,
      kind: 'bar',
      axis: 'left',
      format: 'amount',
    }),
    series(finance, periods, findRow(groups, ['筹资现金流CFF(亿)', '融资业务现金净额(亿)']), {
      key: 'cff',
      label: '筹资现金流',
      color: COLORS.warm,
      kind: 'bar',
      axis: 'left',
      format: 'amount',
    }),
  ]);

  return {
    profitability: profitability.length > 0 ? { periods, series: profitability } : null,
    revenueProfit: revenueProfit.length > 0 ? { periods, series: revenueProfit } : null,
    cashflow: cashflow.length > 0 ? { periods, series: cashflow } : null,
    assets: buildAssetStructure(finance, periods, groups, isHongKong),
  };
}
