import { useMemo } from 'react'
import { usePnl, usePageFilters } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, Empty, signo } from './ui'
import { MensualChart, BarrasH, COLORS } from './charts'
import { clp, pct } from './format'

// Filas de la matriz por área. `pct` marca las filas de porcentaje.
const FILAS = [
  { key: 'ventas', label: 'Ventas del área' },
  { key: 'directo', label: 'Gasto directo' },
  { key: 'bruta', label: 'Utilidad bruta', strong: true },
  { key: 'margenBruto', label: 'Margen bruto %', pct: true },
  { key: 'indirecto', label: 'Gasto indirecto' },
  { key: 'utilidad', label: 'Utilidad del área', strong: true },
  { key: 'margen', label: 'Margen del área %', pct: true },
]

function MatrizAreas({ areas, total }) {
  const columnas = [...areas, { sigla: 'Total áreas', nombre: 'Suma de las 6', ...total, esTotal: true }]
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-surface text-left align-bottom border-b border-border py-2 pr-3">
              <span className="sr-only">Concepto</span>
            </th>
            {columnas.map((a) => (
              <th key={a.sigla} scope="col" className={`text-right border-b border-border py-2 px-3 ${a.esTotal ? 'bg-elevated rounded-t-lg' : ''}`}>
                <span className="block text-txt-primary font-bold whitespace-nowrap">{a.sigla}</span>
                <span className="block text-[11px] font-normal text-txt-secondary whitespace-nowrap">{a.nombre}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {FILAS.map((f) => (
            <tr key={f.key} className="group">
              <th
                scope="row"
                className={`sticky left-0 z-10 text-left whitespace-nowrap border-b border-border/60 py-2.5 pr-3 pl-2 ${
                  f.strong ? 'bg-elevated font-semibold text-txt-primary' : `bg-surface font-normal ${f.pct ? 'text-txt-secondary text-xs italic' : 'text-txt-primary'}`
                }`}
              >
                {f.label}
              </th>
              {columnas.map((a) => {
                const v = a[f.key]
                const color = f.strong || f.pct ? signo(v) : 'text-txt-primary'
                return (
                  <td
                    key={a.sigla}
                    className={`text-right whitespace-nowrap border-b border-border/60 py-2.5 px-3 ${color} ${f.strong ? 'font-semibold bg-elevated' : ''} ${a.esTotal ? 'bg-elevated font-semibold' : ''} ${f.pct ? 'text-xs' : ''}`}
                  >
                    {f.pct ? pct(v) : clp(v)}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** De la utilidad de las áreas al resultado de la empresa. */
function Puente({ e }) {
  const filas = [
    ...e.generales.filter((g) => Math.round(g.neto) !== 0 || Math.round(g.gastos) !== 0),
  ]
  const max = Math.max(1, ...filas.map((g) => Math.abs(g.neto)))
  const haySin = Math.round(e.sinCentro.neto) !== 0

  const Total = ({ label, value, big }) => (
    <div className={`flex items-center justify-between gap-4 rounded-lg bg-elevated px-3 py-2.5 ${big ? 'ring-1 ring-accent-blue/50' : ''}`}>
      <span className="text-txt-primary text-sm font-semibold">{label}</span>
      <span className={`tabular-nums font-bold ${big ? 'text-lg' : 'text-sm'} ${signo(value)}`}>{clp(value)}</span>
    </div>
  )

  return (
    <div className="space-y-2">
      <Total label="Utilidad de las 6 áreas" value={e.total.utilidad} />
      {filas.length === 0 && <p className="text-txt-secondary text-xs px-3">Sin movimientos en centros generales.</p>}
      {filas.length > 0 && (
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-txt-secondary">
              <th className="text-left font-semibold px-3 py-1">Centros generales y gerencias</th>
              <th className="hidden sm:table-cell w-2/5"><span className="sr-only">Peso relativo</span></th>
              <th className="text-right font-semibold px-3 py-1">Neto</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((g) => (
              <tr key={g.nombre} className="border-t border-border/60">
                <th scope="row" className="text-left font-normal text-txt-primary px-3 py-1.5">
                  {g.nombre}
                  {Math.round(g.ingresos) !== 0 && (
                    <span className="block text-[10px] text-txt-secondary">
                      incluye ingresos por {clp(g.ingresos)}
                    </span>
                  )}
                </th>
                <td className="hidden sm:table-cell py-1.5">
                  <div className="h-2 rounded-full bg-elevated overflow-hidden" aria-hidden="true">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${(Math.abs(g.neto) / max) * 100}%`, background: g.neto < 0 ? COLORS.gasto : COLORS.resultado }}
                    />
                  </div>
                </td>
                <td className={`text-right px-3 py-1.5 whitespace-nowrap ${signo(g.neto)}`}>{clp(g.neto)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Total label="Total generales (ingresos − gastos)" value={e.general.neto} />
      {haySin && (
        <div className="flex justify-between gap-4 px-3 py-1.5 text-xs">
          <span className="text-txt-primary">
            Sin centro de negocio
            <span className="block text-[10px] text-txt-secondary">movimientos contables sin imputar</span>
          </span>
          <span className={`tabular-nums ${signo(e.sinCentro.neto)}`}>{clp(e.sinCentro.neto)}</span>
        </div>
      )}
      <Total label="Resultado de la empresa" value={e.resultado} big />
    </div>
  )
}

const SERIES = [
  { name: 'Utilidad de las áreas', color: COLORS.ventas, get: (r) => r.total.utilidad },
  { name: 'Generales (neto)', color: COLORS.gasto, get: (r) => r.general.neto + r.sinCentro.neto },
  { name: 'Resultado empresa', color: COLORS.resultado, get: (r) => r.resultado },
]

export function Resumen() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('resumen-utilidad')
  const e = useMemo(() => engine.estado(filters), [engine, filters])
  const mensual = useMemo(() => engine.estadoMensual(filters), [engine, filters])

  const ventasTotales = e.total.ventas + e.general.ingresos + e.sinCentro.ingresos
  const porArea = e.areas
    .filter((a) => a.ventas || a.directo || a.indirecto)
    .map((a) => ({ area: a.sigla, bruta: a.bruta, utilidad: a.utilidad }))

  return (
    <PageFrame
      page="resumen-utilidad"
      title="Utilidad por área"
      description="Ventas, márgenes y utilidad de cada área, y cuánto queda después de los gastos generales"
      fields={['year', 'month', 'vista']}
    >
      {mensual.length === 0 ? (
        <Panel>
          <Empty />
        </Panel>
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Kpi title="Ventas totales" value={ventasTotales} detail={`${clp(e.total.ventas)} en las 6 áreas`} />
            <Kpi title="Utilidad bruta áreas" value={e.total.bruta} signed detail={`Margen bruto ${pct(e.total.margenBruto)}`} />
            <Kpi title="Utilidad de las áreas" value={e.total.utilidad} signed detail={`Margen ${pct(e.total.margen)}`} />
            <Kpi title="Generales (neto)" value={e.general.neto} signed detail="Gerencias y centros generales" />
            <Kpi
              title="Resultado empresa"
              value={e.resultado}
              signed
              highlight
              detail={ventasTotales > 0 ? `${pct(e.resultado / ventasTotales)} de las ventas` : undefined}
            />
          </div>

          <Panel
            title="Estado de resultado por área"
            subtitle="Ventas − gasto directo = utilidad bruta · utilidad bruta − gasto indirecto = utilidad del área"
          >
            <MatrizAreas areas={e.areas} total={e.total} />
          </Panel>

          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-start">
            <Panel
              title="De la utilidad de las áreas al resultado empresa"
              subtitle="Los gastos de gerencias y centros generales se descuentan al final"
            >
              <Puente e={e} />
            </Panel>
            <Panel title="Utilidad bruta y utilidad por área">
              <BarrasH
                data={porArea}
                category="area"
                width={44}
                series={[
                  { key: 'bruta', name: 'Utilidad bruta', color: COLORS.ventas },
                  { key: 'utilidad', name: 'Utilidad del área', color: COLORS.resultado },
                ]}
              />
            </Panel>
          </div>

          <Panel title="Evolución mensual" subtitle="La línea punteada es el resultado empresa acumulado">
            <MensualChart rows={mensual} series={SERIES} />
          </Panel>

          <details className="card p-4 text-xs text-txt-secondary">
            <summary className="cursor-pointer text-txt-primary font-semibold">¿Cómo se calcula?</summary>
            <ul className="list-disc pl-5 mt-3 space-y-1.5">
              <li><b className="text-txt-primary">Ventas del área:</b> cuentas de ingreso (grupo 3) imputadas a centros de negocio del área.</li>
              <li><b className="text-txt-primary">Gasto directo:</b> cuentas de gasto (grupo 4) clasificadas como directas: las de las obras y proyectos del área, salvo que el plan de cuentas defina otra cosa.</li>
              <li><b className="text-txt-primary">Gasto indirecto:</b> el resto del gasto del área, principalmente su centro general (SSTGNR, INTGNR, TYPGNR…). Una obra llamada «General Prieto» es gasto directo.</li>
              <li><b className="text-txt-primary">Margen bruto %:</b> utilidad bruta ÷ ventas. Sin ventas no se calcula (—).</li>
              <li><b className="text-txt-primary">Generales:</b> ingresos y todo el gasto de los centros GNN (gerencias, administración, finanzas…) y GNR.</li>
              <li><b className="text-txt-primary">Resultado empresa:</b> utilidad de las 6 áreas + generales + movimientos sin centro. Cuadra con ingresos − gastos contables.</li>
              <li><b className="text-txt-primary">Sin provisiones:</b> excluye la cuenta 3110101002.</li>
            </ul>
          </details>
        </>
      )}
    </PageFrame>
  )
}
