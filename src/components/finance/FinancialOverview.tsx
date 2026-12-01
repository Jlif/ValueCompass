import type { FinanceData, MetricGroup } from '../../services/finance';
import { buildFinanceCharts } from '../../services/financeCharts';
import { periodLabel } from '../../utils/financePresentation';
import { FinanceChartCard } from './FinanceChartCard';
import { AssetStructureChart } from './charts/AssetStructureChart';
import { BarLineChart } from './charts/BarLineChart';
import { TrendChart } from './charts/TrendChart';

interface Props {
  finance: FinanceData;
  metricGroups: MetricGroup[];
  isHongKong: boolean;
  currency: string;
}

export function FinancialOverview({
  finance,
  metricGroups,
  isHongKong,
  currency,
}: Props) {
  const charts = buildFinanceCharts(finance, metricGroups, isHongKong);
  const periods =
    charts.profitability?.periods ??
    charts.revenueProfit?.periods ??
    charts.cashflow?.periods ??
    charts.assets?.periods ??
    [];
  const labels = periods.map((period) =>
    periodLabel(period, finance.periods?.[period]?.reportType)
  );

  if (!charts.profitability && !charts.revenueProfit && !charts.cashflow && !charts.assets) {
    return <div className="f10-permission-tip">暂无可视化财务数据</div>;
  }

  return (
    <div className="finance-overview">
      {charts.profitability && (
        <FinanceChartCard title="盈利能力趋势" description="年度 · 百分比">
          <TrendChart data={charts.profitability} labels={labels} />
        </FinanceChartCard>
      )}
      {charts.revenueProfit && (
        <FinanceChartCard title="收入与利润" description={`年度 · 亿元 · ${currency}`}>
          <BarLineChart data={charts.revenueProfit} labels={labels} />
        </FinanceChartCard>
      )}
      {charts.cashflow && (
        <FinanceChartCard title="现金流结构" description={`年度 · 亿元 · ${currency}`}>
          <BarLineChart data={charts.cashflow} labels={labels} />
        </FinanceChartCard>
      )}
      {charts.assets && (
        <FinanceChartCard
          title="资产结构"
          description="主要资产占总资产比例"
          wide
        >
          <AssetStructureChart data={charts.assets} labels={labels} />
        </FinanceChartCard>
      )}
    </div>
  );
}
