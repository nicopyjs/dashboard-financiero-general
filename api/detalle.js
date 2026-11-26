import { loadModel } from './_lib/model.js'
import { fold } from './_lib/rules.js'

const MAX_ROWS = 3000
const MAX_PAGE = 10000

const list = (v) =>
  String(v ?? '')
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean)

const SORTS = {
  fecha: (a, b) => a.fecha.localeCompare(b.fecha),
  monto: (a, b) => a.monto - b.monto,
  centro: (a, b) => a.centro.localeCompare(b.centro, 'es'),
  cuenta: (a, b) => a.cuenta.localeCompare(b.cuenta, 'es'),
  comprobante: (a, b) => a.comprobante.localeCompare(b.comprobante, 'es', { numeric: true }),
}

/**
 * Líneas del estado de resultado. Cada una define qué movimientos la componen,
 * igual que src/pnl/measures.js. (t = tipo de gasto normalizado, a = alias)
 */
const directo = (l, t) => l.tp === 1 && t === 'gasto directo'
const LINEAS = {
  ventas: (l) => l.tp === 0,
  gasto: (l) => l.tp === 1,
  directo,
  indirecto: (l, t) => l.tp === 1 && t !== 'gasto directo',
  bruta: (l, t) => l.tp === 0 || directo(l, t),
  resultado: () => true,
  moDirecta: (l, t) => directo(l, t) && !!(l.flags & 2),
  materiales: (l, t, a) => directo(l, t) && a === 'materiales',
  moIndirecta: (l, t, a) => l.tp === 1 && t === 'gasto indirecto' && a === 'mano de obra indirecta',
}

/**
 * Drill-down sobre las líneas contables.
 * Query:
 *   mode   = comprobante (árbol de Detalle egresos)
 *          | cuenta (agrupado por centro y cuenta)
 *          | lineas (movimientos uno a uno, paginados)
 *   year, month, area, tg, cls, alias = listas separadas por "|"
 *   centro = códigos de centro de negocio separados por "|"
 *   linea  = una de LINEAS; en "area", "-" significa sin centro de negocio
 *   vista  = Financiero | Económico
 *   tp     = gasto | ganancia | all   (default: gasto en comprobante, all en el resto)
 *   soloGasto = 1: tg, cls y alias filtran solo gastos (los ingresos se mantienen)
 *   solo lineas: q (texto), sort, dir (asc|desc), page (desde 0), size
 */
export default async function handler(req, res) {
  try {
    const q = req.query ?? Object.fromEntries(new URL(req.url, 'http://x').searchParams)
    const mode = ['cuenta', 'lineas'].includes(q.mode) ? q.mode : 'comprobante'
    const m = await loadModel()
    const { areas, tiposGasto, clasifs, aliases } = m.dict

    const years = new Set(list(q.year).map(Number))
    const months = new Set(list(q.month).map(Number))
    const wantArea = new Set(list(q.area).map(fold))
    const wantTg = new Set(list(q.tg).map(fold))
    const wantCls = new Set(list(q.cls).map(fold))
    const wantAlias = new Set(list(q.alias).map(fold))
    const wantCentro = new Set(list(q.centro))
    const economico = fold(q.vista) === 'economico'
    const tp = q.tp ?? (mode === 'comprobante' ? 'gasto' : 'all')
    const soloGasto = q.soloGasto === '1'
    const linea = Object.hasOwn(LINEAS, q.linea) ? LINEAS[q.linea] : null
    const search = mode === 'lineas' ? fold(q.q) : ''

    const name = (arr, i) => (i >= 0 ? arr[i] : '')
    const groups = new Map()
    const rows = []
    let suma = 0

    for (const l of m.lines) {
      if (years.size && !years.has(l.y)) continue
      if (months.size && !months.has(l.m)) continue
      if (tp === 'gasto' && l.tp !== 1) continue
      if (tp === 'ganancia' && l.tp !== 0) continue
      if (economico && l.flags & 1) continue
      if (wantArea.size && !wantArea.has(fold(name(areas, l.area)) || '-')) continue
      if (linea && !linea(l, fold(name(tiposGasto, l.tg)), fold(name(aliases, l.alias)))) continue
      if (wantCentro.size && !wantCentro.has(l.centroId)) continue
      if (l.tp === 1 || !soloGasto) {
        if (wantTg.size && !wantTg.has(fold(name(tiposGasto, l.tg)))) continue
        if (wantCls.size && !wantCls.has(fold(name(clasifs, l.cls)))) continue
        if (wantAlias.size && !wantAlias.has(fold(name(aliases, l.alias)))) continue
      }

      const area = name(areas, l.area)
      const tg = name(tiposGasto, l.tg)
      const cls = name(clasifs, l.cls)
      const alias = name(aliases, l.alias)

      if (mode === 'lineas') {
        const comprobante = `${l.tipoDoc} ${l.numero}`
        if (search && !fold(`${comprobante} ${l.glosa} ${l.centro} ${l.cuenta} ${alias} ${area}`).includes(search)) continue
        suma += l.monto
        rows.push({
          fecha: l.date,
          comprobante,
          area,
          centro: l.centro,
          cuenta: l.cuenta,
          codigoCuenta: l.codigoCuenta,
          alias,
          tipoGasto: tg,
          glosa: l.glosa,
          monto: l.monto,
        })
        continue
      }

      suma += l.monto
      const key =
        mode === 'cuenta'
          ? `${tg}|${alias}|${l.centro}|${l.cuenta}`
          : `${l.y}|${l.m}|${area}|${tg}|${cls}|${l.info}`
      let g = groups.get(key)
      if (!g) {
        g =
          mode === 'cuenta'
            ? { tipoGasto: tg, alias, centro: l.centro, cuenta: l.cuenta, fecha: l.date, movimientos: 0, monto: 0 }
            : { year: l.y, month: l.m, area, tipoGasto: tg, clasif: cls, comprobante: l.info, fecha: l.date, monto: 0 }
        groups.set(key, g)
      }
      g.monto += l.monto
      if (mode === 'cuenta') g.movimientos++
      if (l.date > g.fecha) g.fecha = l.date
    }

    let out
    if (mode === 'lineas') {
      const cmp = SORTS[q.sort] ?? SORTS.fecha
      const sign = q.dir === 'asc' ? 1 : -1
      rows.sort((a, b) => sign * cmp(a, b) || Math.abs(b.monto) - Math.abs(a.monto))
      const size = Math.min(MAX_PAGE, Math.max(1, Number(q.size) || 50))
      const page = Math.max(0, Number(q.page) || 0)
      out = { total: rows.length, page, size, rows: rows.slice(page * size, (page + 1) * size) }
    } else {
      const all = [...groups.values()].sort((a, b) => Math.abs(b.monto) - Math.abs(a.monto))
      out = { total: all.length, truncated: all.length > MAX_ROWS, rows: all.slice(0, MAX_ROWS) }
    }

    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600')
    res.status(200).json({ mode, suma, ...out })
  } catch (err) {
    console.error('[api/detalle]', err)
    res.status(500).json({ error: err.message || 'Error al cargar el detalle' })
  }
}
