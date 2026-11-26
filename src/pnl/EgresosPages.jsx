import { useMemo } from 'react'
import { usePnl, usePageFilters, useDetalle, paramsDetalle } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, TreeTable, Aviso } from './ui'
import { ComboMensual, BarrasH, ApiladoMensual, COLORS } from './charts'
import { PanelDetalle } from './tables'
import { usePeriodoComparable } from './IngresosPages'
import { clp, pct, fecha, etiquetaMes } from './format'

const FIELDS = ['year', 'month', 'area', 'centro', 'tipo', 'clasif', 'alias', 'vista']

const hasGasto = (r) => r._parts.gastoRaw !== 0 || r._parts.pGasto !== 0

// Gastar sobre el presupuesto es desfavorable. Sin presupuesto, neutro.
const toneGasto = (v) =>
  v == null || Math.round(v * 1000) === 0 ? 'text-txt-secondary' : v < 0 ? 'text-accent-green' : 'text-accent-red'

const COLOR_TIPO = {
  'Gasto Directo': 'var(--viz-gasto)',
  'Gasto Indirecto': 'var(--viz-ventas)',
  'Gasto Administrativo': 'var(--viz-resultado)',
}

export function Egresos() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('egresos')
  const total = useMemo(() => engine.totals(filters), [engine, filters])
  const monthly = useMemo(() => engine.aggregate(filters, ['year', 'month']), [engine, filters])
  const byArea = useMemo(
    () =>
      engine
        .aggregate(filters, ['area'])
        .filter((r) => r.gastoReal !== 0)
        .map((r) => ({ ...r, area: r.area || 'Sin centro de negocio' }))
        .sort((a, b) => b.gastoReal - a.gastoReal),
    [engine, filters]
  )

  // Composición por tipo de gasto en cada mes.
  const { stacked, series } = useMemo(() => {
    const rows = engine
      .aggregate(filters, ['ym', 'tipo'])
      .filter((r) => r.gastoReal !== 0)
      .sort((a, b) => a.ym.localeCompare(b.ym))
    const label = etiquetaMes(rows)
    const tipos = [...new Set(rows.map((r) => r.tipo || 'Sin tipo'))].sort()
    const byYm = new Map()
    for (const r of rows) {
      const o = byYm.get(r.ym) ?? { mes: label(r) }
      const t = r.tipo || 'Sin tipo'
      o[t] = (o[t] ?? 0) + r.gastoReal
      byYm.set(r.ym, o)
    }
    return {
      stacked: [...byYm.values()],
      series: tipos.map((t) => ({ key: t, name: t, color: COLOR_TIPO[t] ?? COLORS.ppto })),
    }
  }, [engine, filters])

  const { detalle, etiqueta, prestado } = usePeriodoComparable(filters)

  return (
    <PageFrame page="egresos" title="Egresos" description="Gasto real contra presupuesto" fields={FIELDS}>
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Gasto real" value={total.gastoReal} highlight />
        <Kpi title="Presupuesto gastos" value={total.pptoGastos || null} detail={etiqueta ?? 'Sin presupuesto'} />
        <Kpi title="Desviación gasto" value={total.desviacionGasto} tone={toneGasto(total.pctDesviacionGasto)} detail={total.desviacionGasto == null ? detalle : 'Positiva = se gastó más de lo presupuestado'} />
        <Kpi title="% desviación" value={total.pctDesviacionGasto} format={pct} tone={toneGasto(total.pctDesviacionGasto)} />
      </div>

      {prestado && <Aviso>{prestado}</Aviso>}

      <Panel title="Gasto por mes" subtitle="Barras: gasto real · Línea: presupuesto">
        <ComboMensual rows={monthly} realKey="gastoReal" pptoKey="pptoGastos" realLabel="Gasto" color={COLORS.gasto} />
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <Panel title="Gasto real por área">
          <BarrasH data={byArea} category="area" series={[{ key: 'gastoReal', name: 'Gasto real', color: COLORS.gasto }]} />
        </Panel>
        <Panel title="Composición del gasto por tipo" subtitle="Pasa el cursor sobre un mes para ver montos y participación">
          <ApiladoMensual data={stacked} series={series} />
        </Panel>
      </div>

      <PanelDetalle title="Movimientos de gasto" params={{ ...paramsDetalle(filters), tp: 'gasto' }} />
    </PageFrame>
  )
}

const gastoColumns = [
  { label: 'Gasto real', get: (m) => m.gastoReal, fmt: clp, leaf: (l) => -l.monto },
  { label: 'Presupuesto', get: (m) => m.pptoGastos || null, fmt: clp },
  { label: 'Desviación', get: (m) => m.desviacionGasto, fmt: clp, tone: (m) => toneGasto(m.pctDesviacionGasto) },
  { label: '% desviación', get: (m) => m.pctDesviacionGasto, fmt: pct, tone: (m) => toneGasto(m.pctDesviacionGasto) },
]

// En las filas de comprobante solo se llena la columna de gasto real.
const columnsWithLeafSafe = gastoColumns.map((c) => ({
  ...c,
  fmt: (v) => (v === undefined ? '' : c.fmt(v)),
  leaf: c.leaf ?? (() => undefined),
}))

const comprobanteLabel = (l) => `${fecha(l.fecha)} · ${l.comprobante || '(Sin comprobante)'}`

export function EgresosDetalle() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('egresos-detalle')
  const detalle = useDetalle({ ...paramsDetalle(filters), mode: 'comprobante' })
  const rows = detalle.mode === 'comprobante' ? detalle.rows : []

  const byArea = useMemo(
    () => engine.aggregate(filters, ['area', 'tipo', 'clasif']).filter(hasGasto),
    [engine, filters]
  )
  const byTime = useMemo(
    () => engine.aggregate(filters, ['year', 'month', 'area', 'tipo', 'clasif']).filter(hasGasto),
    [engine, filters]
  )

  const levelsArea = useMemo(
    () => [
      { key: 'area', label: 'Área' },
      { key: 'tipo', label: 'Tipo de gasto' },
      { key: 'clasif', label: 'Clasificación' },
    ],
    []
  )
  const levelsTime = useMemo(
    () => [{ key: 'year', label: 'Año' }, { key: 'month', label: 'Mes' }, ...levelsArea],
    [levelsArea]
  )

  const leavesArea = useMemo(
    () => ({ items: rows, keyOf: (l) => `${l.area}|${l.tipoGasto}|${l.clasif}`, label: comprobanteLabel }),
    [rows]
  )
  const leavesTime = useMemo(
    () => ({
      items: rows,
      keyOf: (l) => `${l.year}|${l.month}|${l.area}|${l.tipoGasto}|${l.clasif}`,
      label: comprobanteLabel,
    }),
    [rows]
  )
  const { nota } = usePeriodoComparable(filters)

  return (
    <PageFrame page="egresos-detalle" title="Detalle de egresos" description="Del área al comprobante" fields={FIELDS}>
      {detalle.error && <Aviso tone="warn">No se pudo cargar el detalle por comprobante: {detalle.error}</Aviso>}
      {detalle.truncated && (
        <Aviso tone="warn">
          Hay {detalle.total.toLocaleString('es-CL')} comprobantes con estos filtros; en los árboles se muestran los 3.000 de
          mayor monto. Los totales están completos.
        </Aviso>
      )}
      {nota && <Aviso>{nota}</Aviso>}
      <Panel
        title="Por área, tipo y clasificación"
        subtitle={detalle.loading ? 'Cargando comprobantes…' : 'Despliega una clasificación para ver sus comprobantes con fecha'}
      >
        <TreeTable rows={byArea} levels={levelsArea} columns={columnsWithLeafSafe} leaves={leavesArea} firstColLabel="Área › Tipo › Clasificación" />
      </Panel>
      <Panel title="Por año y mes">
        <TreeTable rows={byTime} levels={levelsTime} columns={columnsWithLeafSafe} leaves={leavesTime} firstColLabel="Año › Mes › Área › …" />
      </Panel>
      <PanelDetalle title="Movimientos de gasto" modes={['lineas', 'cuenta']} params={{ ...paramsDetalle(filters), tp: 'gasto' }} />
    </PageFrame>
  )
}
