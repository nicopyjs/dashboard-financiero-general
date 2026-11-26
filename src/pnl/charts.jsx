import { useMemo } from 'react'
import {
  ComposedChart,
  BarChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
} from 'recharts'
import { Empty } from './ui'
import { usePnl } from './PnlProvider'
import { clp, compacto, etiquetaMes, MES_CORTO } from './format'

// Los colores viven en index.css: cambian solos entre modo claro y oscuro.
export const COLORS = {
  ventas: 'var(--viz-ventas)',
  gasto: 'var(--viz-gasto)',
  resultado: 'var(--viz-resultado)',
  ppto: 'var(--viz-ppto)',
  grid: 'var(--viz-grid)',
  eje: 'var(--viz-eje)',
}

/** Un color fijo por año: no cambia al filtrar. */
export const colorAnio = (year) => `var(--viz-s${(((year - 2021) % 6) + 6) % 6})`

const axis = { tick: { fill: COLORS.eje, fontSize: 11 }, axisLine: false, tickLine: false }
const cursor = { fill: COLORS.grid, opacity: 0.35 }
const margin = { top: 8, right: 8, left: 4, bottom: 0 }

// El texto de la leyenda usa el color de texto, no el de la serie.
const legend = (
  <Legend
    iconSize={10}
    wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
    formatter={(v) => <span className="text-txt-secondary">{v}</span>}
  />
)

// Con pocas categorías Recharts separa las barras angostas: se fija el ancho.
const anchoBarra = (n) => (n <= 3 ? 36 : n <= 12 ? 16 : undefined)

export function ChartTooltip({ active, payload, label, share = false }) {
  if (!active || !payload?.length) return null
  const total = share ? payload.reduce((s, p) => s + Math.abs(p.value ?? 0), 0) : 0
  return (
    <div className="bg-surface border border-border rounded-xl p-3 shadow-2xl text-xs min-w-[220px]">
      <p className="text-txt-primary mb-2 font-semibold">{label}</p>
      <div className="space-y-1">
        {payload.map((p) => (
          <div key={p.dataKey} className="flex justify-between gap-6">
            <span className="flex items-center gap-2 text-txt-secondary">
              <span className="w-2.5 h-2.5 rounded-sm inline-block" style={{ background: p.color || p.fill }} />
              {p.name}
            </span>
            <span className="text-txt-primary font-semibold tabular-nums">
              {clp(p.value)}
              {share && total > 0 && (
                <span className="text-txt-secondary font-normal"> · {Math.round((Math.abs(p.value) / total) * 100)}%</span>
              )}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * Barras mensuales de tres series + línea del acumulado de la última.
 * rows: [{ year, month, ... }]; series: [{ name, color, get(fila) }]
 */
export function MensualChart({ rows, series, acumulado = true }) {
  const data = useMemo(() => {
    const label = etiquetaMes(rows)
    let acum = 0
    return rows.map((r) => {
      const o = { mes: r.etiqueta ?? label(r) }
      series.forEach((s, i) => (o[`s${i}`] = s.get(r)))
      acum += o[`s${series.length - 1}`]
      o.acum = acum
      return o
    })
  }, [rows, series])

  if (!data.length) return <Empty />
  const last = series.at(-1)
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ComposedChart data={data} margin={margin} barGap={2}>
        <CartesianGrid stroke={COLORS.grid} vertical={false} />
        <XAxis dataKey="mes" {...axis} tickMargin={8} minTickGap={8} />
        <YAxis {...axis} tickFormatter={compacto} width={68} />
        <ReferenceLine y={0} stroke={COLORS.eje} />
        <Tooltip content={<ChartTooltip />} cursor={cursor} />
        {legend}
        {series.map((s, i) => (
          <Bar isAnimationActive={false} key={s.name} dataKey={`s${i}`} name={s.name} fill={s.color} radius={[3, 3, 0, 0]} barSize={anchoBarra(data.length)} />
        ))}
        {acumulado && data.length > 1 && (
          <Line
            type="monotone"
            dataKey="acum"
            name={`Acumulado: ${last.name.toLowerCase()}`}
            stroke={last.color}
            strokeWidth={2}
            strokeDasharray="5 4"
            dot={{ r: 3, fill: last.color }}
            isAnimationActive={false}
          />
        )}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/** Una barra por año (real) y una línea por año con presupuesto, mes a mes. */
export function ComboMensual({ rows, realKey, pptoKey, realLabel, color }) {
  const prestado = usePnl().engine.pptoPrestado
  const { data, realYears, pptoYears } = useMemo(() => {
    const years = [...new Set(rows.map((r) => r.year))].sort((a, b) => a - b)
    const data = MES_CORTO.map((mes, i) => {
      const o = { mes }
      for (const y of years) {
        const r = rows.find((x) => x.year === y && x.month === i + 1)
        // null = sin dato: no se dibuja como cero.
        o[`real${y}`] = r?.[realKey] || null
        o[`ppto${y}`] = r?.[pptoKey] || null
      }
      return o
    }).filter((d) => Object.entries(d).some(([k, v]) => k !== 'mes' && v != null))
    return {
      data,
      realYears: years.filter((y) => data.some((d) => d[`real${y}`] != null)),
      pptoYears: years.filter((y) => data.some((d) => d[`ppto${y}`] != null)),
    }
  }, [rows, realKey, pptoKey])

  if (!data.length) return <Empty />
  const n = data.length * Math.max(1, realYears.length)
  return (
    <ResponsiveContainer width="100%" height={320}>
      <ComposedChart data={data} margin={margin} barGap={2}>
        <CartesianGrid stroke={COLORS.grid} vertical={false} />
        <XAxis dataKey="mes" {...axis} tickMargin={8} />
        <YAxis {...axis} tickFormatter={compacto} width={68} />
        <ReferenceLine y={0} stroke={COLORS.eje} />
        <Tooltip content={<ChartTooltip />} cursor={cursor} />
        {legend}
        {realYears.map((y) => (
          // Recharts empareja los ítems por key: barras y líneas no pueden compartirla.
          <Bar isAnimationActive={false} key={`bar-${y}`} dataKey={`real${y}`} name={`${realLabel} ${y}`} fill={realYears.length === 1 ? color : colorAnio(y)} radius={[3, 3, 0, 0]} barSize={anchoBarra(n)} />
        ))}
        {pptoYears.map((y) => (
          <Line
            key={`line-${y}`}
            type="monotone"
            dataKey={`ppto${y}`}
            name={prestado[y] ? `Presupuesto ${prestado[y].base} (para ${y})` : `Presupuesto ${y}`}
            strokeDasharray={prestado[y] ? '6 4' : undefined}
            stroke={COLORS.ppto}
            strokeWidth={2}
            dot={{ r: 4, fill: COLORS.ppto }}
            isAnimationActive={false}
          />
        ))}
      </ComposedChart>
    </ResponsiveContainer>
  )
}

/**
 * Barras horizontales por categoría. series: [{ key, name, color }].
 */
export function BarrasH({ data, category, series, width = 160 }) {
  if (!data.length) return <Empty />
  const alto = data.length * (series.length * 16 + 18) + 50
  return (
    <ResponsiveContainer width="100%" height={Math.max(200, alto)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 16, left: 4, bottom: 0 }} barGap={2}>
        <CartesianGrid stroke={COLORS.grid} horizontal={false} />
        <XAxis type="number" {...axis} tickFormatter={compacto} />
        <YAxis type="category" dataKey={category} {...axis} width={width} interval={0} />
        <ReferenceLine x={0} stroke={COLORS.eje} />
        <Tooltip content={<ChartTooltip />} cursor={cursor} />
        {series.length > 1 && legend}
        {series.map((s) => (
          <Bar isAnimationActive={false} key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[0, 3, 3, 0]} barSize={14} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}

/** Barras mensuales apiladas; admite montos negativos (reversos). */
export function ApiladoMensual({ data, series }) {
  if (!data.length) return <Empty />
  return (
    <ResponsiveContainer width="100%" height={320}>
      <BarChart data={data} stackOffset="sign" margin={margin}>
        <CartesianGrid stroke={COLORS.grid} vertical={false} />
        <XAxis dataKey="mes" {...axis} tickMargin={8} minTickGap={8} />
        <YAxis {...axis} tickFormatter={compacto} width={68} />
        <ReferenceLine y={0} stroke={COLORS.eje} />
        <Tooltip content={<ChartTooltip share />} cursor={cursor} />
        {legend}
        {series.map((s) => (
          <Bar isAnimationActive={false} key={s.key} dataKey={s.key} name={s.name} stackId="g" fill={s.color} stroke="rgb(var(--c-surface))" strokeWidth={1} maxBarSize={44} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
