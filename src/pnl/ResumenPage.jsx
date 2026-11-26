import { useMemo } from 'react'
import { usePnl, usePageFilters, useAbrir, useVerMovimientos } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, Empty, Aviso, Abrible, signo } from './ui'
import { MensualChart, BarrasH, COLORS } from './charts'
import { sumarAreas, esAreaNegocio, AREAS_NEGOCIO } from './measures'
import { clp, pct, notaPrestado, periodo } from './format'

// Filas de la matriz por área. `pct` marca las filas de porcentaje.
const FILAS = [
  { key: 'ventas', label: 'Ventas del área', linea: 'ventas' },
  { key: 'directo', label: 'Gasto directo', linea: 'directo' },
  { key: 'bruta', label: 'Utilidad bruta', strong: true, linea: 'bruta' },
  { key: 'margenBruto', label: 'Margen bruto %', pct: true },
  { key: 'indirecto', label: 'Gasto indirecto', linea: 'indirecto' },
  { key: 'utilidad', label: 'Utilidad del área', strong: true, linea: 'resultado' },
  { key: 'margen', label: 'Margen del área %', pct: true },
]

function BotonArea({ nombre, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={`Ver el estado de resultado de ${nombre}`}
      className="group/area text-inherit hover:text-accent-blue"
    >
      {children}
    </button>
  )
}

function MatrizAreas({ areas, total, onArea, onCifra }) {
  const columnas = [...areas, { sigla: 'Total', nombre: `Suma de ${areas.length === 1 ? '1 área' : `las ${areas.length}`}`, ...total, esTotal: true }]
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums border-separate border-spacing-0">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-surface text-left align-bottom border-b border-border py-2 pr-3">
              <span className="sr-only">Concepto</span>
            </th>
            {columnas.map((a) => {
              const titulo = (
                <>
                  <span className="block font-bold whitespace-nowrap">
                    {a.sigla}
                    {!a.esTotal && <span className="no-print text-accent-blue"> ›</span>}
                  </span>
                  <span className="block text-[11px] font-normal text-txt-secondary whitespace-nowrap">{a.nombre}</span>
                </>
              )
              return (
                <th key={a.sigla} scope="col" className={`text-right text-txt-primary border-b border-border py-2 px-3 ${a.esTotal ? 'bg-elevated rounded-t-lg' : ''}`}>
                  {a.esTotal ? titulo : <span className="inline-block text-right"><BotonArea nombre={a.nombre} onClick={() => onArea(a.nombre)}>{titulo}</BotonArea></span>}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {FILAS.map((f) => (
            <tr key={f.key}>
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
                    {f.pct ? (
                      pct(v)
                    ) : (
                      <Abrible value={v} onClick={() => onCifra(f, a)}>{clp(v)}</Abrible>
                    )}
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

// --- Semáforo ----------------------------------------------------------------

/** Margen de tolerancia bajo el presupuesto antes de marcar en rojo. */
const TOLERANCIA = 0.1

function semaforo(real, ppto) {
  if (!ppto) return { icono: '–', texto: 'Sin presupuesto', clase: 'text-txt-secondary border-border' }
  const dev = real - ppto
  if (dev >= 0) return { icono: '✓', texto: 'Cumple', clase: 'text-accent-green border-accent-green/50' }
  if (dev >= -TOLERANCIA * Math.abs(ppto))
    return { icono: '!', texto: 'Cerca', clase: 'text-accent-amber border-accent-amber/60' }
  return { icono: '✕', texto: 'Bajo', clase: 'text-accent-red border-accent-red/50' }
}

function Variacion({ actual, base }) {
  if (base == null || actual == null) return <span className="text-txt-secondary">—</span>
  const d = actual - base
  return (
    <span className={signo(d)}>
      {clp(d)}
      {/* Sin porcentaje al pasar de pérdida a ganancia (o al revés): no significa nada. */}
      {base * actual > 0 && <span className="block text-[11px]">{pct(d / Math.abs(base))}</span>}
    </span>
  )
}

/**
 * filas: [{ nombre, area?, strong?, ventas, prevVentas, utilidad, prevUtilidad, cmpUtilidad, pptoUtilidad }]
 */
function Marcador({ filas, prevYear, showPpto, onArea }) {
  const th = 'text-right font-semibold py-2 px-3 whitespace-nowrap'
  const td = 'text-right py-2 px-3 whitespace-nowrap align-top'
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-txt-secondary border-b border-border">
            <th className="text-left font-semibold py-2 pr-3">Área</th>
            <th className={th}>Ventas</th>
            {prevYear && <th className={th}>vs {prevYear}</th>}
            <th className={th}>Utilidad</th>
            {prevYear && <th className={th}>vs {prevYear}</th>}
            {showPpto && <th className={th}>Presupuesto utilidad</th>}
            {showPpto && <th className={th}>Desviación</th>}
            {showPpto && <th className="text-left font-semibold py-2 pl-3">Estado</th>}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => {
            const hayPpto = showPpto && !!f.pptoUtilidad
            const s = semaforo(f.cmpUtilidad, hayPpto ? f.pptoUtilidad : null)
            return (
              <tr key={f.nombre} className={`border-b border-border/60 ${f.strong ? 'bg-elevated/60 font-semibold' : ''}`}>
                <th scope="row" className={`text-left py-2 pr-3 pl-2 align-top text-txt-primary whitespace-nowrap ${f.strong ? 'font-semibold' : 'font-normal'}`}>
                  {f.area ? (
                    <BotonArea nombre={f.area} onClick={() => onArea(f.area)}>
                      {f.nombre} <span className="no-print text-accent-blue">›</span>
                    </BotonArea>
                  ) : (
                    f.nombre
                  )}
                </th>
                <td className={`${td} text-txt-primary`}>{f.ventas == null ? '—' : clp(f.ventas)}</td>
                {prevYear && <td className={td}><Variacion actual={f.ventas} base={f.prevVentas} /></td>}
                <td className={`${td} ${signo(f.utilidad)}`}>{clp(f.utilidad)}</td>
                {prevYear && <td className={td}><Variacion actual={f.utilidad} base={f.prevUtilidad} /></td>}
                {showPpto && <td className={`${td} text-txt-secondary`}>{hayPpto ? clp(f.pptoUtilidad) : '—'}</td>}
                {showPpto && <td className={td}><Variacion actual={hayPpto ? f.cmpUtilidad : null} base={hayPpto ? f.pptoUtilidad : null} /></td>}
                {showPpto && (
                  <td className="py-2 pl-3 align-top">
                    <span className={`inline-flex items-center gap-1.5 border rounded-full px-2 py-0.5 text-xs whitespace-nowrap ${s.clase}`}>
                      <b aria-hidden="true">{s.icono}</b>
                      {s.texto}
                    </span>
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** De la utilidad de las áreas al resultado de la empresa. */
function Puente({ e, onVer }) {
  const filas = e.generales.filter((g) => Math.round(g.neto) !== 0 || Math.round(g.gastos) !== 0)
  const max = Math.max(1, ...filas.map((g) => Math.abs(g.neto)))
  const haySin = Math.round(e.sinCentro.neto) !== 0

  const Total = ({ label, value, big, areas }) => (
    <div className={`flex items-center justify-between gap-4 rounded-lg bg-elevated px-3 py-2.5 ${big ? 'ring-1 ring-accent-blue/50' : ''}`}>
      <span className="text-txt-primary text-sm font-semibold">{label}</span>
      <span className={`tabular-nums font-bold ${big ? 'text-lg' : 'text-sm'} ${signo(value)}`}>
        <Abrible value={value} onClick={() => onVer(label, areas, value)}>{clp(value)}</Abrible>
      </span>
    </div>
  )

  return (
    <div className="space-y-2">
      <Total label="Utilidad de las 6 áreas" value={e.total.utilidad} areas={AREAS_NEGOCIO.map((a) => a.nombre)} />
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
                <td className={`text-right px-3 py-1.5 whitespace-nowrap ${signo(g.neto)}`}>
                  <Abrible value={g.neto} onClick={() => onVer(g.nombre, [g.nombre], g.neto)}>{clp(g.neto)}</Abrible>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <Total label="Total generales (ingresos − gastos)" value={e.general.neto} areas={e.generales.map((g) => g.nombre)} />
      {haySin && (
        <div className="flex justify-between gap-4 px-3 py-1.5 text-xs">
          <span className="text-txt-primary">
            Sin centro de negocio
            <span className="block text-[10px] text-txt-secondary">movimientos contables sin imputar</span>
          </span>
          <span className={`tabular-nums ${signo(e.sinCentro.neto)}`}>
            <Abrible value={e.sinCentro.neto} onClick={() => onVer('Sin centro de negocio', ['-'], e.sinCentro.neto)}>
              {clp(e.sinCentro.neto)}
            </Abrible>
          </span>
        </div>
      )}
      <Total label="Resultado de la empresa" value={e.resultado} big areas={[]} />
    </div>
  )
}

const SERIES_EMPRESA = [
  { name: 'Utilidad de las áreas', color: COLORS.ventas, get: (r) => r.total.utilidad },
  { name: 'Generales (neto)', color: COLORS.gasto, get: (r) => r.general.neto + r.sinCentro.neto },
  { name: 'Resultado empresa', color: COLORS.resultado, get: (r) => r.resultado },
]

const SERIES_SELECCION = [
  { name: 'Ventas', color: COLORS.ventas, get: (r) => r.sel.ventas },
  { name: 'Gastos del área', color: COLORS.gasto, get: (r) => -(r.sel.directo + r.sel.indirecto) },
  { name: 'Utilidad', color: COLORS.resultado, get: (r) => r.sel.utilidad },
]

export function Resumen() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('resumen-utilidad')
  const abrir = useAbrir()
  const ver = useVerMovimientos()
  const seleccion = filters.areas.filter(esAreaNegocio)
  const filtrado = seleccion.length > 0
  const cmpYears = engine.comparableYears(filters.years)

  const { e, cmp, ant, mensual } = useMemo(() => {
    // El filtro de área elige qué columnas se muestran; el cálculo es el mismo.
    const base = { ...filters, areas: [] }
    const a = engine.anterior(base)
    return {
      e: engine.estado(base),
      cmp: cmpYears.length ? engine.estado({ ...base, years: cmpYears }) : null,
      ant: a && { year: a.year, estado: engine.estado(a.filters) },
      mensual: engine.estadoMensual(base).map((m) => ({ ...m, sel: sumarAreas(m.areas, seleccion) })),
    }
  }, [engine, filters])

  const elegidas = (estado) => estado.areas.filter((a) => !filtrado || seleccion.includes(a.nombre))
  const areas = elegidas(e)
  const total = sumarAreas(e.areas, seleccion)

  const onArea = (nombre) =>
    abrir('eerr-area', { years: filters.years, months: filters.months, vista: filters.vista, areas: [nombre] })

  const periodoActual = { years: filters.years, months: filters.months, vista: filters.vista }
  const onCifra = (fila, columna) =>
    ver({
      titulo: `${fila.label.replace(' del área', '')} · ${columna.esTotal ? (filtrado ? 'áreas seleccionadas' : 'las 6 áreas') : columna.nombre}`,
      filtros: { ...periodoActual, areas: columna.esTotal ? areas.map((a) => a.nombre) : [columna.nombre] },
      linea: fila.linea,
      valor: columna[fila.key],
    })
  const onPuente = (titulo, nombres, valor) =>
    ver({ titulo, filtros: { ...periodoActual, areas: nombres }, linea: 'resultado', valor })

  const ventasTotales = e.total.ventas + e.general.ingresos + e.sinCentro.ingresos
  const porArea = areas
    .filter((a) => a.ventas || a.directo || a.indirecto)
    .map((a) => ({ area: a.sigla, bruta: a.bruta, utilidad: a.utilidad }))

  // --- marcador: cada área contra el año anterior y contra presupuesto
  const totalPrev = ant && sumarAreas(ant.estado.areas, seleccion)
  const totalCmp = cmp && sumarAreas(cmp.areas, seleccion)
  const porSigla = (estado, sigla) => estado?.areas.find((a) => a.sigla === sigla)
  const filaArea = (nombre, actual, prev, comparable, extra) => ({
    nombre,
    ventas: actual.ventas,
    prevVentas: prev?.ventas,
    utilidad: actual.utilidad,
    prevUtilidad: prev?.utilidad,
    cmpUtilidad: comparable?.utilidad,
    pptoUtilidad: comparable?.pUtilidad,
    ...extra,
  })
  const marcador = [
    ...areas.map((a) =>
      filaArea(a.sigla === a.nombre ? a.sigla : `${a.sigla} · ${a.nombre}`, a, porSigla(ant?.estado, a.sigla), porSigla(cmp, a.sigla), { area: a.nombre })
    ),
    filaArea(filtrado ? 'Total selección' : 'Total áreas', total, totalPrev, totalCmp, { strong: true }),
    ...(filtrado
      ? []
      : [
          {
            nombre: 'Generales (neto)',
            ventas: null,
            utilidad: e.general.neto,
            prevUtilidad: ant?.estado.general.neto,
            cmpUtilidad: cmp?.general.neto,
            pptoUtilidad: cmp?.general.pNeto,
          },
          {
            nombre: 'Resultado empresa',
            strong: true,
            ventas: ventasTotales,
            prevVentas: ant && ant.estado.total.ventas + ant.estado.general.ingresos + ant.estado.sinCentro.ingresos,
            utilidad: e.resultado,
            prevUtilidad: ant?.estado.resultado,
            cmpUtilidad: cmp?.resultado,
            pptoUtilidad: cmp?.pResultado,
          },
        ]),
  ]
  const showPpto = !!cmp
  const notaPpto = notaPrestado(engine.pptoPrestado, cmpYears, filters.months)

  return (
    <PageFrame
      page="resumen-utilidad"
      title="Utilidad por área"
      description={filtrado ? seleccion.join(' · ') : 'Ventas, márgenes y utilidad de cada área, y cuánto queda después de los gastos generales'}
      fields={['year', 'month', 'area', 'vista']}
      soloAreasNegocio
      actions={
        <button type="button" onClick={() => window.print()} className="btn">
          Imprimir / PDF
        </button>
      }
    >
      {mensual.length === 0 ? (
        <Panel>
          <Empty />
        </Panel>
      ) : (
        <>
          <div className={`kpis grid grid-cols-2 gap-3 ${filtrado ? 'lg:grid-cols-3' : 'lg:grid-cols-5'}`}>
            <Kpi
              title={filtrado ? 'Ventas selección' : 'Ventas totales'}
              value={filtrado ? total.ventas : ventasTotales}
              detail={filtrado ? undefined : `${clp(e.total.ventas)} en las 6 áreas`}
            />
            <Kpi title="Utilidad bruta áreas" value={total.bruta} signed detail={`Margen bruto ${pct(total.margenBruto)}`} />
            <Kpi title="Utilidad de las áreas" value={total.utilidad} signed highlight={filtrado} detail={`Margen ${pct(total.margen)}`} />
            {!filtrado && <Kpi title="Generales (neto)" value={e.general.neto} signed detail="Gerencias y centros generales" />}
            {!filtrado && (
              <Kpi
                title="Resultado empresa"
                value={e.resultado}
                signed
                highlight
                detail={ventasTotales > 0 ? `${pct(e.resultado / ventasTotales)} de las ventas` : undefined}
              />
            )}
          </div>

          <Panel
            title="Estado de resultado por área"
            subtitle="Haz clic en cualquier cifra para ver sus movimientos, o en el nombre del área para abrir su estado de resultado."
          >
            <MatrizAreas areas={areas} total={total} onArea={onArea} onCifra={onCifra} />
          </Panel>

          <Panel
            title="¿Cómo va cada área?"
            subtitle={`${periodo(filters)}${ant ? ` comparado con el mismo período de ${ant.year}` : ''}${showPpto ? ' y con el presupuesto' : ''}`}
          >
            <Marcador filas={marcador} prevYear={ant?.year} showPpto={showPpto} onArea={onArea} />
            <div className="mt-3 space-y-2">
              {showPpto && (
                <p className="text-txt-secondary text-xs">
                  ✓ Cumple: igual o sobre el presupuesto · ! Cerca: hasta {TOLERANCIA * 100}% bajo · ✕ Bajo: más de {TOLERANCIA * 100}% bajo.
                  Variaciones positivas = favorable. {notaPpto}
                </p>
              )}
              {!ant && <Aviso>Para comparar con el año anterior, elige un solo año que tenga datos del año previo.</Aviso>}
            </div>
          </Panel>

          <div className={`grid grid-cols-1 gap-4 items-start ${filtrado ? '' : 'xl:grid-cols-2'}`}>
            {!filtrado && (
              <Panel
                title="De la utilidad de las áreas al resultado empresa"
                subtitle="Los gastos de gerencias y centros generales se descuentan al final"
              >
                <Puente e={e} onVer={onPuente} />
              </Panel>
            )}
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

          <Panel title="Evolución mensual" subtitle={filtrado ? 'La línea punteada es la utilidad acumulada' : 'La línea punteada es el resultado empresa acumulado'}>
            <MensualChart rows={mensual} series={filtrado ? SERIES_SELECCION : SERIES_EMPRESA} />
          </Panel>

          <details className="card p-4 text-xs text-txt-secondary no-print">
            <summary className="cursor-pointer text-txt-primary font-semibold">¿Cómo se calcula?</summary>
            <ul className="list-disc pl-5 mt-3 space-y-1.5">
              <li><b className="text-txt-primary">Ventas del área:</b> cuentas de ingreso (grupo 3) imputadas a centros de negocio del área.</li>
              <li><b className="text-txt-primary">Gasto directo:</b> cuentas de gasto (grupo 4) clasificadas como directas: las de las obras y proyectos del área, salvo que se defina otra cosa para la cuenta.</li>
              <li><b className="text-txt-primary">Gasto indirecto:</b> el resto del gasto del área, principalmente su centro general (SSTGNR, INTGNR, TYPGNR…). Una obra llamada «General Prieto» es gasto directo.</li>
              <li><b className="text-txt-primary">Margen bruto %:</b> utilidad bruta ÷ ventas. Sin ventas no se calcula (—).</li>
              <li><b className="text-txt-primary">Generales:</b> ingresos y todo el gasto de los centros GNN (gerencias, administración, finanzas…) y GNR.</li>
              <li><b className="text-txt-primary">Resultado empresa:</b> utilidad de las 6 áreas + generales + movimientos sin centro. Cuadra con ingresos − gastos contables.</li>
              <li><b className="text-txt-primary">Año anterior:</b> los mismos meses; sin meses elegidos, hasta el último mes con movimientos.</li>
              <li><b className="text-txt-primary">Sin provisiones:</b> excluye la cuenta 3110101002.</li>
            </ul>
          </details>
        </>
      )}
    </PageFrame>
  )
}
