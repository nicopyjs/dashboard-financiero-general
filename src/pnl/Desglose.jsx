import { Abrible, signo } from './ui'
import { descargarCsv } from './tables'
import { clp, pct } from './format'

/** Comparación bajo la cifra: referencia, diferencia y % (si tiene sentido). */
function Comparacion({ etiqueta, referencia, actual }) {
  if (referencia == null || actual == null) return null
  const d = actual - referencia
  return (
    <span className="block text-[11px] font-normal leading-tight mt-0.5">
      <span className="block text-txt-secondary">
        {etiqueta} {clp(referencia)}
      </span>
      <span className={`block ${signo(d)}`}>
        {d > 0 ? '+' : ''}
        {clp(d)}
        {referencia * actual > 0 && ` (${pct(d / Math.abs(referencia))})`}
      </span>
    </span>
  )
}

/**
 * Estado de resultado con una columna por período más el total.
 *   filas    : [{ key, pKey?, label, strong?, indent?, pct? }]
 *   columnas : [{ id, titulo, detalle, parcial?, esTotal?, year,
 *                 linea, ppto, cmp, prev, prevYear, abrir(fila, valor) }]
 *     linea = real del período; ppto/cmp = línea con presupuesto; prev = año anterior
 *   comparar : '' | 'ppto' | 'prev'
 */
export function TablaDesglose({ filas, columnas, comparar }) {
  const exportar = () => {
    const cols = [{ key: 'concepto', label: 'Concepto' }]
    columnas.forEach((c) => {
      cols.push({ key: c.id, label: c.titulo })
      if (comparar) cols.push({ key: `${c.id}-ref`, label: `${c.titulo} ${comparar === 'ppto' ? 'presupuesto' : 'año anterior'}` })
    })
    const datos = filas.map((f) => {
      const o = { concepto: f.label }
      const texto = (v) => (v == null ? '' : f.pct ? pct(v) : v)
      columnas.forEach((c) => {
        o[c.id] = texto(c.linea[f.key])
        if (comparar === 'ppto') o[`${c.id}-ref`] = f.pKey ? texto(c.ppto?.[f.pKey]) : ''
        if (comparar === 'prev') o[`${c.id}-ref`] = texto(c.prev?.[f.key])
      })
      return o
    })
    descargarCsv('estado-de-resultado-por-periodo-neb', cols, datos)
  }

  return (
    <div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm tabular-nums border-separate border-spacing-0">
          <thead>
            <tr>
              <th className="sticky left-0 z-10 bg-surface text-left align-bottom text-[11px] uppercase tracking-wider font-semibold text-txt-secondary border-b border-border py-2 pr-3">
                Concepto
              </th>
              {columnas.map((c) => (
                <th key={c.id} scope="col" className={`text-right align-bottom border-b border-border py-2 px-3 whitespace-nowrap ${c.esTotal ? 'bg-elevated rounded-t-lg' : ''}`}>
                  <span className="block text-txt-primary font-bold">{c.titulo}</span>
                  <span className="block text-[11px] font-normal text-txt-secondary">{c.detalle}</span>
                  {c.parcial && (
                    <span className="inline-block mt-0.5 text-[10px] font-medium text-accent-amber border border-accent-amber/50 rounded-full px-1.5">
                      parcial
                    </span>
                  )}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.key}>
                <th
                  scope="row"
                  className={`sticky left-0 z-10 text-left whitespace-nowrap align-top border-b border-border/60 py-2 pr-3 pl-2 ${
                    f.strong
                      ? 'bg-elevated font-semibold text-txt-primary'
                      : `bg-surface font-normal ${f.pct ? 'text-txt-secondary text-xs italic' : f.indent ? 'text-txt-secondary text-xs' : 'text-txt-primary'}`
                  }`}
                  style={f.indent ? { paddingLeft: f.indent * 14 } : undefined}
                >
                  {f.label}
                </th>
                {columnas.map((c) => {
                  const v = c.linea[f.key]
                  const color = f.strong || f.pct ? signo(v) : f.indent ? 'text-txt-secondary text-xs' : 'text-txt-primary'
                  const hayPpto = !!c.ppto && !!f.pKey && !!(c.ppto.pVentas || c.ppto.pDirecto || c.ppto.pIndirecto)
                  return (
                    <td
                      key={c.id}
                      className={`text-right whitespace-nowrap align-top border-b border-border/60 py-2 px-3 ${color} ${f.strong ? 'font-semibold bg-elevated' : ''} ${c.esTotal ? 'bg-elevated font-semibold' : ''} ${f.pct ? 'text-xs' : ''}`}
                    >
                      {f.pct ? (
                        pct(v)
                      ) : (
                        <Abrible value={v} onClick={() => c.abrir(f, v, c.year, c.months)}>
                          {clp(v)}
                        </Abrible>
                      )}
                      {comparar === 'ppto' && hayPpto && (
                        <Comparacion etiqueta="Ppto" referencia={c.ppto[f.pKey]} actual={c.cmp[f.key]} />
                      )}
                      {comparar === 'prev' && !f.pct && c.prev && (
                        <Comparacion etiqueta={`${c.prevYear}:`} referencia={c.prev[f.key]} actual={v} />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex justify-end mt-3">
        <button type="button" className="btn" onClick={exportar}>
          Descargar esta tabla (CSV)
        </button>
      </div>
    </div>
  )
}

/** Botones de selección única. */
export function Segmentado({ label, options, value, onChange }) {
  return (
    <div className="flex items-center gap-2 flex-wrap">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-txt-secondary">{label}</span>
      <div className="flex flex-wrap rounded-lg border border-border overflow-hidden" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={value === o.id}
            onClick={() => onChange(o.id)}
            className={`px-3 py-1.5 text-xs font-medium ${value === o.id ? 'bg-accent-blue text-white' : 'text-txt-secondary hover:bg-elevated'}`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  )
}
