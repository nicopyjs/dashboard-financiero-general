import { useMemo } from 'react'
import { usePnl, usePageFilters, useVerMovimientos, paramsDetalle } from './PnlProvider'
import { PageFrame } from './layout'
import { Panel, Kpi, Empty, Statement, Aviso } from './ui'
import { MensualChart, COLORS } from './charts'
import { PanelDetalle } from './tables'
import { AREAS_NEGOCIO, sumarAreas, esAreaNegocio } from './measures'
import { clp, pct, notaPrestado } from './format'
import { GRANOS, columnasPeriodo } from './periodos'
import { TablaDesglose, Segmentado } from './Desglose'

/** Nota sobre qué presupuesto se usa y qué parte del período cubre. */
function NotaPresupuesto({ filters, cmpYears }) {
  const { engine } = usePnl()
  const { years, months, centros, aliases } = filters
  if (centros.length || aliases.length)
    return <Aviso>El presupuesto no está separado por obra ni por alias: con esos filtros se oculta.</Aviso>
  if (!cmpYears.length)
    return <Aviso>No hay presupuesto para este período, por eso no se muestran presupuesto ni desviación.</Aviso>
  const parcial = !years.length || years.some((y) => !cmpYears.includes(y))
  const texto = [
    parcial ? `Presupuesto y desviación consideran solo ${cmpYears.join(', ')}.` : '',
    notaPrestado(engine.pptoPrestado, cmpYears, months),
  ].join(' ').trim()
  return texto ? <Aviso>{texto}</Aviso> : null
}

const subtitulo = (showPpto, prevYear) =>
  `Haz clic en una cifra para ver sus movimientos.${showPpto || prevYear ? ' Desviación y variación positivas = favorable.' : ''}`

/**
 * Línea sumada de las áreas elegidas. Una utilidad solo se muestra si el filtro
 * de tipo o alias no le quita gastos que le corresponden.
 */
function lineaVisible(engine, areas, f) {
  const calcular = (x) => sumarAreas(engine.estado(x).areas, areas)
  const linea = calcular(f)
  if (!f.tipos.length && !f.aliases.length) return linea
  const completo = calcular({ ...f, tipos: [], aliases: [] })
  const brutaOk = Math.abs(linea.directo - completo.directo) < 1
  const utilOk = brutaOk && Math.abs(linea.indirecto - completo.indirecto) < 1
  return {
    ...linea,
    bruta: brutaOk ? linea.bruta : null,
    margenBruto: brutaOk ? linea.margenBruto : null,
    pBruta: brutaOk ? linea.pBruta : null,
    utilidad: utilOk ? linea.utilidad : null,
    margen: utilOk ? linea.margen : null,
    pUtilidad: utilOk ? linea.pUtilidad : null,
  }
}

// Filas del desglose por período (mismo orden que la vista total).
const FILAS_DESGLOSE = [
  { key: 'ventas', pKey: 'pVentas', label: 'Ventas netas' },
  { key: 'directo', pKey: 'pDirecto', label: 'Gasto directo' },
  { key: 'moDirecta', label: 'Mano de obra directa', indent: 2 },
  { key: 'materiales', label: 'Materiales', indent: 2 },
  { key: 'bruta', pKey: 'pBruta', label: 'Utilidad bruta', strong: true },
  { key: 'margenBruto', label: 'Margen bruto %', pct: true },
  { key: 'indirecto', pKey: 'pIndirecto', label: 'Gasto indirecto' },
  { key: 'moIndirecta', label: 'Mano de obra indirecta', indent: 2 },
  { key: 'utilidad', pKey: 'pUtilidad', label: 'Utilidad del área', strong: true },
  { key: 'margen', label: 'Margen del área %', pct: true },
]

const COMPARAR = [
  { id: '', label: 'Solo real' },
  { id: 'ppto', label: 'Presupuesto' },
  { id: 'prev', label: 'Año anterior' },
]

export function EerrArea() {
  const { engine } = usePnl()
  const { filters, patch } = usePageFilters('eerr-area')
  const ver = useVerMovimientos()
  const areas = filters.areas.filter(esAreaNegocio)
  const cmpYears = engine.comparableYears(filters.years)
  const filtroGasto = filters.tipos.length > 0 || filters.aliases.length > 0

  const datos = useMemo(() => {
    const depurar = (f) => lineaVisible(engine, areas, f)
    const ant = engine.anterior(filters)
    return {
      real: depurar(filters),
      // Mismo cálculo restringido a los años con presupuesto.
      cmp: cmpYears.length ? depurar({ ...filters, years: cmpYears }) : null,
      prev: ant ? depurar(ant.filters) : null,
      prevYear: ant?.year,
      prevFilters: ant?.filters,
      mensual: engine
        .estadoMensual(filters)
        .map((m) => ({ ...m, sel: sumarAreas(m.areas, areas) }))
        .filter((m) => m.sel.ventas || m.sel.directo || m.sel.indirecto),
    }
  }, [engine, filters])
  const { real, cmp, prev, prevYear, prevFilters, mensual } = datos
  const utilOk = real.utilidad != null

  // El presupuesto solo se muestra si la selección tiene alguno.
  const showPpto = !!cmp && !!(cmp.pVentas || cmp.pDirecto || cmp.pIndirecto)
  const nombres = areas.length ? areas : AREAS_NEGOCIO.map((a) => a.nombre)
  const quien = areas.length ? areas.join(', ') : 'las 6 áreas'
  const fila = (label, key, pKey, extra) => {
    const abrir = (filtros, valor) => () =>
      ver({
        titulo: `${label.replace('de lo cual: ', '').replace(/^./, (c) => c.toUpperCase())} · ${quien}`,
        filtros: { ...filtros, areas: nombres },
        linea: key === 'utilidad' ? 'resultado' : key,
        valor,
      })
    return {
      label,
      real: real[key],
      ppto: showPpto && pKey ? cmp[pKey] : null,
      cmp: cmp?.[key],
      prev: prev?.[key],
      ver: abrir(filters, real[key]),
      verPrev: prevFilters && abrir(prevFilters, prev?.[key]),
      ...extra,
    }
  }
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

  // --- desglose por período: una columna por mes, trimestre, ... y el total
  const grano = GRANOS.find((g) => g.id === filters.desglose)
  const periodos = useMemo(
    () =>
      columnasPeriodo(filters, filters.desglose, engine.ultimoMes).map((p) => {
        const f = { ...filters, years: [p.year], months: p.months }
        const linea = lineaVisible(engine, areas, f)
        const prevYear = engine.years.includes(p.year - 1) && engine.ultimoMes[p.year - 1] ? p.year - 1 : null
        const conPpto = engine.pptoYears.includes(p.year)
        return {
          ...p,
          linea,
          ppto: conPpto ? linea : null,
          cmp: conPpto ? linea : null,
          prevYear,
          prev: prevYear ? lineaVisible(engine, areas, { ...f, years: [prevYear] }) : null,
        }
      }),
    [engine, filters]
  )
  const abrirCifra = (periodoTitulo) => (f, valor, year, months) =>
    ver({
      titulo: `${f.label} · ${quien} · ${periodoTitulo}`,
      filtros: { ...filters, years: year ? [year] : filters.years, months: months ?? filters.months, areas: nombres },
      linea: f.key === 'utilidad' ? 'resultado' : f.key,
      valor,
    })
  const columnasDesglose = grano
    ? [
        ...periodos.map((p) => ({ ...p, abrir: abrirCifra(`${p.titulo} (${p.detalle})`) })),
        {
          id: 'total',
          titulo: 'Total',
          detalle: 'selección',
          esTotal: true,
          linea: real,
          ppto: showPpto ? cmp : null,
          cmp,
          prev,
          prevYear,
          abrir: abrirCifra('total'),
        },
      ]
    : []
  // El gráfico sigue el mismo período que la tabla.
  const filasGrafico = grano
    ? periodos.map((p) => {
        const sel = { ventas: p.linea.ventas, directo: p.linea.directo, indirecto: p.linea.indirecto, utilidad: p.linea.utilidad }
        return { year: p.year, month: p.months[0], etiqueta: p.titulo, sel }
      })
    : mensual

  const series = [
    { name: 'Ventas netas', color: COLORS.ventas, get: (r) => r.sel.ventas },
    // En positivo para compararlo contra las ventas.
    {
      name: filtroGasto ? 'Gasto seleccionado' : 'Gasto directo e indirecto',
      color: COLORS.gasto,
      get: (r) => -(r.sel.directo + r.sel.indirecto),
    },
    ...(utilOk ? [{ name: 'Utilidad', color: COLORS.resultado, get: (r) => r.sel.utilidad }] : []),
  ]

  const obras = engine.centros.filter((c) => filters.centros.includes(c.id)).map((c) => c.nombre)
  const descripcion = obras.length
    ? obras.length > 2 ? `${obras.length} centros de negocio` : obras.join(' · ')
    : areas.length ? areas.join(' · ') : 'Las 6 áreas de negocio'

  return (
    <PageFrame
      page="eerr-area"
      title="Estado de resultado por área"
      description={descripcion}
      fields={['year', 'month', 'area', 'centro', 'tipo', 'alias', 'vista']}
      soloAreasNegocio
    >
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
        <Kpi title="Ventas netas" value={real.ventas} />
        <Kpi title="Utilidad bruta" value={real.bruta} signed detail={real.bruta == null ? 'Incompleta con este filtro' : `Margen bruto ${pct(real.margenBruto)}`} />
        <Kpi title="Utilidad del área" value={real.utilidad} signed highlight detail={utilOk ? `Margen ${pct(real.margen)}` : 'Incompleta con este filtro'} />
        <Kpi
          title={filtroGasto ? 'Gasto seleccionado' : 'Gasto total del área'}
          value={real.directo + real.indirecto}
          tone="text-txt-primary"
          detail={`Indirecto ${clp(real.indirecto)}`}
        />
      </div>

      {filtroGasto && (
        <Aviso tone="warn">
          Filtro de gasto activo: las ventas se mantienen. Las utilidades que quedarían incompletas se muestran como «—».
        </Aviso>
      )}
      <NotaPresupuesto filters={filters} cmpYears={cmpYears} />

      <Panel
        title={grano ? `Estado de resultado por ${grano.label.toLowerCase()}` : 'Estado de resultado'}
        subtitle={grano ? 'Haz clic en una cifra para ver sus movimientos. Diferencias positivas = favorable.' : subtitulo(showPpto, prevYear)}
      >
        <div className="flex flex-wrap items-center gap-4 mb-4">
          <Segmentado
            label="Ver por"
            options={[{ id: '', label: 'Total' }, ...GRANOS]}
            value={filters.desglose}
            onChange={(desglose) => patch({ desglose })}
          />
          {grano && (
            <Segmentado label="Comparar con" options={COMPARAR} value={filters.comparar} onChange={(comparar) => patch({ comparar })} />
          )}
        </div>
        {grano?.id === 'anio' && periodos.length === 1 && (
          <p className="text-txt-secondary text-xs mb-3">Para comparar años, marca más de uno en el filtro «Año».</p>
        )}
        {grano && filters.comparar === 'ppto' && (filters.centros.length > 0 || filters.aliases.length > 0) && (
          <p className="text-accent-amber text-xs mb-3">No hay presupuesto por obra ni por alias.</p>
        )}
        {grano ? (
          periodos.length ? (
            <TablaDesglose filas={FILAS_DESGLOSE} columnas={columnasDesglose} comparar={filters.comparar} />
          ) : (
            <Empty />
          )
        ) : mensual.length || showPpto ? (
          <Statement rows={rows} base={real.ventas} showPpto={showPpto} prevYear={prevYear} />
        ) : (
          <Empty />
        )}
      </Panel>

      <Panel
        title={grano ? `Resumen por ${grano.label.toLowerCase()}` : 'Resumen mensual'}
        subtitle={utilOk ? 'La línea punteada es la utilidad acumulada' : undefined}
      >
        <MensualChart rows={filasGrafico} series={series} acumulado={utilOk} />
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
  const ver = useVerMovimientos()
  const cmpYears = engine.comparableYears(filters.years)
  const e = useMemo(() => engine.estado(filters), [engine, filters])
  const cmp = useMemo(
    () => (cmpYears.length ? engine.estado({ ...filters, years: cmpYears }) : null),
    [engine, filters]
  )
  const ant = useMemo(() => {
    const a = engine.anterior(filters)
    return a && { year: a.year, filters: a.filters, estado: engine.estado(a.filters) }
  }, [engine, filters])
  const mensual = useMemo(() => engine.estadoMensual(filters), [engine, filters])

  const showPpto = !!cmp
  const deNegocio = AREAS_NEGOCIO.map((a) => a.nombre)
  const generales = engine.areas.filter((a) => !esAreaNegocio(a))
  // donde = [áreas, línea]: qué movimientos componen la fila.
  const fila = (label, donde, get, pget, extra) => {
    const abrir = (filtros, valor) => () =>
      ver({ titulo: label, filtros: { ...filtros, areas: donde[0] }, linea: donde[1], valor })
    return {
      label,
      real: get(e),
      ppto: cmp && pget ? pget(cmp) : null,
      cmp: cmp ? get(cmp) : null,
      prev: ant ? get(ant.estado) : null,
      ver: abrir(filters, get(e)),
      verPrev: ant && abrir(ant.filters, get(ant.estado)),
      ...extra,
    }
  }
  // Los márgenes de las áreas se miden sobre sus ventas; el resto, sobre las ventas totales.
  const deAreas = { base: e.total.ventas }
  const rows = [
    fila('Ventas de las áreas', [deNegocio, 'ventas'], (x) => x.total.ventas, (x) => x.total.pVentas, deAreas),
    fila('Gasto directo', [deNegocio, 'directo'], (x) => x.total.directo, (x) => x.total.pDirecto, deAreas),
    fila('Utilidad bruta', [deNegocio, 'bruta'], (x) => x.total.bruta, (x) => x.total.pBruta, { strong: true, ...deAreas }),
    fila('Gasto indirecto', [deNegocio, 'indirecto'], (x) => x.total.indirecto, (x) => x.total.pIndirecto, deAreas),
    fila('Utilidad de las áreas', [deNegocio, 'resultado'], (x) => x.total.utilidad, (x) => x.total.pUtilidad, { strong: true, ...deAreas }),
    fila('Ingresos de centros generales', [generales, 'ventas'], (x) => x.general.ingresos, (x) => x.general.pIngresos),
    fila('Gastos generales y gerencias', [generales, 'gasto'], (x) => x.general.gastos, (x) => x.general.pGastos),
    ...(Math.round(e.sinCentro.neto) !== 0
      ? [fila('Movimientos sin centro de negocio', [['-'], 'resultado'], (x) => x.sinCentro.neto, (x) => x.sinCentro.pNeto)]
      : []),
    fila('Resultado de la empresa', [[], 'resultado'], (x) => x.resultado, (x) => x.pResultado, { strong: true }),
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

      <NotaPresupuesto filters={filters} cmpYears={cmpYears} />

      <Panel title="Estado de resultado" subtitle={subtitulo(showPpto, ant?.year)}>
        {mensual.length ? <Statement rows={rows} base={ventas} showPpto={showPpto} prevYear={ant?.year} /> : <Empty />}
      </Panel>

      <Panel title="Resumen mensual" subtitle="La línea punteada es el resultado empresa acumulado">
        <MensualChart rows={mensual} series={SERIES_EMPRESA} />
      </Panel>
    </PageFrame>
  )
}
