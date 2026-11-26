import { useEffect, useRef, useState } from 'react'
import { usePnl, usePageFilters } from './PnlProvider'
import { MESES, esAreaNegocio } from './measures'

/** Desplegable de selección múltiple. Sin selección = todos. */
export function MultiSelect({ label, allLabel, options, value, onChange, searchable = false }) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const ref = useRef(null)

  useEffect(() => {
    if (!open) return
    const outside = (e) => !ref.current?.contains(e.target) && setOpen(false)
    const esc = (e) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const selected = new Set(value.map(String))
  const toggle = (v) => {
    const next = new Set(selected)
    next.has(String(v)) ? next.delete(String(v)) : next.add(String(v))
    onChange(options.filter((o) => next.has(String(o.value))).map((o) => o.value))
  }

  const q = search.trim().toLowerCase()
  const visibles = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options
  const texto =
    value.length === 0
      ? allLabel
      : value.length === 1
        ? (options.find((o) => String(o.value) === String(value[0]))?.label ?? String(value[0]))
        : `${value.length} seleccionados`

  return (
    <div className="relative min-w-0" ref={ref}>
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-txt-secondary mb-1">{label}</span>
      <button
        type="button"
        aria-expanded={open}
        aria-label={`${label}: ${texto}`}
        onClick={() => {
          setOpen((o) => !o)
          setSearch('')
        }}
        className={`field flex items-center gap-2 w-full sm:w-44 ${value.length ? 'border-accent-blue/60' : ''}`}
      >
        <span className="flex-1 text-left truncate">{texto}</span>
        <span className="text-txt-secondary text-[10px]">{open ? '▲' : '▼'}</span>
      </button>

      {open && (
        <div className="absolute left-0 top-full mt-1 z-50 w-max min-w-full max-w-[min(340px,85vw)] max-h-80 flex flex-col bg-surface border border-border rounded-xl shadow-2xl">
          {searchable && (
            <div className="p-2 border-b border-border">
              <input
                autoFocus
                type="search"
                placeholder="Buscar…"
                aria-label={`Buscar en ${label}`}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="field w-full"
              />
            </div>
          )}
          <div className="overflow-y-auto py-1">
            <button
              type="button"
              onClick={() => onChange([])}
              className="w-full text-left px-3 py-1.5 text-xs text-accent-blue hover:bg-elevated"
            >
              {value.length ? `Quitar selección (${allLabel.toLowerCase()})` : `✓ ${allLabel}`}
            </button>
            {visibles.map((o, i) => (
              <div key={o.value}>
                {o.group && o.group !== visibles[i - 1]?.group && (
                  <p className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-txt-secondary">
                    {o.group}
                  </p>
                )}
                <label className="flex items-center gap-2 px-3 py-1.5 text-xs cursor-pointer text-txt-primary hover:bg-elevated">
                  <input
                    type="checkbox"
                    checked={selected.has(String(o.value))}
                    onChange={() => toggle(o.value)}
                    className="accent-accent"
                  />
                  <span className="truncate">{o.label}</span>
                </label>
              </div>
            ))}
            {!visibles.length && <p className="px-3 py-2 text-xs text-txt-secondary">Sin coincidencias</p>}
          </div>
        </div>
      )}
    </div>
  )
}

// '' = incluye los movimientos de la cuenta de provisiones (3110101002).
function Provisiones({ value, onChange }) {
  const options = [
    { v: '', label: 'Con' },
    { v: 'Económico', label: 'Sin' },
  ]
  return (
    <div>
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-txt-secondary mb-1">Provisiones</span>
      <div className="flex h-[34px] rounded-lg border border-border overflow-hidden" role="group" aria-label="Provisiones">
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            onClick={() => onChange(o.v)}
            aria-pressed={value === o.v}
            className={`px-3 text-xs font-medium transition-colors ${
              value === o.v ? 'bg-accent-blue text-white' : 'bg-surface text-txt-secondary hover:bg-elevated'
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}

const lista = (arr) => arr.map((a) => ({ value: a, label: a }))

/** Barra de filtros de una pestaña. `fields` elige cuáles se muestran. */
export function FilterBar({ page, fields, soloAreasNegocio = false }) {
  const { engine } = usePnl()
  const { filters, patch, reset, modified } = usePageFilters(page)
  const has = (k) => fields.includes(k)

  const areaOptions = engine.areas
    .filter((a) => !soloAreasNegocio || esAreaNegocio(a))
    .map((a) => ({
      value: a,
      label: a,
      group: soloAreasNegocio ? undefined : esAreaNegocio(a) ? 'Áreas de negocio' : 'Generales y gerencias',
    }))

  const centroOptions = has('centro')
    ? engine.centros
        .filter((c) => !filters.areas.length || filters.areas.includes(c.area))
        .map((c) => ({ value: c.id, label: c.nombre }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es'))
    : []

  return (
    <div className="card p-3 flex flex-wrap items-end gap-3 relative z-30">
      {has('year') && (
        <MultiSelect
          label="Año"
          allLabel="Todos los años"
          options={[...engine.years].reverse().map((y) => ({ value: y, label: String(y) }))}
          value={filters.years}
          onChange={(years) => patch({ years })}
        />
      )}
      {has('month') && (
        <MultiSelect
          label="Mes"
          allLabel="Todos los meses"
          options={MESES.map((m, i) => ({ value: i + 1, label: m }))}
          value={filters.months}
          onChange={(months) => patch({ months })}
        />
      )}
      {has('area') && (
        <MultiSelect
          label="Área"
          allLabel="Todas las áreas"
          options={areaOptions}
          value={filters.areas}
          onChange={(areas) => patch({ areas, centros: [] })}
        />
      )}
      {has('centro') && (
        <MultiSelect
          label="Centro de negocio"
          allLabel="Todos los centros"
          options={centroOptions}
          value={filters.centros}
          onChange={(centros) => patch({ centros })}
          searchable
        />
      )}
      {has('tipo') && (
        <MultiSelect
          label="Tipo de gasto"
          allLabel="Todos los tipos"
          options={lista(engine.tiposGasto)}
          value={filters.tipos}
          onChange={(tipos) => patch({ tipos })}
        />
      )}
      {has('clasif') && (
        <MultiSelect
          label="Clasificación"
          allLabel="Todas"
          options={engine.clasifs.map((a) => ({ value: a, label: a === 'null' ? 'Sin clasificar' : a }))}
          value={filters.clasifs}
          onChange={(clasifs) => patch({ clasifs })}
          searchable
        />
      )}
      {has('alias') && (
        <MultiSelect
          label="Alias de cuenta"
          allLabel="Todos los alias"
          options={lista(engine.aliases)}
          value={filters.aliases}
          onChange={(aliases) => patch({ aliases })}
          searchable
        />
      )}
      {has('vista') && <Provisiones value={filters.vista} onChange={(vista) => patch({ vista })} />}
      {modified && (
        <button type="button" onClick={reset} className="btn h-[34px]">
          Restablecer filtros
        </button>
      )}
    </div>
  )
}
