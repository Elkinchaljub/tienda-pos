import { useEffect, useState } from 'react';
import { formatCOP, formatQty } from '../domain/money';
import type { ReportPreset } from '../domain/dates';
import type { Report } from '../domain/report';
import { loadReport } from '../services/reports';
import { Back, Button, Forbidden, Money } from './components';
import { messageOf, METHOD_LABEL } from './labels';
import { goBack, type Route } from './router';
import { useApp } from './state';

const PRESETS: { id: ReportPreset; label: string }[] = [
  { id: 'day', label: 'Hoy' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
];

export function Reports({ go }: { go: (route: Route) => void }) {
  const { user } = useApp();
  const [preset, setPreset] = useState<ReportPreset>('day');
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user || user.role !== 'owner') return;
    let cancel = false;
    setReport(null);
    void loadReport(user, preset)
      .then((next) => {
        if (!cancel) setReport(next);
      })
      .catch((err: unknown) => {
        if (!cancel) setError(messageOf(err));
      });
    return () => {
      cancel = true;
    };
  }, [preset, user]);

  if (!user) return null;
  if (user.role !== 'owner') return <Forbidden onBack={() => go({ name: 'pos' })} />;

  const max = Math.max(...(report?.byMethod.map((row) => row.total) ?? [1]), 1);

  return (
    <div className="stack" data-testid="reports">
      <Back title="Reportes" onBack={() => goBack({ name: 'more' }, go)} />
      <div className="chips">
        {PRESETS.map((item) => (
          <button key={item.id} type="button" className={preset === item.id ? 'chip on' : 'chip'} data-testid={`report-${item.id}`} onClick={() => setPreset(item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      {error && <p className="bad">{error}</p>}
      {!report && !error && <p className="muted">Cargando…</p>}
      {report && (
        <>
          <div className="grid">
            <div className="hero">
              <p className="muted">Ventas</p>
              <span className="big-money" data-testid="report-revenue">{formatCOP(report.revenue)}</span>
            </div>
            <div className="hero">
              <p className="muted">Ganancia</p>
              <span className="big-money" data-testid="report-profit">{formatCOP(report.profit)}</span>
            </div>
          </div>
          <div className="hero kvs">
            <div><span>Número de ventas</span><strong data-testid="report-count">{report.salesCount}</strong></div>
            <div><span>Ticket promedio</span><Money value={report.averageTicket} /></div>
            <div><span>Anuladas</span><strong>{report.voids}</strong></div>
          </div>
          <div className="hero stack">
            <strong>Por medio de pago</strong>
            {report.byMethod.length === 0 && <p className="muted">Todavía no hay ventas en este periodo.</p>}
            {report.byMethod.map((row) => (
              <div key={row.method}>
                <div className="kvs"><div><span>{METHOD_LABEL[row.method]}</span><Money value={row.total} /></div></div>
                <div className="bar-track"><div className="bar" style={{ width: `${(row.total / max) * 100}%` }} /></div>
              </div>
            ))}
          </div>
          <ProductRank title="Más vendidos" rows={report.top} />
          <ProductRank title="Menos vendidos" rows={report.bottom} />
          <div className="hero">
            <p className="muted">Valor del inventario a costo</p>
            <span className="big-money" data-testid="report-inventory">{formatCOP(report.inventoryCost)}</span>
          </div>
          <div className="hero kvs">
            <strong>Plata que salió</strong>
            <div><span>Gastos del negocio</span><Money value={report.gastosNegocio} /></div>
            <div><span>Gastos personales</span><Money value={report.gastosPersonales} /></div>
            <div><span>Retiros del dueño</span><Money value={report.retiros} /></div>
            <div><span>Compras</span><Money value={report.purchasesTotal} /></div>
            <div><span>Abonos de fiado</span><Money value={report.abonosCollected} /></div>
            <div><span>Te deben hoy</span><Money value={report.cartera} /></div>
          </div>
        </>
      )}
      <Button variant="ghost" onClick={() => go({ name: 'more' })}>Volver</Button>
    </div>
  );
}

function ProductRank({ title, rows }: { title: string; rows: Report['top'] }) {
  return (
    <div className="hero stack">
      <strong>{title}</strong>
      {rows.length === 0 && <p className="muted">Cuando vendas varios productos, aquí se ven.</p>}
      {rows.map((row) => (
        <div key={row.name} className="kvs">
          <div>
            <span>{row.name}</span>
            <strong>{formatQty(row.qty)} · {formatCOP(row.revenue)}</strong>
          </div>
        </div>
      ))}
    </div>
  );
}
