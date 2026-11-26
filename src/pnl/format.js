import { MESES } from './measures'

const miles = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 0 })

/** Pesos chilenos: -$1.234.567. Nunca "-$0"; "—" cuando no hay dato. */
export function clp(n) {
  if (n == null || !Number.isFinite(n)) return '—'
  const r = Math.round(n)
  return `${r < 0 ? '-' : ''}$${miles.format(Math.abs(r))}`
}

/** Razón (0,153) como porcentaje; "—" cuando no se puede calcular. */
export function pct(r) {
  if (r == null || !Number.isFinite(r)) return '—'
  const v = Math.round(r * 1000) / 10 || 0
  return `${v.toLocaleString('es-CL', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
}

/** Monto abreviado para ejes y tarjetas: $1,2 MM, $350 M. */
export function compacto(v) {
  const abs = Math.abs(v)
  const s = v < 0 ? '-' : ''
  const f = (n, d) => n.toLocaleString('es-CL', { maximumFractionDigits: d })
  if (abs >= 1e9) return `${s}$${f(abs / 1e9, 1)} MM`
  if (abs >= 1e6) return `${s}$${f(abs / 1e6, abs < 1e7 ? 1 : 0)} M`
  if (abs >= 1e3) return `${s}$${f(abs / 1e3, 0)} mil`
  return `${s}$${f(abs, 0)}`
}

export const MES_CORTO = MESES.map((m) => m.slice(0, 3))

/** "2026-03-09" -> "09-03-2026". */
export const fecha = (iso) => (iso ? iso.split('-').reverse().join('-') : '—')

/** Etiquetas de eje para filas con year/month: agrega el año solo si hay varios. */
export function etiquetaMes(rows) {
  const multi = new Set(rows.map((r) => r.year)).size > 1
  return (r) => (multi ? `${MES_CORTO[r.month - 1]} ${String(r.year).slice(2)}` : MES_CORTO[r.month - 1])
}

/** "octubre", "enero a octubre" o "marzo, mayo". */
export function nombreMeses(months) {
  const ms = [...months].sort((x, y) => x - y)
  const n = (m) => MESES[m - 1].toLowerCase()
  if (ms.length > 2 && ms.every((m, i) => i === 0 || m === ms[i - 1] + 1)) return `${n(ms[0])} a ${n(ms.at(-1))}`
  return ms.map(n).join(', ')
}

/** Explica qué presupuesto usan los años que no tienen uno propio. */
export function notaPrestado(prestado, cmpYears, months = []) {
  return cmpYears
    .filter((y) => prestado[y])
    .map((y) => {
      const { base, hasta } = prestado[y]
      const usados = months.length
        ? months.filter((m) => m <= hasta)
        : Array.from({ length: hasta }, (_, i) => i + 1)
      if (!usados.length) return `${y} aún no tiene movimientos en los meses elegidos.`
      const parcial = usados.includes(hasta) ? '; el último mes puede estar incompleto' : ''
      return `${y} se compara con el presupuesto ${base} (${nombreMeses(usados)}${parcial}).`
    })
    .join(' ')
}

/** Descripción legible del período filtrado. */
export function periodo({ years, months }) {
  const a = years.length ? [...years].sort().join(', ') : 'Todos los años'
  if (!months.length) return `${a} · todos los meses`
  const ms = [...months].sort((x, y) => x - y)
  const seguidos = ms.length > 2 && ms.every((m, i) => i === 0 || m === ms[i - 1] + 1)
  const m = seguidos
    ? `${MESES[ms[0] - 1]} a ${MESES[ms.at(-1) - 1]}`
    : ms.map((x) => (ms.length > 3 ? MES_CORTO[x - 1] : MESES[x - 1])).join(', ')
  return `${a} · ${m}`
}
