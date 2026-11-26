import { Fragment, useEffect, useMemo, useRef, useState } from 'react'
import { usePnl, useDetalle, fetchJson } from './PnlProvider'
import { Empty, Panel, signo } from './ui'
import { clp, fecha, periodo } from './format'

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
        className={`${c.num ? 'text-right whitespace-nowrap' : ''} ${c.truncate ? 'truncate max-w-[220px]' : ''} ${c.nowrap ? 'whitespace-nowrap' : ''} ${c.tone ? c.tone(v, fila) : c.strong ? 'text-txt-primary' : 'text-txt-secondary'}`}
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

// El monto va junto a la fecha para que se vea sin desplazar la tabla.
const COL_MOVIMIENTOS = [
  { key: 'fecha', label: 'Fecha', nowrap: true, strong: true, fmt: fecha, csv: (f) => fecha(f.fecha) },
  monto,
  { key: 'glosa', label: 'Glosa', truncate: true, sortable: false, strong: true },
  { key: 'cuenta', label: 'Cuenta', truncate: true },
  { key: 'centro', label: 'Centro de negocio', truncate: true },
  { key: 'comprobante', label: 'Comprobante', nowrap: true },
  { key: 'tipoGasto', label: 'Tipo de gasto', nowrap: true, sortable: false },
]

const columna = (key) => COL_MOVIMIENTOS.find((c) => c.key === key)

const CSV_MOVIMIENTOS = [
  columna('fecha'),
  columna('comprobante'),
  { key: 'area', label: 'Área' },
  columna('centro'),
  { key: 'codigoCuenta', label: 'Código cuenta' },
  columna('cuenta'),
  { key: 'alias', label: 'Alias' },
  columna('glosa'),
  columna('tipoGasto'),
  monto,
]

/** Todos los datos de un movimiento. */
function Ficha({ m }) {
  const datos = [
    ['Fecha', fecha(m.fecha)],
    ['Comprobante', m.comprobante],
    ['Área', m.area || 'Sin centro de negocio'],
    ['Centro de negocio', m.centro || '—'],
    ['Cuenta contable', `${m.codigoCuenta} · ${m.cuenta}`],
    ['Alias', m.alias || '—'],
    ['Tipo de gasto', m.tipoGasto || 'No aplica (ingreso)'],
    ['Monto', clp(m.monto)],
  ]
  return (
    <div className="py-2 space-y-3">
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wider text-txt-secondary">Glosa</p>
        <p className="text-sm text-txt-primary break-words whitespace-pre-wrap">{m.glosa || 'Sin glosa'}</p>
      </div>
      <dl className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {datos.map(([k, v]) => (
          <div key={k} className="min-w-0">
            <dt className="text-[10px] font-semibold uppercase tracking-wider text-txt-secondary">{k}</dt>
            <dd className="text-xs text-txt-primary break-words">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/** Movimientos uno a uno (paginados en el servidor). */
function Movimientos({ params, esperado }) {
  const [abierta, setAbierta] = useState(null)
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
  useEffect(() => setAbierta(null), [clave, busqueda, page, sort])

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
      {esperado != null && !busqueda && !d.loading && !d.error && (
        <p className={`text-xs mb-2 ${Math.abs(d.suma - esperado) < 1 ? 'text-accent-green' : 'text-accent-amber'}`}>
          {Math.abs(d.suma - esperado) < 1
            ? `✓ La suma de estos movimientos cuadra con la cifra: ${clp(esperado)}`
            : `! La suma (${clp(d.suma)}) no coincide con la cifra (${clp(esperado)}). Recarga la página.`}
        </p>
      )}
      <p className="text-txt-secondary text-xs mb-2">Haz clic en un movimiento para ver la glosa completa y todos sus datos.</p>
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
                <Fragment key={i}>
                  <tr
                    className={`cursor-pointer ${abierta === i ? 'bg-elevated' : ''}`}
                    tabIndex={0}
                    aria-expanded={abierta === i}
                    onClick={() => setAbierta(abierta === i ? null : i)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Enter' && e.key !== ' ') return
                      e.preventDefault()
                      setAbierta(abierta === i ? null : i)
                    }}
                  >
                    <Celdas columnas={COL_MOVIMIENTOS} fila={f} />
                  </tr>
                  {abierta === i && (
                    <tr>
                      <td colSpan={COL_MOVIMIENTOS.length} className="bg-elevated/50">
                        <Ficha m={f} />
                      </td>
                    </tr>
                  )}
                </Fragment>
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
export function PanelDetalle({ params, title = 'Detalle contable', modes = ['lineas', 'cuenta'], esperado }) {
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
      {mode === 'cuenta' ? <PorCuenta params={params} /> : <Movimientos params={params} esperado={esperado} />}
    </Panel>
  )
}

/** Ventana con los movimientos de la cifra seleccionada. */
export function VentanaMovimientos() {
  const { movimientos, setMovimientos, engine } = usePnl()
  const cerrar = useRef(null)

  useEffect(() => {
    if (!movimientos) return
    const previo = document.activeElement
    const esc = (e) => e.key === 'Escape' && setMovimientos(null)
    document.addEventListener('keydown', esc)
    document.body.style.overflow = 'hidden'
    cerrar.current?.focus()
    return () => {
      document.removeEventListener('keydown', esc)
      document.body.style.overflow = ''
      previo?.focus?.()
    }
  }, [movimientos, setMovimientos])

  if (!movimientos) return null
  const { titulo, filtros, params, valor } = movimientos
  const obras = engine.centros.filter((c) => filtros.centros.includes(c.id)).map((c) => c.nombre)
  const aplicados = [
    periodo(filtros),
    filtros.vista ? 'sin provisiones' : 'con provisiones',
    obras.length > 3 ? `${obras.length} centros` : obras.join(', '),
    filtros.tipos.join(', '),
    filtros.aliases.join(', '),
  ].filter(Boolean)

  return (
    <div
      className="no-print fixed inset-0 z-50 bg-black/60 flex items-start justify-center p-2 sm:p-6 overflow-y-auto"
      onMouseDown={(e) => e.target === e.currentTarget && setMovimientos(null)}
    >
      <div role="dialog" aria-modal="true" aria-label={titulo} className="w-full max-w-screen-xl bg-base border border-border rounded-2xl shadow-2xl p-3 sm:p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-txt-primary text-lg font-bold">{titulo}</h2>
            <p className="text-txt-secondary text-xs mt-0.5">{aplicados.join(' · ')}</p>
          </div>
          <button ref={cerrar} type="button" className="btn shrink-0" onClick={() => setMovimientos(null)}>
            Cerrar ✕
          </button>
        </div>
        <PanelDetalle title="Movimientos" params={params} esperado={valor} />
      </div>
    </div>
  )
}
