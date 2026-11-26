// Trimestres, cuatrimestres, semestres y años como grupos de meses.

import { MESES } from './measures.js'

export const GRANOS = [
  { id: 'mes', label: 'Mes', largo: 1 },
  { id: 'trimestre', label: 'Trimestre', largo: 3, sigla: 'T' },
  { id: 'cuatrimestre', label: 'Cuatrimestre', largo: 4, sigla: 'C' },
  { id: 'semestre', label: 'Semestre', largo: 6, sigla: 'S' },
  { id: 'anio', label: 'Año', largo: 12 },
]

const corto = (m) => MESES[m - 1].slice(0, 3).toLowerCase()

/** Los períodos de un grano dentro del año: [{ numero, meses }]. */
export function periodosDe(largo) {
  return Array.from({ length: 12 / largo }, (_, i) => ({
    numero: i + 1,
    meses: Array.from({ length: largo }, (_, j) => i * largo + j + 1),
  }))
}

/**
 * Columnas del desglose según los filtros.
 *   filtros   : { years, months } (listas vacías = todo)
 *   grano     : id de GRANOS
 *   ultimoMes : { año: último mes con movimientos }
 * Cada columna: { id, year, months, titulo, detalle, parcial }.
 * Se omiten los períodos sin movimientos o fuera de los meses elegidos.
 */
export function columnasPeriodo(filtros, grano, ultimoMes) {
  const g = GRANOS.find((x) => x.id === grano)
  if (!g) return []
  const conDatos = Object.keys(ultimoMes).map(Number)
  const years = (filtros.years.length ? filtros.years.filter((y) => conDatos.includes(y)) : conDatos).sort()
  const ultimoAnio = Math.max(...conDatos)
  const varios = years.length > 1

  return years.flatMap((year) =>
    periodosDe(g.largo).flatMap(({ numero, meses }) => {
      const months = meses.filter(
        (m) => m <= ultimoMes[year] && (!filtros.months.length || filtros.months.includes(m))
      )
      if (!months.length) return []
      // Incompleto: faltan meses, o incluye el mes en curso.
      const parcial =
        months.length < meses.length || (year === ultimoAnio && months.includes(ultimoMes[year]))
      const titulo =
        g.id === 'anio'
          ? String(year)
          : g.id === 'mes'
            ? `${MESES[numero - 1].slice(0, 3)}${varios ? ` ${year}` : ''}`
            : `${g.sigla}${numero} ${year}`
      const seguidos = months.every((m, i) => i === 0 || m === months[i - 1] + 1)
      const rango =
        months.length === 1
          ? corto(months[0])
          : seguidos
            ? `${corto(months[0])}–${corto(months.at(-1))}`
            : months.map(corto).join(', ')
      return [{ id: `${year}-${numero}`, year, months, titulo, detalle: rango, parcial }]
    })
  )
}
