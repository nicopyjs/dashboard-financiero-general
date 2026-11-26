import { useMemo } from 'react'
import { usePnl, usePageFilters, useVerMovimientos, paramsDetalle } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, Empty, Abrible, signo } from './ui'
import { MensualChart, BarrasH, COLORS } from './charts'
import { TablaOrdenable, PanelDetalle } from './tables'
import { clp, pct } from './format'

const SERIES = [
  { name: 'Ventas', color: COLORS.ventas, get: (r) => r.ventas },
  { name: 'Gastos', color: COLORS.gasto, get: (r) => -r.gasto },
  { name: 'Resultado', color: COLORS.resultado, get: (r) => r.resultado },
]

// onVer(fila, línea, valor) abre los movimientos de esa cifra.
const columnas = (onVer) => {
  const cifra = (linea) => (v, f) => (
    <Abrible value={v} onClick={() => onVer(f, linea, v)}>{clp(v)}</Abrible>
  )
  return [
    { key: 'nombre', label: 'Centro de negocio', strong: true, truncate: true },
    { key: 'area', label: 'Área', nowrap: true },
    { key: 'ventas', label: 'Ventas', num: true, fmt: cifra('ventas') },
    { key: 'gasto', label: 'Gastos', num: true, fmt: cifra('gasto') },
    { key: 'resultado', label: 'Resultado', num: true, fmt: cifra('resultado'), tone: (v) => signo(v) },
    { key: 'margen', label: 'Margen', num: true, fmt: pct, tone: (v) => signo(v), csv: (f) => pct(f.margen) },
  ]
}

function Ranking({ data, color }) {
  if (!data.length) return <Empty />
  return <BarrasH data={data} category="nombre" width={190} series={[{ key: 'resultado', name: 'Resultado', color }]} />
}

export function Centros() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('resumen')
  const d = useMemo(() => engine.porCentro(filters), [engine, filters])
  const ver = useVerMovimientos()
  const onVer = (c, linea, valor) =>
    ver({
      titulo: `${{ ventas: 'Ventas', gasto: 'Gastos', resultado: 'Resultado' }[linea]} · ${c.nombre}`,
      filtros: {
        years: filters.years,
        months: filters.months,
        vista: filters.vista,
        ...(c.id ? { centros: [c.id] } : { areas: ['-'] }),
      },
      linea,
      valor,
    })

  const corto = (s) => (s.length > 30 ? `${s.slice(0, 29)}…` : s)
  const conCentro = d.centros.filter((c) => c.id).map((c) => ({ ...c, nombre: corto(c.nombre) }))
  const mejores = conCentro.filter((c) => c.resultado > 0).sort((a, b) => b.resultado - a.resultado).slice(0, 10)
  const peores = conCentro.filter((c) => c.resultado < 0).sort((a, b) => a.resultado - b.resultado).slice(0, 10)

  return (
    <PageFrame
      page="resumen"
      title="Centros de negocio"
      description="Ventas, gastos y resultado de cada obra, proyecto o centro"
      fields={['year', 'month', 'area', 'centro', 'vista']}
    >
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Ventas" value={d.total.ventas} />
        <Kpi title="Gastos" value={d.total.gasto} />
        <Kpi title="Resultado" value={d.total.resultado} signed highlight detail={`Margen ${pct(d.total.margen)}`} />
        <Kpi title="Centros con movimiento" value={conCentro.length} format={(n) => n.toLocaleString('es-CL')} />
      </div>

      <Panel title="Evolución mensual" subtitle="La línea punteada es el resultado acumulado">
        <MensualChart rows={d.mensual} series={SERIES} />
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
        <Panel title="10 centros con mayor resultado">
          <Ranking data={mejores} color={COLORS.resultado} />
        </Panel>
        <Panel title="10 centros con mayor pérdida">
          <Ranking data={peores} color={COLORS.gasto} />
        </Panel>
      </div>

      <Panel title="Todos los centros" subtitle="Haz clic en una cifra para ver sus movimientos; en un encabezado para ordenar">
        <TablaOrdenable
          columnas={columnas(onVer)}
          filas={d.centros}
          buscarEn={['nombre', 'area']}
          orden={{ key: 'resultado', dir: 'desc' }}
          archivo="centros-de-negocio-neb"
        />
      </Panel>

      <PanelDetalle title="Movimientos de la selección" params={{ ...paramsDetalle(filters), tp: 'all' }} />
    </PageFrame>
  )
}
