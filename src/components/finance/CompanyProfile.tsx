import type { Stock, StockQuote } from '../../types';
import type { FinanceData } from '../../services/finance';
import type { Instrument } from '../../services/tickflow';
import { currencyLabel } from '../../utils/financePresentation';
import { calculateMarketCap } from '../../utils/markets';

interface Props {
  stock: Stock;
  quote: StockQuote | null;
  instrument: Instrument | null;
  industry: string | null;
  finance: FinanceData | null;
}

function formatShares(value?: number): string {
  return value == null ? '-' : `${(value / 1e8).toFixed(2)} 亿股`;
}

function formatMarketCap(value: number | null, currency: string): string {
  if (value == null) return '-';
  if (value >= 1e12) return `${(value / 1e12).toFixed(2)} 万亿 ${currency}`;
  if (value >= 1e8) return `${(value / 1e8).toFixed(2)} 亿 ${currency}`;
  return `${value.toFixed(0)} ${currency}`;
}

export function CompanyProfile({ stock, quote, instrument, industry, finance }: Props) {
  const isHongKong = stock.exchange === 'HK';
  const marketCap = calculateMarketCap(instrument?.ext.total_shares, quote?.lastPrice);
  const marketCurrency = isHongKong ? 'HKD' : 'CNY';
  const currencies = [
    ...new Set(Object.values(finance?.periods ?? {}).map((meta) => currencyLabel(meta.currency))),
  ].filter(Boolean);
  const standards = [
    ...new Set(Object.values(finance?.periods ?? {}).map((meta) => meta.accountingStandard)),
  ].filter(Boolean);

  return (
    <div className="f10-section">
      <h3>公司概要</h3>
      <div className="f10-grid">
        <div className="f10-item"><span className="f10-label">市场</span><span className="f10-value">{isHongKong ? '港股' : 'A股'}</span></div>
        <div className="f10-item"><span className="f10-label">行业</span><span className="f10-value">{industry || '-'}</span></div>
        <div className="f10-item"><span className="f10-label">上市日期</span><span className="f10-value">{instrument?.ext.listing_date || '-'}</span></div>
        <div className="f10-item"><span className="f10-label">总股本</span><span className="f10-value">{formatShares(instrument?.ext.total_shares)}</span></div>
        <div className="f10-item"><span className="f10-label">流通股本</span><span className="f10-value">{formatShares(instrument?.ext.float_shares)}</span></div>
        <div className="f10-item"><span className="f10-label">总市值</span><span className="f10-value">{formatMarketCap(marketCap, marketCurrency)}</span></div>
        {isHongKong && (
          <>
            <div className="f10-item">
              <span className="f10-label">每手股数</span>
              <span className="f10-value">{instrument?.ext.lot_size ?? '-'}</span>
            </div>
            <div className="f10-item">
              <span className="f10-label">财报币种</span>
              <span className="f10-value">{currencies.join(' / ') || '-'}</span>
            </div>
            <div className="f10-item">
              <span className="f10-label">会计准则</span>
              <span className="f10-value">{standards.join(' / ') || '-'}</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
