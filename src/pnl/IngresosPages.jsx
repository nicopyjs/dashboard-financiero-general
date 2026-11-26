import { useMemo } from 'react'
import { usePnl, usePageFilters, paramsDetalle } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, TreeTable, signo, Aviso } from './ui'
import { ComboMensual, BarrasH, COLORS } from './charts'
import { PanelDetalle } from './tables'
import { clp, pct, notaPrestado } from './format'

const FIELDS = ['year', 'month', 'area', 'centro', 'vista']

/** Texto bajo las tarjetas de desviación. */
export function usePeriodoComparable({ years, months, centros, aliases }) {
  const { engine } = usePnl()
  if (centros.length || aliases.length) {
    const motivo = 'El presupuesto no está separado por obra ni por alias: con esos filtros no se compara.'
    return { detalle: 'Sin presupuesto con este filtro', prestado: motivo, nota: motivo, cmp: [] }
  }
  const cmp = engine.comparableYears(years)
  if (!cmp.length) return { detalle: 'Sin presupuesto para este período', cmp }
  const usados = [...new Set(cmp.map((y) => engine.pptoPrestado[y]?.base ?? y))].join(', ')
  const prestado = notaPrestado(engine.pptoPrestado, cmp, months)
  return {
    detalle: `Compara ${cmp.join(', ')} con el presupuesto ${usados}`,
    etiqueta: `Presupuesto ${usados}`,
    prestado,
    nota: [`La desviación considera ${cmp.join(', ')}.`, prestado].join(' ').trim(),
    cmp,
  }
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
  const { detalle, etiqueta, prestado } = usePeriodoComparable(filters)

  return (
    <PageFrame page="ingresos" title="Ingresos" description="Ventas netas contra presupuesto" fields={FIELDS}>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Ventas netas" value={total.ventasNeto} highlight />
        <Kpi title="Presupuesto ingresos" value={total.pptoIngresos || null} detail={etiqueta ?? 'Sin presupuesto'} />
        <Kpi title="Desviación ventas" value={total.desviacionVenta} signed detail={detalle} />
        <Kpi title="% desviación" value={total.pctDesviacionIngreso} format={pct} signed />
      </div>

      {prestado && <Aviso>{prestado}</Aviso>}

      <Panel title="Ventas netas por mes" subtitle="Barras: ventas reales · Línea: presupuesto">
        <ComboMensual rows={monthly} realKey="ventasNeto" pptoKey="pptoIngresos" realLabel="Ventas" color={COLORS.ventas} />
      </Panel>

      <Panel title="Ventas netas por área">
        <BarrasH data={byArea} category="area" series={[{ key: 'ventasNeto', name: 'Ventas netas', color: COLORS.ventas }]} />
      </Panel>

      <PanelDetalle title="Movimientos de ingreso" params={{ ...paramsDetalle(filters), tp: 'ganancia' }} />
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
  const { nota } = usePeriodoComparable(filters)

  return (
    <PageFrame page="ingresos-detalle" title="Detalle de ingresos" description="Por área, por mes y movimiento a movimiento" fields={FIELDS}>
      {nota && <Aviso>{nota}</Aviso>}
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
