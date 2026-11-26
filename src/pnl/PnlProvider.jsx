import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createEngine } from './measures'

const PnlContext = createContext(null)

const EMPTY_FILTERS = {
  years: [],
  months: [],
  areas: [],
  vista: '',
  tipos: [],
  clasifs: [],
  aliases: [],
  centros: [],
  // Resultado por área: columnas por período ('' = solo el total) y con qué comparar.
  desglose: '',
  comparar: '',
}

const REFRESH_MS = 10 * 60 * 1000

async function fetchJson(url, signal) {
  const res = await fetch(url, { signal })
  const text = await res.text()
  let body = null
  try {
    body = JSON.parse(text)
  } catch {
    /* respuesta no JSON (p. ej. la SPA devolviendo index.html sin /api) */
  }
  if (!res.ok) throw new Error(body?.error || `Error ${res.status} al llamar ${url}`)
  if (!body) throw new Error(`Respuesta inválida de ${url}. ¿Está corriendo la API (/api)?`)
  return body
}

export function PnlProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', engine: null, error: null, meta: null })
  // Cada pestaña guarda sus propios filtros.
  const [porPagina, setPorPagina] = useState({})

  const load = useCallback(async () => {
    try {
      const data = await fetchJson('/api/pnl')
      setState({
        status: 'ready',
        engine: createEngine(data),
        error: null,
        meta: { generatedAt: data.generatedAt, stats: data.stats },
      })
    } catch (err) {
      // Si ya había datos, se conservan y solo se avisa del error.
      setState((s) => ({ ...s, status: s.engine ? 'ready' : 'error', error: err.message }))
    }
  }, [])

  useEffect(() => {
    load()
    const id = setInterval(load, REFRESH_MS)
    return () => clearInterval(id)
  }, [load])

  // Ventana con los movimientos de la cifra en la que se hizo clic.
  const [movimientos, setMovimientos] = useState(null)

  const value = useMemo(
    () => ({ ...state, porPagina, setPorPagina, movimientos, setMovimientos, reload: load }),
    [state, porPagina, movimientos, load]
  )
  return <PnlContext.Provider value={value}>{children}</PnlContext.Provider>
}

export function usePnl() {
  const ctx = useContext(PnlContext)
  if (!ctx) throw new Error('usePnl debe usarse dentro de <PnlProvider>')
  return ctx
}

/** Filtros propios de una pestaña. Por defecto: el último año con movimientos. */
export function usePageFilters(page) {
  const { engine, porPagina, setPorPagina } = usePnl()
  const defaults = useMemo(
    () => ({ ...EMPTY_FILTERS, years: engine?.latestYear ? [engine.latestYear] : [] }),
    [engine?.latestYear]
  )
  const filters = porPagina[page] ?? defaults

  const patch = useCallback(
    (cambios) => setPorPagina((s) => ({ ...s, [page]: { ...(s[page] ?? defaults), ...cambios } })),
    [page, defaults, setPorPagina]
  )
  const reset = useCallback(
    () => setPorPagina(({ [page]: _, ...resto }) => resto),
    [page, setPorPagina]
  )
  return { filters, patch, reset, modified: page in porPagina }
}

/** Abre otra pestaña dejándole los filtros indicados. */
export function useAbrir() {
  const { setPorPagina } = usePnl()
  return useCallback(
    (page, filtros) => {
      setPorPagina((s) => ({ ...s, [page]: { ...EMPTY_FILTERS, ...filtros } }))
      window.location.hash = `#/${page}`
    },
    [setPorPagina]
  )
}

/**
 * Abre los movimientos que componen una cifra.
 *   filtros: { years, months, vista, areas, centros, tipos, aliases }
 *   linea:   qué línea del estado de resultado (ver api/detalle.js)
 *   valor:   la cifra mostrada, para comprobar que la suma cuadra
 */
export function useVerMovimientos() {
  const { setMovimientos } = usePnl()
  return useCallback(
    ({ titulo, filtros, linea, valor }) => {
      const f = { ...EMPTY_FILTERS, ...filtros }
      setMovimientos({
        titulo,
        filtros: f,
        valor,
        params: { ...paramsDetalle(f), linea, tp: 'all', soloGasto: 1 },
      })
    },
    [setMovimientos]
  )
}

/** Consulta /api/detalle. `params` usa los nombres de la query; omite vacíos. */
export function useDetalle(params) {
  const { meta } = usePnl()
  const [state, setState] = useState({ loading: true, rows: [], total: 0, suma: 0, truncated: false, error: null })

  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    const s = Array.isArray(v) ? v.join('|') : String(v ?? '')
    if (s !== '') p.set(k, s)
  }
  const qs = p.toString()

  useEffect(() => {
    const ctrl = new AbortController()
    setState((s) => ({ ...s, loading: true, error: null }))
    fetchJson(`/api/detalle?${qs}`, ctrl.signal)
      .then((d) => setState({ loading: false, error: null, truncated: false, ...d }))
      .catch((err) => {
        if (err.name !== 'AbortError') setState((s) => ({ ...s, loading: false, error: err.message }))
      })
    return () => ctrl.abort()
  }, [qs, meta?.generatedAt])

  return state
}

/** Parámetros de /api/detalle a partir de los filtros de una pestaña. */
export const paramsDetalle = (f) => ({
  year: f.years,
  month: f.months,
  area: f.areas,
  tg: f.tipos,
  cls: f.clasifs,
  alias: f.aliases,
  centro: f.centros,
  vista: f.vista,
})

export { fetchJson }
