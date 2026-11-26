import { useMemo } from 'react'
import { usePnl, usePageFilters, paramsDetalle } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, Empty, Statement, Aviso } from './ui'
import { MensualChart, COLORS } from './charts'
import { PanelDetalle } from './tables'
import { AREAS_NEGOCIO, emptyParts, lineaArea, esAreaNegocio } from './measures'
import { clp, pct, notaPrestado } from './format'

/** Suma las líneas de las áreas seleccionadas (todas si no hay selección). */
function sumarAreas(estado, seleccion) {
  const elegidas = estado.areas.filter((a) => !seleccion.length || seleccion.includes(a.nombre))
  const total = lineaArea(emptyParts())
  for (const a of elegidas) {
    for (const k of Object.keys(total)) if (typeof total[k] === 'number') total[k] += a[k] ?? 0
  }
  total.margenBruto = total.ventas > 0 ? total.bruta / total.ventas : null
  total.margen = total.ventas > 0 ? total.utilidad / total.ventas : null
  return total
}

/** Nota sobre qué presupuesto se usa y qué parte del período cubre. */
function NotaPresupuesto({ years, cmpYears }) {
  const { engine } = usePnl()
  if (!cmpYears.length)
    return <Aviso>No hay presupuesto para este período, por eso no se muestran presupuesto ni desviación.</Aviso>
  const parcial = !years.length || years.some((y) => !cmpYears.includes(y))
  const texto = [
    parcial ? `Presupuesto y desviación consideran solo ${cmpYears.join(', ')}.` : '',
    notaPrestado(engine.pptoPrestado, cmpYears),
  ].join(' ').trim()
  return texto ? <Aviso>{texto}</Aviso> : null
}

export function EerrArea() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('eerr-area')
  const areas = filters.areas.filter(esAreaNegocio)
  const cmpYears = engine.comparableYears(filters.years)

  const real = useMemo(() => sumarAreas(engine.estado(filters), areas), [engine, filters])
  // Mismo cálculo restringido a los años con presupuesto.
  const cmp = useMemo(
    () => (cmpYears.length ? sumarAreas(engine.estado({ ...filters, years: cmpYears }), areas) : null),
    [engine, filters]
  )
  const mensual = useMemo(
    () =>
      engine
        .estadoMensual(filters)
        .map((m) => ({ ...m, sel: sumarAreas(m, areas) }))
        .filter((m) => m.sel.ventas || m.sel.directo || m.sel.indirecto),
    [engine, filters]
  )

  // El presupuesto solo se muestra si las áreas elegidas tienen alguno.
  // El presupuesto no está desagregado por alias de cuenta.
  const porAlias = filters.aliases.length > 0
  const showPpto = !porAlias && !!cmp && !!(cmp.pVentas || cmp.pDirecto || cmp.pIndirecto)
  const filtroGasto = porAlias || filters.tipos.length > 0
  const fila = (label, key, pKey, extra) => ({
    label,
    real: real[key],
    ppto: showPpto && pKey ? cmp[pKey] : null,
    cmp: cmp?.[key],
    ...extra,
  })
  const rows = [
    fila('Ventas netas', 'ventas', 'pVentas'),
    fila('Gasto directo', 'directo', 'pDirecto'),
    fila('de lo cual: mano de obra directa', 'moDirecta', null, { indent: 2 }),
    fila('de lo cual: materiales', 'materiales', null, { indent: 2 }),
    fila('Utilidad bruta', 'bruta', 'pBruta', { strong: true }),
    fila('Gasto indirecto', 'indirecto', 'pIndirecto'),
    fila('de lo cual: mano de obra indirecta', 'moIndirecta', null, { indent: 2 }),
    fila('Utilidad del área', 'utilidad', 'pUtilidad', { strong: true }),
  ]

  const series = useMemo(
    () => [
      { name: 'Ventas netas', color: COLORS.ventas, get: (r) => r.sel.ventas },
      // En positivo para compararlo contra las ventas.
      { name: 'Gasto directo e indirecto', color: COLORS.gasto, get: (r) => -(r.sel.directo + r.sel.indirecto) },
      { name: 'Utilidad', color: COLORS.resultado, get: (r) => r.sel.utilidad },
    ],
    []
  )

  const nombres = areas.length ? areas : AREAS_NEGOCIO.map((a) => a.nombre)

  return (
    <PageFrame
      page="eerr-area"
      title="Estado de resultado por área"
      description={areas.length ? areas.join(' · ') : 'Las 6 áreas de negocio'}
      fields={['year', 'month', 'area', 'tipo', 'alias', 'vista']}
      soloAreasNegocio
    >
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Ventas netas" value={real.ventas} />
        <Kpi title="Utilidad bruta" value={real.bruta} signed detail={`Margen bruto ${pct(real.margenBruto)}`} />
        <Kpi title="Utilidad del área" value={real.utilidad} signed highlight detail={`Margen ${pct(real.margen)}`} />
        <Kpi title="Gasto total del área" value={real.directo + real.indirecto} tone="text-txt-primary" detail={`Indirecto ${clp(real.indirecto)}`} />
      </div>

      {filtroGasto && (
        <Aviso tone="warn">
          Filtro de gasto activo: las ventas se mantienen y las utilidades descuentan solo el gasto seleccionado.
        </Aviso>
      )}
      {porAlias ? (
        <Aviso>El presupuesto no está separado por alias, por eso se oculta mientras ese filtro esté activo.</Aviso>
      ) : (
        <>
          <NotaPresupuesto years={filters.years} cmpYears={cmpYears} />
          {cmpYears.length > 0 && !showPpto && <Aviso>La selección no tiene presupuesto cargado.</Aviso>}
        </>
      )}

      <Panel title="Estado de resultado" subtitle={showPpto ? 'Desviación positiva = favorable' : undefined}>
        {mensual.length || showPpto ? <Statement rows={rows} base={real.ventas} showPpto={showPpto} /> : <Empty />}
      </Panel>

      <Panel title="Resumen mensual" subtitle="La línea punteada es la utilidad acumulada">
        <MensualChart rows={mensual} series={series} />
      </Panel>

      <PanelDetalle
        title="Detalle del área"
        params={{ ...paramsDetalle({ ...filters, areas: nombres }), tp: 'all', soloGasto: 1 }}
      />
    </PageFrame>
  )
}

const SERIES_EMPRESA = [
  { name: 'Utilidad de las áreas', color: COLORS.ventas, get: (r) => r.total.utilidad },
  { name: 'Generales (neto)', color: COLORS.gasto, get: (r) => r.general.neto + r.sinCentro.neto },
  { name: 'Resultado empresa', color: COLORS.resultado, get: (r) => r.resultado },
]

export function EerrEmpresa() {
  const { engine } = usePnl()
  const { filters } = usePageFilters('eerr-empresa')
  const cmpYears = engine.comparableYears(filters.years)
  const e = useMemo(() => engine.estado(filters), [engine, filters])
  const cmp = useMemo(
    () => (cmpYears.length ? engine.estado({ ...filters, years: cmpYears }) : null),
    [engine, filters]
  )
  const mensual = useMemo(() => engine.estadoMensual(filters), [engine, filters])

  const showPpto = !!cmp
  const fila = (label, get, pget, extra) => ({
    label,
    real: get(e),
    ppto: cmp && pget ? pget(cmp) : null,
    cmp: cmp ? get(cmp) : null,
    ...extra,
  })
  // Los márgenes de las áreas se miden sobre sus ventas; el resto, sobre las ventas totales.
  const deAreas = { base: e.total.ventas }
  const rows = [
    fila('Ventas de las áreas', (x) => x.total.ventas, (x) => x.total.pVentas, deAreas),
    fila('Gasto directo', (x) => x.total.directo, (x) => x.total.pDirecto, deAreas),
    fila('Utilidad bruta', (x) => x.total.bruta, (x) => x.total.pBruta, { strong: true, ...deAreas }),
    fila('Gasto indirecto', (x) => x.total.indirecto, (x) => x.total.pIndirecto, deAreas),
    fila('Utilidad de las áreas', (x) => x.total.utilidad, (x) => x.total.pUtilidad, { strong: true, ...deAreas }),
    fila('Ingresos de centros generales', (x) => x.general.ingresos, (x) => x.general.pIngresos),
    fila('Gastos generales y gerencias', (x) => x.general.gastos, (x) => x.general.pGastos),
    ...(Math.round(e.sinCentro.neto) !== 0
      ? [fila('Movimientos sin centro de negocio', (x) => x.sinCentro.neto, (x) => x.sinCentro.pNeto)]
      : []),
    fila('Resultado de la empresa', (x) => x.resultado, (x) => x.pResultado, { strong: true }),
  ]
  const ventas = e.total.ventas + e.general.ingresos + e.sinCentro.ingresos

  return (
    <PageFrame
      page="eerr-empresa"
      title="Estado de resultado empresa"
      description="Consolidado de áreas, centros generales y gerencias"
      fields={['year', 'month', 'vista']}
    >
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Ventas totales" value={ventas} />
        <Kpi title="Utilidad de las áreas" value={e.total.utilidad} signed detail={`Margen ${pct(e.total.margen)}`} />
        <Kpi title="Generales (neto)" value={e.general.neto} signed />
        <Kpi title="Resultado empresa" value={e.resultado} signed highlight detail={ventas > 0 ? `${pct(e.resultado / ventas)} de las ventas` : undefined} />
      </div>

      <NotaPresupuesto years={filters.years} cmpYears={cmpYears} />

      <Panel title="Estado de resultado" subtitle={showPpto ? 'Desviación positiva = favorable' : undefined}>
        {mensual.length ? <Statement rows={rows} base={ventas} showPpto={showPpto} /> : <Empty />}
      </Panel>

      <Panel title="Resumen mensual" subtitle="La línea punteada es el resultado empresa acumulado">
        <MensualChart rows={mensual} series={SERIES_EMPRESA} />
      </Panel>
    </PageFrame>
  )
}
