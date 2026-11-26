// Motor de medidas. Replica las medidas del modelo "Análisis Estado de
// Resultado" sobre el cubo que entrega /api/pnl y arma el estado de resultado
// por área de negocio.
//
// Filas del cubo:      [año, mes, área, tipoPlan(0 ganancia / 1 gasto), tipoGasto, clasif, alias, flags, monto, centro]
// PPTO ganancias:      [año, mes, área, monto]
// PPTO gastos:         [año, mes, área, tipoGasto, clasif, monto]
// flags: 1 = cuenta excluida en la vista "Económico", 2 = cuenta de MO directa.
// Los índices de diccionario son -1 cuando el valor está en blanco.

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

/** Las áreas de negocio, en el orden en que se presentan. El resto es "general". */
export const AREAS_NEGOCIO = [
  { sigla: 'SST', nombre: 'Servicio técnico' },
  { sigla: 'RCT', nombre: 'Refacciones' },
  { sigla: 'INT', nombre: 'Instalaciones' },
  { sigla: 'TYP', nombre: 'TYP' },
  { sigla: 'RBP', nombre: 'Redes baja presión' },
  { sigla: 'ING', nombre: 'Ingeniería' },
]

const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

export const esAreaNegocio = (nombre) => AREAS_NEGOCIO.some((a) => fold(a.nombre) === fold(nombre))

export const emptyParts = () => ({
  ventas: 0, // Σ Monto_EERR de cuentas Ganancia
  gastoRaw: 0, // Σ Monto_EERR de cuentas Gasto (negativo)
  dir: 0,
  ind: 0,
  adm: 0,
  mat: 0, // Directo + alias MATERIALES
  moInd: 0, // Indirecto + alias MANO DE OBRA INDIRECTA
  moDir: 0, // cuenta 4510401003
  vCmp: 0, // ventas de años que tienen presupuesto
  gCmp: 0, // gastoRaw de años que tienen presupuesto
  pG: 0, // PPTO Ganancias
  pGasto: 0, // PPTO Gastos
  pDir: 0,
  pInd: 0,
  pAdm: 0,
})

const sumParts = (a, b) => {
  for (const k of Object.keys(b)) a[k] += b[k]
  return a
}

/** Razón o null cuando no hay base para calcularla. */
const ratio = (a, b) => (b > 0 ? a / b : null)

/**
 * Medidas a partir de las sumas parciales. Las desviaciones comparan solo los
 * años que tienen presupuesto y valen null cuando no hay presupuesto.
 */
export function derive(p) {
  const ventasNeto = p.ventas
  const gastoReal = -p.gastoRaw // GastoReal(+)
  const desviacionVenta = p.pG ? p.vCmp - p.pG : null
  const desviacionGasto = p.pGasto ? -p.gCmp - p.pGasto : null
  const resultadoOperacionalPst = p.pG - p.pDir

  return {
    ventasNeto,
    gastoReal,
    utilidadReal: ventasNeto - gastoReal,
    pptoIngresos: p.pG,
    pptoGastos: p.pGasto,
    desviacionVenta,
    pctDesviacionIngreso: desviacionVenta == null ? null : ratio(desviacionVenta, p.pG),
    desviacionGasto,
    pctDesviacionGasto: desviacionGasto == null ? null : ratio(desviacionGasto, p.pGasto),
    gastoDirecto: p.dir,
    gastoDirectoMO: p.moDir,
    gastoDirectoMateriales: p.mat,
    gastoIndirecto: p.ind,
    gastoIndirectoMO: p.moInd,
    gastoAdministrativo: p.adm,
    estadoResultadoEsperado: resultadoOperacionalPst - p.pInd,
  }
}

// --- Estado de resultado por área -------------------------------------------

/**
 * Línea de un área de negocio. Los gastos son negativos.
 * Gasto indirecto = todo el gasto del área que no es directo.
 */
export function lineaArea(p) {
  const l = {
    ventas: p.ventas,
    directo: p.dir,
    indirecto: p.gastoRaw - p.dir,
    moDirecta: p.moDir,
    materiales: p.mat,
    moIndirecta: p.moInd,
    pVentas: p.pG,
    pDirecto: -p.pDir,
    pIndirecto: -(p.pGasto - p.pDir),
  }
  l.bruta = l.ventas + l.directo
  l.utilidad = l.bruta + l.indirecto
  l.margenBruto = ratio(l.bruta, l.ventas)
  l.margen = ratio(l.utilidad, l.ventas)
  l.pBruta = l.pVentas + l.pDirecto
  l.pUtilidad = l.pBruta + l.pIndirecto
  return l
}

/** Suma líneas de área (todas si no hay selección por nombre). */
export function sumarAreas(areas, seleccion = []) {
  const total = lineaArea(emptyParts())
  for (const a of areas) {
    if (seleccion.length && !seleccion.includes(a.nombre)) continue
    for (const k of Object.keys(total)) if (typeof total[k] === 'number') total[k] += a[k] ?? 0
  }
  total.margenBruto = ratio(total.bruta, total.ventas)
  total.margen = ratio(total.utilidad, total.ventas)
  return total
}

/** Línea de un centro general (gerencias y centros generales de la empresa). */
function lineaGeneral(p) {
  return {
    ingresos: p.ventas,
    gastos: p.gastoRaw,
    neto: p.ventas + p.gastoRaw,
    pIngresos: p.pG,
    pGastos: -p.pGasto,
    pNeto: p.pG - p.pGasto,
  }
}

/**
 * filas: [{ area, _parts }] -> estado de resultado:
 * áreas de negocio, total de áreas, generales, sin centro y resultado empresa.
 */
function armarEstado(filas) {
  const porArea = new Map()
  const porGeneral = new Map()
  const sin = emptyParts()
  const totalAreas = emptyParts()
  const totalGen = emptyParts()

  for (const f of filas) {
    if (!f.area) {
      sumParts(sin, f._parts)
    } else if (esAreaNegocio(f.area)) {
      const k = fold(f.area)
      if (!porArea.has(k)) porArea.set(k, emptyParts())
      sumParts(porArea.get(k), f._parts)
      sumParts(totalAreas, f._parts)
    } else {
      if (!porGeneral.has(f.area)) porGeneral.set(f.area, emptyParts())
      sumParts(porGeneral.get(f.area), f._parts)
      sumParts(totalGen, f._parts)
    }
  }

  const areas = AREAS_NEGOCIO.map((a) => ({
    ...a,
    ...lineaArea(porArea.get(fold(a.nombre)) ?? emptyParts()),
  }))
  const total = lineaArea(totalAreas)
  const generales = [...porGeneral]
    .map(([nombre, p]) => ({ nombre, ...lineaGeneral(p) }))
    .sort((a, b) => a.neto - b.neto)
  const general = lineaGeneral(totalGen)
  const sinCentro = lineaGeneral(sin)

  return {
    areas,
    total,
    generales,
    general,
    sinCentro,
    resultado: total.utilidad + general.neto + sinCentro.neto,
    pResultado: total.pUtilidad + general.pNeto + sinCentro.pNeto,
  }
}

/**
 * Crea el motor sobre la respuesta de /api/pnl.
 *
 * filters = { years: number[], months: number[], areas: string[],
 *             vista: '' | 'Económico'   ('' = con provisiones)
 *             tipos: string[], clasifs: string[], aliases: string[], centros: string[] (códigos) }
 * Una lista vacía significa "sin filtrar".
 */
export function createEngine(data) {
  const { dict, cube, ppto } = data
  const centrosDict = dict.centros ?? []
  const nameOf = (arr, i) => (i >= 0 ? arr[i] : '')

  const aliasKind = dict.aliases.map((a) => {
    const f = fold(a)
    return f === 'materiales' ? 'mat' : f === 'mano de obra indirecta' ? 'moInd' : ''
  })
  const tgKind = dict.tiposGasto.map((t) => {
    const f = fold(t)
    return f === 'gasto directo' ? 'dir' : f === 'gasto indirecto' ? 'ind' : f === 'gasto administrativo' ? 'adm' : ''
  })

  const realYears = new Set(cube.map((r) => r[0]))
  const ultimoMes = {}
  for (const [y, m] of cube) if (!(ultimoMes[y] >= m)) ultimoMes[y] = m

  // Los años posteriores al último presupuesto se comparan contra ese mismo
  // presupuesto, mes a mes y solo hasta el último mes con movimientos.
  const propios = new Set([...ppto.ganancias, ...ppto.gastos].map((r) => r[0]))
  const base = propios.size ? Math.max(...propios) : null
  const pptoPrestado = {}
  const pptoGanancias = [...ppto.ganancias]
  const pptoGastos = [...ppto.gastos]
  for (const y of realYears) {
    if (base == null || y <= base) continue
    const hasta = ultimoMes[y]
    pptoPrestado[y] = { base, hasta }
    const copiar = (origen, destino) => {
      for (const r of origen) if (r[0] === base && r[1] <= hasta) destino.push([y, ...r.slice(1)])
    }
    copiar(ppto.ganancias, pptoGanancias)
    copiar(ppto.gastos, pptoGastos)
  }
  const pptoYears = new Set([...propios, ...Object.keys(pptoPrestado).map(Number)])

  const idsFor = (list, arr) => {
    if (!list?.length) return null
    const wanted = new Set(list.map(fold))
    const ids = new Set()
    arr.forEach((v, i) => wanted.has(fold(v)) && ids.add(i))
    return ids
  }

  function prepare(filters = {}) {
    return {
      years: filters.years?.length ? new Set(filters.years.map(Number)) : null,
      months: filters.months?.length ? new Set(filters.months.map(Number)) : null,
      areas: idsFor(filters.areas, dict.areas),
      tipos: idsFor(filters.tipos, dict.tiposGasto),
      clasifs: idsFor(filters.clasifs, dict.clasifs),
      aliases: idsFor(filters.aliases, dict.aliases),
      centros: filters.centros?.length
        ? new Set(centrosDict.flatMap((c, i) => (filters.centros.includes(c.id) ? [i] : [])))
        : null,
      economico: fold(filters.vista) === 'economico',
      // Tipo, clasificación y alias filtran solo los gastos; las ventas se mantienen.
      soloGasto: !!filters.soloGasto,
    }
  }

  /**
   * Agrega por las dimensiones de `groupBy` (subconjunto de
   * year | month | ym | area | tipo | clasif). Devuelve filas con las
   * dimensiones y las medidas ya derivadas.
   */
  function aggregate(filters, groupBy = []) {
    const f = prepare(filters)
    const groups = new Map()

    const bucket = (y, m, area, tipo, clasif) => {
      const dims = {}
      const parts = []
      for (const g of groupBy) {
        if (g === 'year') { dims.year = y; parts.push(y) }
        else if (g === 'month') { dims.month = m; parts.push(m) }
        else if (g === 'ym') { dims.ym = `${y}-${String(m).padStart(2, '0')}`; dims.year = y; dims.month = m; parts.push(dims.ym) }
        else if (g === 'area') { dims.area = nameOf(dict.areas, area); parts.push(area) }
        else if (g === 'tipo') { dims.tipo = nameOf(dict.tiposGasto, tipo); parts.push(tipo) }
        else if (g === 'clasif') { dims.clasif = nameOf(dict.clasifs, clasif); parts.push(clasif) }
      }
      const key = parts.join('|')
      let b = groups.get(key)
      if (!b) {
        b = { dims, p: emptyParts() }
        groups.set(key, b)
      }
      return b.p
    }

    const passTime = (y, m) => (!f.years || f.years.has(y)) && (!f.months || f.months.has(m))

    for (const [y, m, area, tp, tg, cls, alias, flags, monto, centro] of cube) {
      if (!passTime(y, m)) continue
      if (f.areas && !f.areas.has(area)) continue
      if (f.centros && !f.centros.has(centro)) continue
      if (tp === 1 || !f.soloGasto) {
        if (f.tipos && !f.tipos.has(tg)) continue
        if (f.clasifs && !f.clasifs.has(cls)) continue
        if (f.aliases && !f.aliases.has(alias)) continue
      }
      if (f.economico && flags & 1) continue

      const p = bucket(y, m, area, tg, cls)
      if (tp === 0) {
        p.ventas += monto
        if (pptoYears.has(y)) p.vCmp += monto
        continue
      }
      p.gastoRaw += monto
      if (pptoYears.has(y)) p.gCmp += monto
      const kind = tgKind[tg]
      if (kind) p[kind] += monto
      if (kind === 'dir' && aliasKind[alias] === 'mat') p.mat += monto
      if (kind === 'ind' && aliasKind[alias] === 'moInd') p.moInd += monto
      // Solo la parte directa: va como "de lo cual" bajo Gasto directo.
      if (kind === 'dir' && flags & 2) p.moDir += monto
    }

    // El presupuesto no está desagregado por centro ni por alias: con esos
    // filtros no se compara.
    const sinPpto = f.centros || f.aliases
    // Presupuesto de ganancias: sin relación con tipo de gasto, clasificación ni vista.
    for (const [y, m, area, monto] of sinPpto ? [] : pptoGanancias) {
      if (!passTime(y, m)) continue
      if (f.areas && !f.areas.has(area)) continue
      bucket(y, m, area, -1, -1).pG += monto
    }
    // Presupuesto de gastos.
    for (const [y, m, area, tg, cls, monto] of sinPpto ? [] : pptoGastos) {
      if (!passTime(y, m)) continue
      if (f.areas && !f.areas.has(area)) continue
      if (f.tipos && !f.tipos.has(tg)) continue
      if (f.clasifs && !f.clasifs.has(cls)) continue
      const p = bucket(y, m, area, tg, cls)
      p.pGasto += monto
      const kind = tgKind[tg]
      if (kind) p['p' + kind[0].toUpperCase() + kind.slice(1)] += monto
    }

    return [...groups.values()].map(({ dims, p }) => ({ ...dims, ...derive(p), _parts: p }))
  }

  /** Totales (sin agrupar). */
  function totals(filters) {
    const rows = aggregate(filters, [])
    return rows[0] ?? { ...derive(emptyParts()), _parts: emptyParts() }
  }

  // En el estado de resultado, tipo, clasificación y alias solo filtran gastos:
  // filtrar las ventas falsearía la utilidad.
  const baseEstado = ({ years, months, vista, tipos, clasifs, aliases, centros } = {}) => ({
    years, months, vista, tipos, clasifs, aliases, centros, soloGasto: true,
  })

  /** Estado de resultado del período. */
  function estado(filters) {
    return armarEstado(aggregate(baseEstado(filters), ['area']))
  }

  /** Estado de resultado mes a mes, ordenado. */
  function estadoMensual(filters) {
    const byYm = new Map()
    for (const r of aggregate(baseEstado(filters), ['ym', 'area'])) {
      if (!byYm.has(r.ym)) byYm.set(r.ym, [])
      byYm.get(r.ym).push(r)
    }
    return [...byYm]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([ym, filas]) => ({ ym, year: filas[0].year, month: filas[0].month, ...armarEstado(filas) }))
  }

  /** Años del filtro que se pueden comparar contra presupuesto. */
  function comparableYears(years) {
    return [...pptoYears].filter((y) => !years?.length || years.includes(y)).sort()
  }

  /**
   * Mismo período del año anterior. Solo con un año seleccionado. Sin meses
   * elegidos, el año en curso se compara hasta su último mes con movimientos.
   * Devuelve { year, filters } o null.
   */
  function anterior(filters) {
    if (filters.years?.length !== 1) return null
    const y = filters.years[0]
    if (!realYears.has(y) || !realYears.has(y - 1)) return null
    const months = filters.months?.length
      ? filters.months
      : Array.from({ length: ultimoMes[y] }, (_, i) => i + 1)
    return { year: y - 1, filters: { ...filters, years: [y - 1], months } }
  }

  /** Ventas y gasto por centro de negocio, y su serie mensual. */
  function porCentro(filters = {}) {
    const f = prepare(filters)
    const wantArea = filters.areas?.length ? new Set(filters.areas.map(fold)) : null
    const wantCentro = filters.centros?.length ? new Set(filters.centros) : null
    const centros = new Map()
    const meses = new Map()
    const total = { ventas: 0, gasto: 0 }

    for (const [y, m, , tp, , , , flags, monto, i = -1] of cube) {
      if (f.years && !f.years.has(y)) continue
      if (f.months && !f.months.has(m)) continue
      if (f.economico && flags & 1) continue
      const c = i >= 0 ? centrosDict[i] : { id: '', nombre: 'Sin centro de negocio', area: '' }
      if (wantArea && !wantArea.has(fold(c.area))) continue
      if (wantCentro && !wantCentro.has(c.id)) continue

      let row = centros.get(c.id)
      if (!row) centros.set(c.id, (row = { ...c, ventas: 0, gasto: 0 }))
      const ym = `${y}-${String(m).padStart(2, '0')}`
      let mes = meses.get(ym)
      if (!mes) meses.set(ym, (mes = { ym, year: y, month: m, ventas: 0, gasto: 0 }))
      const k = tp === 0 ? 'ventas' : 'gasto'
      row[k] += monto
      mes[k] += monto
      total[k] += monto
    }

    const fin = (r) => ({ ...r, resultado: r.ventas + r.gasto, margen: ratio(r.ventas + r.gasto, r.ventas) })
    return {
      centros: [...centros.values()].map(fin),
      mensual: [...meses.values()].sort((a, b) => a.ym.localeCompare(b.ym)).map(fin),
      total: fin(total),
    }
  }

  const sortEs = (arr) => [...arr].filter(Boolean).sort((a, b) => a.localeCompare(b, 'es'))
  const years = [...new Set([...realYears, ...pptoYears])].sort((a, b) => a - b)

  return {
    aggregate,
    totals,
    estado,
    estadoMensual,
    porCentro,
    comparableYears,
    anterior,
    ultimoMes,
    dict,
    centros: centrosDict,
    years,
    latestYear: realYears.size ? Math.max(...realYears) : years.at(-1),
    pptoYears: [...pptoYears].sort(),
    pptoPropios: [...propios].sort(),
    pptoPrestado,
    // Primero las áreas de negocio (en su orden), luego las generales.
    areas: [
      ...AREAS_NEGOCIO.map((a) => a.nombre),
      ...sortEs(dict.areas.filter((a) => !esAreaNegocio(a))),
    ],
    tiposGasto: sortEs(dict.tiposGasto),
    clasifs: sortEs(dict.clasifs),
    aliases: sortEs(dict.aliases),
  }
}
