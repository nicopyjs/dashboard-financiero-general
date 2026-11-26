import { useEffect, useMemo, useState } from 'react'
import { useDetalle, fetchJson } from './PnlProvider'
import { Empty, Panel, signo } from './ui'
import { clp, fecha } from './format'

const PAGE_SIZE = 50
const EXPORT_MAX = 10000

// --- Exportación -------------------------------------------------------------

/** CSV para Excel en español (separador ";" y BOM). */
export function descargarCsv(nombre, columnas, filas) {
  const celda = (v) => {
    if (typeof v === 'number') return String(Math.round(v))
    let s = String(v ?? '')
    // Evita que Excel interprete un texto como fórmula.
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
    return `"${s.replace(/"/g, '""')}"`
  }
  const lineas = [
    columnas.map((c) => celda(c.label)).join(';'),
    ...filas.map((f) => columnas.map((c) => celda(c.csv ? c.csv(f) : f[c.key])).join(';')),
  ]
  const url = URL.createObjectURL(new Blob(['﻿' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombre}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

// --- Piezas comunes ----------------------------------------------------------

function Encabezado({ columnas, sort, onSort }) {
  return (
    <thead>
      <tr>
        {columnas.map((c) => (
          <th
            key={c.key}
            className={c.num ? 'text-right' : 'text-left'}
            aria-sort={sort.key === c.key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
          >
            {c.sortable === false ? (
              c.label
            ) : (
              <button
                type="button"
                onClick={() => onSort(c.key)}
                className="uppercase tracking-wider font-semibold hover:text-txt-primary"
              >
                {c.label} {sort.key === c.key ? (sort.dir === 'asc' ? '▲' : '▼') : ''}
              </button>
            )}
          </th>
        ))}
      </tr>
    </thead>
  )
}

function Celdas({ columnas, fila }) {
  return columnas.map((c) => {
    const v = fila[c.key]
    const texto = c.fmt ? c.fmt(v, fila) : v || '—'
    return (
      <td
        key={c.key}
        title={c.truncate ? String(v ?? '') : undefined}
        className={`${c.num ? 'text-right whitespace-nowrap' : ''} ${c.truncate ? 'truncate max-w-[260px]' : ''} ${c.nowrap ? 'whitespace-nowrap' : ''} ${c.tone ? c.tone(v, fila) : c.strong ? 'text-txt-primary' : 'text-txt-secondary'}`}
      >
        {texto}
      </td>
    )
  })
}

function Paginador({ page, total, size, onPage }) {
  const paginas = Math.max(1, Math.ceil(total / size))
  if (paginas <= 1) return null
  return (
    <div className="flex items-center justify-between gap-3 mt-3">
      <button type="button" className="btn" disabled={page <= 0} onClick={() => onPage(page - 1)}>
        ← Anterior
      </button>
      <span className="text-txt-secondary text-xs tabular-nums">
        Página {page + 1} de {paginas.toLocaleString('es-CL')}
      </span>
      <button type="button" className="btn" disabled={page >= paginas - 1} onClick={() => onPage(page + 1)}>
        Siguiente →
      </button>
    </div>
  )
}

const toggleSort = (s, key) => ({ key, dir: s.key === key && s.dir === 'desc' ? 'asc' : 'desc' })

/** Tabla local con búsqueda, orden, paginación y descarga. */
export function TablaOrdenable({ columnas, filas, buscarEn, orden, archivo }) {
  const [q, setQ] = useState('')
  const [sort, setSort] = useState(orden)
  const [page, setPage] = useState(0)

  const visibles = useMemo(() => {
    const s = q.trim().toLowerCase()
    const base = s ? filas.filter((f) => buscarEn.some((k) => String(f[k] ?? '').toLowerCase().includes(s))) : filas
    const sign = sort.dir === 'asc' ? 1 : -1
    return [...base].sort((a, b) => {
      const x = a[sort.key]
      const y = b[sort.key]
      if (x == null) return 1
      if (y == null) return -1
      return sign * (typeof x === 'number' ? x - y : String(x).localeCompare(String(y), 'es'))
    })
  }, [filas, q, sort, buscarEn])

  // Al cambiar los filtros o la búsqueda se vuelve a la primera página.
  useEffect(() => setPage(0), [filas, q])

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar…"
          aria-label="Buscar en la tabla"
          className="field w-full sm:w-72"
        />
        <div className="flex items-center gap-3">
          <span className="text-txt-secondary text-xs">{visibles.length.toLocaleString('es-CL')} filas</span>
          <button type="button" className="btn" onClick={() => descargarCsv(archivo, columnas, visibles)}>
            Descargar CSV
          </button>
        </div>
      </div>
      {visibles.length === 0 ? (
        <Empty />
      ) : (
        <div className="tabla">
          <table className="w-full text-xs tabular-nums">
            <Encabezado columnas={columnas} sort={sort} onSort={(k) => { setSort((s) => toggleSort(s, k)); setPage(0) }} />
            <tbody>
              {visibles.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((f, i) => (
                <tr key={i}>
                  <Celdas columnas={columnas} fila={f} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginador page={page} total={visibles.length} size={PAGE_SIZE} onPage={setPage} />
    </div>
  )
}

// --- Detalle contable --------------------------------------------------------

const monto = { key: 'monto', label: 'Monto', num: true, fmt: clp, tone: (v) => signo(v) }

const COL_MOVIMIENTOS = [
  { key: 'fecha', label: 'Fecha', nowrap: true, strong: true, fmt: fecha, csv: (f) => fecha(f.fecha) },
  { key: 'comprobante', label: 'Comprobante', nowrap: true },
  { key: 'centro', label: 'Centro de negocio', truncate: true },
  { key: 'cuenta', label: 'Cuenta', truncate: true },
  { key: 'glosa', label: 'Glosa', truncate: true, sortable: false },
  { key: 'tipoGasto', label: 'Tipo de gasto', nowrap: true, sortable: false },
  monto,
]

const CSV_MOVIMIENTOS = [
  ...COL_MOVIMIENTOS.slice(0, 2),
  { key: 'area', label: 'Área' },
  COL_MOVIMIENTOS[2],
  { key: 'codigoCuenta', label: 'Código cuenta' },
  COL_MOVIMIENTOS[3],
  { key: 'alias', label: 'Alias' },
  ...COL_MOVIMIENTOS.slice(4),
]

/** Movimientos uno a uno (paginados en el servidor). */
function Movimientos({ params }) {
  const [q, setQ] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [sort, setSort] = useState({ key: 'fecha', dir: 'desc' })
  const [page, setPage] = useState(0)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const clave = JSON.stringify(params)

  useEffect(() => {
    const id = setTimeout(() => setBusqueda(q.trim()), 350)
    return () => clearTimeout(id)
  }, [q])
  useEffect(() => setPage(0), [clave, busqueda])

  const consulta = { ...params, mode: 'lineas', q: busqueda, sort: sort.key, dir: sort.dir }
  const d = useDetalle({ ...consulta, page, size: PAGE_SIZE })
  const rows = d.mode === 'lineas' ? d.rows : []

  async function exportar() {
    setExporting(true)
    setExportError('')
    try {
      const p = new URLSearchParams()
      for (const [k, v] of Object.entries({ ...consulta, page: 0, size: EXPORT_MAX })) {
        const s = Array.isArray(v) ? v.join('|') : String(v ?? '')
        if (s) p.set(k, s)
      }
      const res = await fetchJson(`/api/detalle?${p}`)
      descargarCsv('movimientos-neb', CSV_MOVIMIENTOS, res.rows)
      if (res.total > res.rows.length)
        setExportError(`El archivo incluye las primeras ${EXPORT_MAX.toLocaleString('es-CL')} filas de ${res.total.toLocaleString('es-CL')}. Acota los filtros para bajar el resto.`)
    } catch (err) {
      setExportError(err.message)
    } finally {
      setExporting(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar glosa, comprobante, centro, cuenta…"
          aria-label="Buscar movimientos"
          className="field w-full sm:w-80"
        />
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-txt-secondary text-xs" aria-live="polite">
            {d.loading ? 'Cargando…' : `${d.total.toLocaleString('es-CL')} movimientos · suma ${clp(d.suma)}`}
          </span>
          <button type="button" className="btn" onClick={exportar} disabled={exporting || !rows.length}>
            {exporting ? 'Preparando…' : 'Descargar CSV'}
          </button>
        </div>
      </div>
      {exportError && <p className="text-accent-amber text-xs mb-2">{exportError}</p>}
      {d.error ? (
        <p className="text-accent-red text-xs">{d.error}</p>
      ) : !rows.length ? (
        <Empty>{d.loading ? 'Cargando…' : undefined}</Empty>
      ) : (
        <div className={`tabla ${d.loading ? 'opacity-60' : ''}`}>
          <table className="w-full text-xs tabular-nums">
            <Encabezado columnas={COL_MOVIMIENTOS} sort={sort} onSort={(k) => { setSort((s) => toggleSort(s, k)); setPage(0) }} />
            <tbody>
              {rows.map((f, i) => (
                <tr key={i}>
                  <Celdas columnas={COL_MOVIMIENTOS} fila={f} />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Paginador page={page} total={d.total} size={PAGE_SIZE} onPage={setPage} />
    </div>
  )
}

const COL_CUENTA = [
  { key: 'cuenta', label: 'Cuenta', truncate: true, strong: true },
  { key: 'centro', label: 'Centro de negocio', truncate: true },
  { key: 'alias', label: 'Alias', truncate: true },
  { key: 'tipoGasto', label: 'Tipo de gasto', nowrap: true },
  { key: 'movimientos', label: 'N° mov.', num: true },
  { key: 'fecha', label: 'Último mov.', nowrap: true, fmt: fecha, csv: (f) => fecha(f.fecha) },
  monto,
]

function PorCuenta({ params }) {
  const d = useDetalle({ ...params, mode: 'cuenta' })
  const rows = d.mode === 'cuenta' ? d.rows : []
  if (d.error) return <p className="text-accent-red text-xs">{d.error}</p>
  if (d.loading && !rows.length) return <Empty>Cargando…</Empty>
  return (
    <>
      {d.truncated && (
        <p className="text-accent-amber text-xs mb-2">
          Se muestran las 3.000 combinaciones de mayor monto de {d.total.toLocaleString('es-CL')}.
        </p>
      )}
      <TablaOrdenable
        columnas={COL_CUENTA}
        filas={rows}
        buscarEn={['cuenta', 'centro', 'alias', 'tipoGasto']}
        orden={{ key: 'monto', dir: 'asc' }}
        archivo="detalle-por-cuenta-neb"
      />
    </>
  )
}

/** Panel de detalle: por cuenta o movimiento a movimiento. */
export function PanelDetalle({ params, title = 'Detalle contable', modes = ['lineas', 'cuenta'], children }) {
  const [mode, setMode] = useState(modes[0])
  const nombres = { lineas: 'Movimientos con fecha', cuenta: 'Agrupado por cuenta' }
  return (
    <Panel
      title={title}
      subtitle="Ingresos en positivo, gastos en negativo"
      actions={
        modes.length > 1 && (
          <div className="flex rounded-lg border border-border overflow-hidden" role="group" aria-label="Tipo de detalle">
            {modes.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium ${mode === m ? 'bg-accent-blue text-white' : 'text-txt-secondary hover:bg-elevated'}`}
              >
                {nombres[m]}
              </button>
            ))}
          </div>
        )
      }
    >
      {children}
      {mode === 'cuenta' ? <PorCuenta params={params} /> : <Movimientos params={params} />}
    </Panel>
  )
}
