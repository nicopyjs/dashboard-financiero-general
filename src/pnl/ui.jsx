import { useMemo, useState } from 'react'
import { derive, emptyParts, MESES } from './measures'
import { clp, pct } from './format'

// --- Contenedores ----------------------------------------------------------

export function Panel({ title, subtitle, actions, children, className = '' }) {
  return (
    <section className={`card p-4 sm:p-5 min-w-0 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div className="min-w-0">
            {title && <h2 className="text-txt-primary text-sm font-semibold">{title}</h2>}
            {subtitle && <p className="text-txt-secondary text-xs mt-1">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  )
}

export function Empty({ children = 'Sin datos para la selección actual' }) {
  return (
    <div className="flex items-center justify-center h-40 text-txt-secondary text-sm text-center px-4">
      {children}
    </div>
  )
}

export function Aviso({ children, tone = 'info' }) {
  const color = tone === 'warn' ? 'border-accent-amber/50 text-accent-amber' : 'border-border text-txt-secondary'
  return <p className={`border rounded-lg px-3 py-2 text-xs bg-surface ${color}`}>{children}</p>
}

export function Loader() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4" role="status">
      <div className="w-12 h-12 rounded-full border-2 border-border border-t-accent-blue animate-spin" />
      <p className="text-txt-secondary text-sm font-medium">Cargando datos contables…</p>
    </div>
  )
}

/** Color de texto para un resultado: verde si suma, rojo si resta. */
export const signo = (v) =>
  // Umbral chico: sirve para pesos y también para razones (0,15 = 15%).
  v == null || Math.abs(v) < 0.0005 ? 'text-txt-secondary' : v > 0 ? 'text-accent-green' : 'text-accent-red'

/** Cifra que abre sus movimientos. Sin `onClick` o en cero queda como texto. */
export function Abrible({ onClick, value, children }) {
  if (!onClick || value == null || Math.round(value) === 0) return children
  return (
    <button
      type="button"
      onClick={onClick}
      title="Ver los movimientos"
      className="tabular-nums text-inherit font-[inherit] underline decoration-dotted decoration-1 underline-offset-4 decoration-txt-secondary/60 hover:decoration-solid hover:decoration-accent-blue hover:text-accent-blue"
    >
      {children}
    </button>
  )
}

/**
 * Tarjeta de indicador. `tone` fuerza el color del valor; `signed` lo colorea
 * según el signo.
 */
export function Kpi({ title, value, format = clp, detail, signed = false, tone, highlight = false }) {
  const color = tone ?? (signed ? signo(value) : 'text-txt-primary')
  return (
    <div className={`card p-3 sm:p-4 min-w-0 ${highlight ? 'border-accent-blue/60 ring-1 ring-accent-blue/30' : ''}`}>
      <p className="text-txt-secondary text-[11px] font-semibold uppercase tracking-wider">{title}</p>
      <p className={`${color} text-[length:clamp(13px,3.6vw,20px)] 2xl:text-2xl font-bold tabular-nums whitespace-nowrap mt-1.5`}>{format(value)}</p>
      {detail && <p className="text-txt-secondary text-xs mt-1">{detail}</p>}
    </div>
  )
}

// --- Estado de resultado en tabla -------------------------------------------

/**
 * rows: [{ label, real, ppto?, cmp?, prev?, strong?, indent?, base? }]
 *   real  = monto del período filtrado (gastos en negativo); null = no calculable
 *   base  = ventas sobre las que se calcula el % de esa fila (por defecto, `base`)
 *   ppto / cmp = presupuesto y real de los años que tienen presupuesto
 *   prev  = mismo período del año anterior (columnas si hay `prevYear`)
 *   ver / verPrev = abren los movimientos del real y del año anterior
 * Desviación (cmp − ppto) y variación (real − prev): positivas son favorables.
 */
export function Statement({ rows, base, showPpto, prevYear }) {
  const th = 'text-right font-semibold py-2 px-3 whitespace-nowrap'
  const td = 'text-right py-2 px-3 whitespace-nowrap'
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-[11px] uppercase tracking-wider text-txt-secondary border-b border-border">
            <th className="text-left font-semibold py-2 pr-3">Concepto</th>
            <th className={th}>Real</th>
            <th className={th}>% ventas</th>
            {showPpto && <th className={th}>Presupuesto</th>}
            {showPpto && <th className={th}>Desviación</th>}
            {prevYear && <th className={th}>Real {prevYear}</th>}
            {prevYear && <th className={th}>Var. vs {prevYear}</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const dev = r.ppto == null || r.cmp == null ? null : r.cmp - r.ppto
            const delta = r.prev == null || r.real == null ? null : r.real - r.prev
            const rowBase = r.base ?? base
            return (
              <tr key={r.label} className={`border-b border-border/60 ${r.strong ? 'bg-elevated/60 font-semibold' : ''}`}>
                <th
                  scope="row"
                  className={`text-left py-2 pr-3 ${r.strong ? 'font-semibold text-txt-primary pl-2' : r.indent ? 'font-normal text-txt-secondary text-xs' : 'font-normal text-txt-primary'}`}
                  style={r.indent ? { paddingLeft: r.indent * 20 } : undefined}
                >
                  {r.label}
                </th>
                <td className={`${td} ${r.strong ? signo(r.real) : r.indent ? 'text-txt-secondary text-xs' : 'text-txt-primary'}`}>
                  <Abrible onClick={r.ver} value={r.real}>{clp(r.real)}</Abrible>
                </td>
                <td className={`${td} text-txt-secondary text-xs`}>
                  {rowBase > 0 && r.real != null ? pct((r.strong ? r.real : Math.abs(r.real)) / rowBase) : '—'}
                </td>
                {showPpto && <td className={`${td} text-txt-secondary`}>{clp(r.ppto)}</td>}
                {showPpto && <td className={`${td} ${signo(dev)}`}>{clp(dev)}</td>}
                {prevYear && (
                  <td className={`${td} text-txt-secondary`}>
                    <Abrible onClick={r.verPrev} value={r.prev}>{clp(r.prev)}</Abrible>
                  </td>
                )}
                {prevYear && (
                  <td className={`${td} ${signo(delta)}`}>
                    {clp(delta)}
                    {delta != null && r.prev * r.real > 0 && (
                      <span className="block text-[11px] font-normal">{pct(delta / Math.abs(r.prev))}</span>
                    )}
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

// --- Tabla jerárquica (matriz con expandir/contraer) -----------------------

const levelLabel = (key, v) => {
  if (v === '' || v == null) return '(En blanco)'
  if (key === 'month') return MESES[v - 1] ?? String(v)
  if (key === 'clasif' && v === 'null') return 'Sin clasificar'
  return String(v)
}

const sumParts = (a, b) => {
  for (const k of Object.keys(b)) a[k] += b[k]
  return a
}

/**
 * rows    : filas de engine.aggregate() con las dimensiones de `levels` y _parts
 * levels  : [{ key: 'year' | 'month' | 'area' | 'tipo' | 'clasif', label }]
 * columns : [{ label, get(m), fmt, tone?(m, value) -> clase, leaf?(leaf) }]
 * leaves  : { items, keyOf(leaf) -> clave del nodo del último nivel, label(leaf) }
 */
export function TreeTable({ rows, levels, columns, leaves, firstColLabel }) {
  const [open, setOpen] = useState(() => new Set())

  const tree = useMemo(() => {
    const root = { children: new Map(), parts: emptyParts() }
    for (const r of rows) {
      let node = root
      sumParts(root.parts, r._parts)
      const path = []
      levels.forEach((lv, depth) => {
        const raw = r[lv.key] ?? ''
        path.push(String(raw))
        let child = node.children.get(String(raw))
        if (!child) {
          child = {
            id: path.join('›'),
            leafKey: path.join('|'),
            raw,
            levelKey: lv.key,
            depth,
            parts: emptyParts(),
            children: new Map(),
          }
          node.children.set(String(raw), child)
        }
        sumParts(child.parts, r._parts)
        node = child
      })
    }
    return root
  }, [rows, levels])

  const leafIndex = useMemo(() => {
    if (!leaves) return null
    const m = new Map()
    for (const l of leaves.items) {
      const k = leaves.keyOf(l)
      if (!m.has(k)) m.set(k, [])
      m.get(k).push(l)
    }
    return m
  }, [leaves])

  const sorted = (children) =>
    [...children.values()].sort((a, b) => {
      if (typeof a.raw === 'number' && typeof b.raw === 'number') return a.raw - b.raw
      return levelLabel(a.levelKey, a.raw).localeCompare(levelLabel(b.levelKey, b.raw), 'es')
    })

  const visible = []
  const walk = (node) => {
    for (const child of sorted(node.children)) {
      const isLast = child.depth === levels.length - 1
      const leafList = isLast && leafIndex ? (leafIndex.get(child.leafKey) ?? []) : []
      const expandable = child.children.size > 0 || leafList.length > 0
      visible.push({ type: 'node', node: child, expandable })
      if (open.has(child.id)) {
        walk(child)
        leafList.slice(0, 200).forEach((l, i) =>
          visible.push({ type: 'leaf', leaf: l, id: `${child.id}#${i}`, depth: child.depth + 1 })
        )
        if (leafList.length > 200)
          visible.push({ type: 'more', id: `${child.id}#more`, n: leafList.length - 200, depth: child.depth + 1 })
      }
    }
  }
  walk(tree)

  const allIds = useMemo(() => {
    const ids = []
    const go = (n) => n.children.forEach((c) => (ids.push(c.id), go(c)))
    go(tree)
    return ids
  }, [tree])

  const toggle = (id) =>
    setOpen((s) => {
      const n = new Set(s)
      n.has(id) ? n.delete(id) : n.add(id)
      return n
    })

  if (!rows.length) return <Empty />

  const total = derive(tree.parts)
  const indent = (depth) => ({ paddingLeft: 12 + depth * 18 })

  return (
    <div>
      <div className="flex gap-4 mb-2 text-xs">
        <button type="button" className="text-accent-blue hover:underline" onClick={() => setOpen(new Set(allIds))}>
          Expandir todo
        </button>
        <button type="button" className="text-accent-blue hover:underline" onClick={() => setOpen(new Set())}>
          Contraer todo
        </button>
      </div>
      <div className="tabla max-h-[560px]">
        <table className="w-full text-xs tabular-nums">
          <thead>
            <tr>
              <th className="text-left">{firstColLabel ?? levels[0]?.label}</th>
              {columns.map((c) => (
                <th key={c.label} className="text-right">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((v) => {
              if (v.type === 'more') {
                return (
                  <tr key={v.id}>
                    <td className="italic text-txt-secondary" style={indent(v.depth)} colSpan={columns.length + 1}>
                      … {v.n} comprobantes más (acota con los filtros)
                    </td>
                  </tr>
                )
              }
              if (v.type === 'leaf') {
                return (
                  <tr key={v.id} className="text-txt-secondary">
                    <td className="truncate max-w-[460px]" style={indent(v.depth)} title={leaves.label(v.leaf)}>
                      {leaves.label(v.leaf)}
                    </td>
                    {columns.map((c) => (
                      <td key={c.label} className="text-right whitespace-nowrap">
                        {c.leaf ? c.fmt(c.leaf(v.leaf)) : ''}
                      </td>
                    ))}
                  </tr>
                )
              }
              const { node, expandable } = v
              const m = derive(node.parts)
              return (
                <tr key={node.id}>
                  <td className="text-txt-primary whitespace-nowrap" style={indent(node.depth)}>
                    {expandable ? (
                      <button
                        type="button"
                        onClick={() => toggle(node.id)}
                        aria-expanded={open.has(node.id)}
                        className="font-medium hover:text-accent-blue"
                      >
                        <span className="inline-block w-4 text-txt-secondary">{open.has(node.id) ? '▾' : '▸'}</span>
                        {levelLabel(node.levelKey, node.raw)}
                      </button>
                    ) : (
                      <span className="pl-4">{levelLabel(node.levelKey, node.raw)}</span>
                    )}
                  </td>
                  {columns.map((c) => {
                    const val = c.get(m)
                    return (
                      <td key={c.label} className={`text-right whitespace-nowrap ${c.tone?.(m, val) ?? 'text-txt-primary'}`}>
                        {c.fmt(val)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <td>Total</td>
              {columns.map((c) => {
                const val = c.get(total)
                return (
                  <td key={c.label} className={`text-right whitespace-nowrap ${c.tone?.(total, val) ?? ''}`}>
                    {c.fmt(val)}
                  </td>
                )
              })}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  )
}
