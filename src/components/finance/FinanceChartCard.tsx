import type { ReactNode } from 'react';

interface Props {
  title: string;
  description: string;
  wide?: boolean;
  children: ReactNode;
}

export function FinanceChartCard({ title, description, wide = false, children }: Props) {
  return (
    <section className={`finance-chart-card ${wide ? 'wide' : ''}`}>
      <header className="finance-chart-header">
        <h4>{title}</h4>
        <span>{description}</span>
      </header>
      {children}
    </section>
  );
}
