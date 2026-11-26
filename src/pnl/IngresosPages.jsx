import { useMemo } from 'react'
import { usePnl, usePageFilters, paramsDetalle } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, TreeTable, signo, Aviso } from './ui'
import { ComboMensual, BarrasH, COLORS } from './charts'
import { PanelDetalle } from './tables'
import { clp, pct } from './format'

const FIELDS = ['year', 'month', 'area', 'vista']

/** Texto bajo las tarjetas de desviación. */
export function usePeriodoComparable(years) {
  const { engine } = usePnl()
  const cmp = engine.comparableYears(years)
  if (!cmp.length) return { detalle: 'Sin presupuesto para este período', cmp }
  return { detalle: `Compara ${cmp.join(', ')} contra su presupuesto`, cmp }
}

export function Ingresos() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('ingresos')
  const total = useMemo(() => engine.totals(filters), [engine, filters])
  const monthly = useMemo(() => engine.aggregate(filters, ['year', 'month']), [engine, filters])
  const byArea = useMemo(
    () =>
      engine
        .aggregate(filters, ['area'])
        .filter((r) => r.ventasNeto !== 0)
        .map((r) => ({ ...r, area: r.area || 'Sin centro de negocio' }))
        .sort((a, b) => b.ventasNeto - a.ventasNeto),
    [engine, filters]
  )
  const { detalle, cmp } = usePeriodoComparable(filters.years)

  return (
    <PageFrame page="ingresos" title="Ingresos" description="Ventas netas contra presupuesto" fields={FIELDS}>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Ventas netas" value={total.ventasNeto} highlight />
        <Kpi title="Presupuesto ingresos" value={total.pptoIngresos || null} detail={cmp.length ? `Año ${cmp.join(', ')}` : 'Sin presupuesto'} />
        <Kpi title="Desviación ventas" value={total.desviacionVenta} signed detail={detalle} />
        <Kpi title="% desviación" value={total.pctDesviacionIngreso} format={pct} signed />
      </div>

      <Panel title="Ventas netas por mes" subtitle="Barras: ventas reales · Línea: presupuesto">
        <ComboMensual rows={monthly} realKey="ventasNeto" pptoKey="pptoIngresos" realLabel="Ventas" color={COLORS.ventas} />
      </Panel>

      <Panel title="Ventas netas por área">
        <BarrasH data={byArea} category="area" series={[{ key: 'ventasNeto', name: 'Ventas netas', color: COLORS.ventas }]} />
      </Panel>
    </PageFrame>
  )
}

export const ingresosColumns = [
  { label: 'Ventas netas', get: (m) => m.ventasNeto, fmt: clp },
  { label: 'Presupuesto', get: (m) => m.pptoIngresos || null, fmt: clp },
  { label: 'Desviación', get: (m) => m.desviacionVenta, fmt: clp, tone: (_m, v) => signo(v) },
  { label: '% desviación', get: (m) => m.pctDesviacionIngreso, fmt: pct, tone: (_m, v) => signo(v) },
]

export function IngresosDetalle() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('ingresos-detalle')
  const active = (r) => r.ventasNeto !== 0 || r.pptoIngresos !== 0
  const byArea = useMemo(() => engine.aggregate(filters, ['area']).filter(active), [engine, filters])
  const byTime = useMemo(
    () => engine.aggregate(filters, ['year', 'month', 'area']).filter(active),
    [engine, filters]
  )
  const levelsArea = useMemo(() => [{ key: 'area', label: 'Área' }], [])
  const levelsTime = useMemo(
    () => [
      { key: 'year', label: 'Año' },
      { key: 'month', label: 'Mes' },
      { key: 'area', label: 'Área' },
    ],
    []
  )
  const { cmp } = usePeriodoComparable(filters.years)

  return (
    <PageFrame page="ingresos-detalle" title="Detalle de ingresos" description="Por área, por mes y movimiento a movimiento" fields={FIELDS}>
      {cmp.length > 0 && <Aviso>La desviación considera solo los años con presupuesto ({cmp.join(', ')}).</Aviso>}
      <div className="grid grid-cols-1 2xl:grid-cols-2 gap-4 items-start">
        <Panel title="Por área">
          <TreeTable rows={byArea} levels={levelsArea} columns={ingresosColumns} />
        </Panel>
        <Panel title="Por año, mes y área">
          <TreeTable rows={byTime} levels={levelsTime} columns={ingresosColumns} firstColLabel="Año › Mes › Área" />
        </Panel>
      </div>
      <PanelDetalle title="Movimientos de ingreso" modes={['lineas']} params={{ ...paramsDetalle(filters), tp: 'ganancia' }} />
    </PageFrame>
  )
}
