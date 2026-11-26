import { useState } from 'react'
import { usePnl, usePageFilters } from './PnlProvider'
import { FilterBar } from './filters'
import { periodo, fecha } from './format'

export const ROUTES = [
  { path: '', label: 'Utilidad por área' },
  { path: 'eerr-area', label: 'Resultado por área' },
  { path: 'eerr-empresa', label: 'Resultado empresa' },
  { path: 'ingresos', label: 'Ingresos' },
  { path: 'ingresos-detalle', label: 'Detalle ingresos' },
  { path: 'egresos', label: 'Egresos' },
  { path: 'egresos-detalle', label: 'Detalle egresos' },
  { path: 'resumen', label: 'Centros de negocio' },
]

function useTheme() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const toggle = () => {
    const next = !dark
    document.documentElement.classList.toggle('dark', next)
    try {
      localStorage.setItem('neb-tema', next ? 'dark' : 'light')
    } catch {
      /* almacenamiento bloqueado: el cambio dura hasta recargar */
    }
    setDark(next)
  }
  return [dark, toggle]
}

const SOL = 'M12 4V2m0 20v-2m8-8h2M2 12h2m13.7-5.7 1.4-1.4M4.9 19.1l1.4-1.4m0-11.4L4.9 4.9m14.2 14.2-1.4-1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10Z'
const LUNA = 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z'

function ThemeToggle() {
  const [dark, toggle] = useTheme()
  const label = dark ? 'Modo claro' : 'Modo oscuro'
  return (
    <button type="button" onClick={toggle} className="btn flex items-center gap-2" aria-label={`Cambiar a ${label.toLowerCase()}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dark ? SOL : LUNA} />
      </svg>
      <span className="hidden sm:inline">{label}</span>
    </button>
  )
}

export function NavBar({ route }) {
  const { meta, error, reload } = usePnl()
  const leido = meta?.generatedAt
    ? new Date(meta.generatedAt).toLocaleString('es-CL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
    : '—'

  return (
    <header className="bg-surface border-b border-border">
      <div className="max-w-screen-2xl mx-auto flex items-center justify-between gap-4 px-4 sm:px-6 py-3">
        <a href="#/" className="flex items-center gap-3 min-w-0">
          <img src="/logo-neb.png" alt="NEB Chile" className="h-9 w-auto rounded-lg" />
          <div className="min-w-0">
            <p className="text-txt-primary font-bold leading-tight">NEB Chile</p>
            <p className="text-txt-secondary text-xs truncate">Estado de resultado</p>
          </div>
        </a>
        <div className="flex items-center gap-4">
          <div className="text-right text-xs">
            <p className="text-txt-primary font-medium tabular-nums whitespace-nowrap">
              <span className="hidden sm:inline">Movimientos al </span>
              <span className="sm:hidden">Al </span>
              {fecha(meta?.stats?.lastDate)}
            </p>
            <p className="text-txt-secondary tabular-nums hidden sm:block">Leído {leido}</p>
            {error && (
              <button type="button" onClick={reload} className="text-accent-amber hover:underline">
                Error al actualizar · reintentar
              </button>
            )}
          </div>
          <ThemeToggle />
        </div>
      </div>
      <nav className="max-w-screen-2xl mx-auto flex gap-1 px-2 sm:px-4 overflow-x-auto" aria-label="Páginas">
        {ROUTES.map((r) => {
          const active = r.path === route
          return (
            <a
              key={r.path}
              href={`#/${r.path}`}
              aria-current={active ? 'page' : undefined}
              className={`px-3 py-2.5 text-sm whitespace-nowrap border-b-2 transition-colors ${
                active
                  ? 'border-accent-blue text-txt-primary font-semibold'
                  : 'border-transparent text-txt-secondary hover:text-txt-primary hover:border-border'
              }`}
            >
              {r.label}
            </a>
          )
        })}
      </nav>
    </header>
  )
}

/** Encabezado de página + barra con los filtros propios de la pestaña. */
export function PageFrame({ page, title, description, fields, soloAreasNegocio, actions, children }) {
  const { filters } = usePageFilters(page)
  return (
    <div className="px-4 sm:px-6 py-5 max-w-screen-2xl mx-auto w-full space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-txt-primary text-xl font-bold tracking-tight">{title}</h1>
          <p className="text-txt-secondary text-sm mt-0.5">
            {description} — <span className="text-txt-primary font-medium">{periodo(filters)}</span>
            {filters.vista ? ' · sin provisiones' : ''}
          </p>
        </div>
        {actions}
      </div>
      <div className="no-print relative z-30">
        <FilterBar page={page} fields={fields} soloAreasNegocio={soloAreasNegocio} />
      </div>
      {children}
    </div>
  )
}
