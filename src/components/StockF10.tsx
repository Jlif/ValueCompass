import { useEffect, useState } from 'react';
import { fetchFinance, FinanceData, METRIC_GROUPS } from '../services/finance';
import { fetchHkFinance, HK_METRIC_GROUPS } from '../services/hkFinance';
import { fetchIndustryMap, fetchInstrument, Instrument } from '../services/tickflow';
import type { Stock, StockQuote } from '../types';
import { currencyLabel } from '../utils/financePresentation';
import { CompanyProfile } from './finance/CompanyProfile';
import { FinanceTable } from './finance/FinanceTable';
import { FinancialOverview } from './finance/FinancialOverview';

interface Props {
  stock: Stock;
  quote: StockQuote | null;
}

type FinanceView = 'overview' | 'table';

export function StockF10({ stock, quote }: Props) {
  const [instrument, setInstrument] = useState<Instrument | null>(null);
  const [industry, setIndustry] = useState<string | null>(null);
  const [finance, setFinance] = useState<FinanceData | null>(null);
  const [financeError, setFinanceError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [financeView, setFinanceView] = useState<FinanceView>('overview');
  const isHongKong = stock.exchange === 'HK';

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setInstrument(null);
    setIndustry(null);
    setFinance(null);
    setFinanceError(null);
    setFinanceView('overview');

    const symbol = `${stock.code}.${stock.exchange}`;
    Promise.all([
      fetchInstrument(stock).catch(() => null),
      fetchIndustryMap()
        .then((map) => {
          const info = map[symbol];
          return info ? info.sw3 || info.sw2 || info.sw1 : null;
        })
        .catch(() => null),
      isHongKong
        ? fetchHkFinance(stock).catch((error) => {
            setFinanceError(String(error.message || error));
            return null;
          })
        : fetchFinance(stock).catch((error) => {
            setFinanceError(String(error.message || error));
            return null;
          }),
    ]).then(([nextInstrument, nextIndustry, nextFinance]) => {
      if (cancelled) return;
      setInstrument(nextInstrument);
      setIndustry(nextIndustry);
      setFinance(nextFinance);
      setLoading(false);
    });

    return () => {
      cancelled = true;
    };
  }, [stock.code, stock.exchange, isHongKong]);

  // Both adapters return five annual reports plus the latest report and its year-ago comparison.
  const allPeriods = finance ? Object.keys(finance.indicator).sort() : [];
  const periods = finance?.periodOrder ?? [
    ...allPeriods.filter((period) => period.endsWith('-12-31')).slice(-5),
    ...allPeriods.filter((period) => period.endsWith('-06-30')).slice(-2),
  ];
  const latestPeriod = finance?.latestPeriod ?? periods[periods.length - 1];
  const comparisonPeriod = finance?.comparisonPeriod;
  const metricGroups = isHongKong ? HK_METRIC_GROUPS : METRIC_GROUPS;
  const currencies = [
    ...new Set(
      Object.values(finance?.periods ?? {})
        .map((meta) => currencyLabel(meta.currency))
        .filter(Boolean)
    ),
  ];
  const currency = currencies[0] || (isHongKong ? 'HKD' : 'CNY');

  return (
    <div className="f10">
      {loading && <div className="f10-loading">加载中...</div>}
      {!loading && (
        <>
          <CompanyProfile
            stock={stock}
            quote={quote}
            instrument={instrument}
            industry={industry}
            finance={finance}
          />

          <div className="f10-section">
            <div className="f10-section-heading">
              <h3>
                关键财务数据
                <span className="f10-source">
                  {isHongKong ? '数据源: 东方财富港股 F10' : '数据源: 东方财富'}
                </span>
              </h3>
              <div className="finance-view-tabs" role="tablist" aria-label="财务数据视图">
                <button
                  type="button"
                  role="tab"
                  aria-selected={financeView === 'overview'}
                  className={`finance-view-tab ${financeView === 'overview' ? 'active' : ''}`}
                  onClick={() => setFinanceView('overview')}
                >
                  财务概览
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={financeView === 'table'}
                  className={`finance-view-tab ${financeView === 'table' ? 'active' : ''}`}
                  onClick={() => setFinanceView('table')}
                >
                  完整数据
                </button>
              </div>
            </div>

            {financeError ? (
              <div className="f10-permission-tip">财务数据加载失败: {financeError}</div>
            ) : !finance ? (
              <div className="f10-loading">加载中...</div>
            ) : periods.length === 0 ? (
              <div className="f10-permission-tip">暂无财务数据</div>
            ) : financeView === 'overview' ? (
              <FinancialOverview
                finance={finance}
                metricGroups={metricGroups}
                isHongKong={isHongKong}
                currency={currency}
              />
            ) : (
              <FinanceTable
                finance={finance}
                metricGroups={metricGroups}
                periods={periods}
                latestPeriod={latestPeriod}
                comparisonPeriod={comparisonPeriod}
              />
            )}
          </div>
        </>
      )}
    </div>
  );
}
