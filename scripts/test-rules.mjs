// Pruebas de las reglas de negocio y del motor de medidas con datos sintéticos.
import assert from 'node:assert/strict'
import { tipoPlanCuenta, montoEERR, tipoGasto, canonTipoGasto, centroArea, centroNombre, parseDate, num } from '../api/_lib/rules.js'
import { createEngine } from '../src/pnl/measures.js'

// --- reglas ---
assert.equal(tipoPlanCuenta('3110101002'), 'Ganancia')
assert.equal(tipoPlanCuenta(4510401003), 'Gasto')
assert.equal(tipoPlanCuenta('1110801001'), 'Activo')
assert.equal(montoEERR('Ganancia', 0, 1634371), 1634371)
assert.equal(montoEERR('Gasto', 4582001, 0), -4582001)
assert.equal(montoEERR('Activo', 5, 0), 0)

// "Gasto directo" (d minúscula) del plan debe calzar con la medida "Gasto Directo"
assert.equal(canonTipoGasto('Gasto directo'), 'Gasto Directo')
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroDescripcion: 'INT - Algo', clasifManoObra: 'Gasto directo' }), 'Gasto Directo')
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroDescripcion: 'GNN - General Empresa', clasifManoObra: '' }), 'Gasto Administrativo')
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroDescripcion: 'SST - General Servicio', clasifManoObra: '' }), 'Gasto Indirecto')
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroDescripcion: 'INT - Obra X', clasifManoObra: '' }), 'Gasto Directo')
// centro general del área = código XXXGNR; "General Prieto" es una obra
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroId: 'SSTGNR000000000', centroDescripcion: 'SST - General Servicio Técnico' }), 'Gasto Indirecto')
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroId: 'TYP260036000000', centroDescripcion: 'TYP - General Prieto' }), 'Gasto Directo')
assert.equal(centroArea('TYP - Magdalena 222'), 'TYP')
// plataformas digitales es indirecto aunque el plan diga directo
assert.equal(tipoGasto({ tipoPlan: 'Gasto', accountCode: '4510301020', centroId: 'INTA21AGDCON000', centroDescripcion: 'INT - Obra', clasifManoObra: 'Gasto Directo' }), 'Gasto Indirecto')
assert.equal(tipoGasto({ tipoPlan: 'Gasto', centroDescripcion: '', clasifManoObra: '' }), '')
assert.equal(tipoGasto({ tipoPlan: 'Ganancia', centroDescripcion: 'INT - X', clasifManoObra: '' }), '')

assert.equal(centroArea('GNN - General Administración'), 'General Administración')
assert.equal(centroArea('SST - Servicio'), 'Servicio técnico')
assert.equal(centroArea('XXX - nada'), '')
assert.equal(centroNombre('GNN - Gerencia Comercial'), 'Gerencia Comercial')

assert.deepEqual(parseDate('2025-12-31T00:00:00'), { y: 2025, m: 12, d: 31, iso: '2025-12-31' })
assert.equal(parseDate('3/9/2025 10:00:00').m, 3)
assert.equal(parseDate(45658).y, 2025) // serial de Sheets 2025-01-01
assert.equal(parseDate('1900-01-01T00:00:00'), null)
assert.equal(num('$ 1,234'), 1234)
assert.equal(num('-'), 0)

// --- motor de medidas ---
const data = {
  dict: {
    areas: ['Instalaciones', 'General Empresa'],
    tiposGasto: ['Gasto Directo', 'Gasto Indirecto', 'Gasto Administrativo'],
    clasifs: ['MATERIALES'],
    aliases: ['MATERIALES', 'MANO DE OBRA INDIRECTA', 'OTRO'],
  },
  cube: [
    // año, mes, área, tp, tg, cls, alias, flags, monto
    [2025, 1, 0, 0, -1, -1, 2, 0, 1000], // venta Instalaciones
    [2025, 1, 0, 0, -1, -1, 2, 1, 200], // venta en cuenta excluida del Económico
    [2025, 1, 0, 1, 0, 0, 0, 0, -300], // gasto directo materiales
    [2025, 1, 0, 1, 0, -1, 2, 2, -100], // gasto directo MO directa (flag 2)
    [2025, 1, 0, 1, 1, -1, 1, 0, -50], // indirecto MO indirecta
    [2025, 1, 1, 1, 2, -1, 2, 0, -150], // administrativo
  ],
  ppto: {
    ganancias: [[2025, 1, 0, 900]],
    gastos: [[2025, 1, 0, 0, -1, 400], [2025, 1, 0, 1, -1, 60], [2025, 1, 1, 2, -1, 120]],
  },
}
const e = createEngine(data)
const t = e.totals({})
assert.equal(t.ventasNeto, 1200)
assert.equal(t.gastoReal, 600)
assert.equal(t.utilidadReal, 600)
assert.equal(t.gastoDirecto, -400)
assert.equal(t.gastoDirectoMateriales, -300)
assert.equal(t.gastoDirectoMO, -100)
assert.equal(t.gastoIndirecto, -50)
assert.equal(t.gastoIndirectoMO, -50)
// presupuesto
assert.equal(t.pptoIngresos, 900)
assert.equal(t.pptoGastos, 580)
assert.equal(t.desviacionVenta, 300)
assert.equal(t.desviacionGasto, 20)
assert.equal(t.estadoResultadoEsperado, 440)
assert.ok(Math.abs(t.pctDesviacionIngreso - 300 / 900) < 1e-12)

// vista Económico excluye la cuenta 3110101002
assert.equal(e.totals({ vista: 'Económico' }).ventasNeto, 1000)
assert.equal(e.totals({ vista: 'Financiero' }).ventasNeto, 1200)
// slicer de área filtra hechos y presupuesto
const inst = e.totals({ areas: ['instalaciones'] })
assert.equal(inst.ventasNeto, 1200)
assert.equal(inst.pptoGastos, 460)
// slicer de tipo de gasto: excluye filas sin tipo (ventas) pero no el PPTO de ganancias
const dir = e.totals({ tipos: ['Gasto Directo'] })
assert.equal(dir.ventasNeto, 0)
assert.equal(dir.gastoReal, 400)
assert.equal(dir.pptoIngresos, 900)
// agrupado por área
const byArea = e.aggregate({}, ['area'])
assert.equal(byArea.find((r) => r.area === 'General Empresa').gastoAdministrativo, -150)
// DesviacionGasto = 0 si no hay presupuesto de gasto
assert.equal(e.totals({ years: [2024] }).desviacionGasto, null)
// la desviación solo compara años con presupuesto
const conExtra = createEngine({ ...data, cube: [...data.cube, [2026, 1, 0, 0, -1, -1, 2, 0, 5000]] })
// un año posterior sin presupuesto usa el último, solo hasta su último mes con datos
assert.deepEqual(conExtra.pptoPrestado[2026], { base: 2025, hasta: 1 })
assert.equal(conExtra.totals({ years: [2026] }).pptoIngresos, 900)
assert.equal(conExtra.totals({ years: [2026] }).desviacionVenta, 4100)
assert.equal(conExtra.totals({ years: [2025] }).desviacionVenta, 300)
assert.equal(conExtra.totals({ years: [2024] }).desviacionVenta, null)

// --- estado de resultado por área ---
const e2 = createEngine({
  dict: { ...data.dict, areas: ['Instalaciones', 'General Empresa', 'TYP'] },
  cube: [...data.cube, [2025, 1, 2, 0, -1, -1, 2, 0, 80], [2025, 1, -1, 1, -1, -1, 2, 0, -7]],
  ppto: data.ppto,
})
const es = e2.estado({})
const int = es.areas.find((a) => a.sigla === 'INT')
assert.equal(int.ventas, 1200)
assert.equal(int.directo, -400)
assert.equal(int.bruta, 800)
assert.equal(int.indirecto, -50)
assert.equal(int.utilidad, 750)
assert.ok(Math.abs(int.margenBruto - 800 / 1200) < 1e-12)
assert.deepEqual(es.areas.map((a) => a.sigla), ['SST', 'RCT', 'INT', 'TYP', 'RBP', 'ING'])
assert.equal(es.areas.find((a) => a.sigla === 'SST').margenBruto, null)
assert.equal(es.total.utilidad, 830)
assert.equal(es.general.neto, -150)
assert.equal(es.sinCentro.neto, -7)
assert.equal(es.resultado, 673)
// cuadra con ingresos - gastos contables
assert.equal(es.resultado, e2.totals({}).utilidadReal)
// en el estado de resultado el tipo de gasto filtra solo gastos: las ventas se mantienen
const soloDir = e2.estado({ tipos: ['Gasto Directo'] })
assert.equal(soloDir.total.ventas, 1280)
assert.equal(soloDir.total.directo, -400)
assert.equal(soloDir.total.indirecto, 0)
// filtro por centro de negocio: filtra ventas y gastos, y deja sin presupuesto
const porObra = createEngine({
  ...data,
  dict: { ...data.dict, centros: [{ id: 'A', nombre: 'Obra A', area: 'Instalaciones' }, { id: 'B', nombre: 'Obra B', area: 'Instalaciones' }] },
  cube: [
    [2024, 1, 0, 0, -1, -1, 2, 0, 50, 0],
    [2025, 1, 0, 0, -1, -1, 2, 0, 1000, 0],
    [2025, 1, 0, 1, 0, -1, 2, 0, -300, 0],
    [2025, 2, 0, 0, -1, -1, 2, 0, 70, 1],
  ],
})
const obraA = porObra.totals({ centros: ['A'], years: [2025] })
assert.equal(obraA.ventasNeto, 1000)
assert.equal(obraA.gastoReal, 300)
assert.equal(obraA.pptoIngresos, 0)
assert.equal(obraA.desviacionVenta, null)
assert.equal(porObra.estado({ centros: ['B'] }).total.ventas, 70)
assert.equal(porObra.porCentro({ years: [2025] }).centros.length, 2)
// año anterior: mismo período, hasta el último mes con movimientos
assert.deepEqual(porObra.anterior({ years: [2025], months: [] }).filters.months, [1, 2])
assert.equal(porObra.anterior({ years: [2025], months: [1] }).year, 2024)
assert.equal(porObra.anterior({ years: [2024], months: [] }), null)
assert.equal(porObra.anterior({ years: [2024, 2025], months: [] }), null)
// desglose por período
const { columnasPeriodo } = await import('../src/pnl/periodos.js')
const um = { 2025: 12, 2026: 11 }
const tri = columnasPeriodo({ years: [2026], months: [] }, 'trimestre', um)
assert.deepEqual(tri.map((c) => c.titulo), ['T1 2026', 'T2 2026', 'T3 2026', 'T4 2026'])
assert.deepEqual(tri[3].months, [10, 11])
assert.deepEqual(tri.map((c) => c.parcial), [false, false, false, true])
assert.equal(columnasPeriodo({ years: [2026], months: [] }, 'cuatrimestre', um).length, 3)
assert.equal(columnasPeriodo({ years: [2026], months: [] }, 'semestre', um).length, 2)
assert.deepEqual(columnasPeriodo({ years: [], months: [] }, 'anio', um).map((c) => c.titulo), ['2025', '2026'])
assert.deepEqual(columnasPeriodo({ years: [2026], months: [1, 2, 3, 7, 8, 9] }, 'trimestre', um).map((c) => c.titulo), ['T1 2026', 'T3 2026'])
assert.equal(columnasPeriodo({ years: [2025, 2026], months: [] }, 'mes', um).length, 23)
assert.deepEqual(columnasPeriodo({ years: [2026], months: [] }, '', um), [])
console.log('OK: reglas y medidas')
