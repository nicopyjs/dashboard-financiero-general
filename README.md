# NEB Chile — Análisis Estado de Resultado

Réplica web del reporte Power BI "Análisis Estado de Resultado". Los datos salen de
Google Sheets / Drive (Defontana vía ETL) y se leen en el servidor con una Service Account.

## Arquitectura

```
Google Sheets / Drive ──(Service Account)──▶ api/*.js (Vercel Functions) ──▶ React (Vite)
```

- `api/_lib/` — cliente de Google (con reintentos por cuota), reglas de negocio (`rules.js`), carga y cubos (`model.js`), presupuesto (`ppto.js`).
- `api/pnl.js` — cubo agregado, cubo por centro de negocio, presupuesto y diccionarios.
- `api/detalle.js` — drill-down: por comprobante, por cuenta o movimiento a movimiento (paginado).
- `src/pnl/measures.js` — medidas y estado de resultado por área, calculados en el navegador.
- `src/pnl/*Page(s).jsx` — Utilidad por área (inicio), Resultado por área, Resultado empresa, Ingresos, Egresos, sus detalles y Centros de negocio.
- La portada compara cada área con el presupuesto y con el mismo período del año anterior; se puede imprimir o guardar en PDF.
- Las cifras de la portada, de los estados de resultado y de la tabla de centros abren sus movimientos
  (`linea` en `/api/detalle`); la ventana comprueba que la suma cuadre.
- Los filtros permiten marcar varios trimestres, cuatrimestres o semestres. En Resultado por área, «Ver por»
  muestra una columna por período (`src/pnl/periodos.js`), comparable con presupuesto o año anterior.
- Cada pestaña guarda sus propios filtros. El tema claro/oscuro se define con variables CSS en `src/index.css`.

## Estado de resultado

```
Ventas del área − Gasto directo            = Utilidad bruta   (margen bruto % = utilidad bruta / ventas)
Utilidad bruta  − Gasto indirecto          = Utilidad del área
Σ utilidad (SST, RCT, INT, TYP, RBP, ING)
  + neto de centros generales (GNN, GNR)
  + movimientos sin centro de negocio      = Resultado de la empresa  (= ingresos − gastos contables)
```

Gasto indirecto del área = todo su gasto que no está clasificado como directo.

## Fuentes

| Dato | Fuente |
|---|---|
| Asientos contables | `Defontana - Movimientos contables` → `hist_details_2021…2026` + `three_months_voucher_details` (se deduplican) |
| Plan de cuentas | `Planes_de_cuenta_NEB` → `ClasificaciónPlanCuentas` |
| Centros de negocio | `centros_negocios` → `Hoja1` |
| Presupuesto 2025 | `PPTO 2025 Tabulado.xlsx` (Drive, hojas `Ganancias` y `AnexoPsto`) |

Los IDs están en `api/_lib/config.js`. Cada archivo debe estar compartido (lector) con la Service Account.

## Configuración

1. Copia `.env.example` a `.env.local` y completa `GOOGLE_SERVICE_ACCOUNT_EMAIL` y
   `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` (la llave en una línea, con los saltos como `\n`).
2. En el proyecto de GCP deben estar habilitadas la **Sheets API** y la **Drive API**.
3. Las mismas variables van en Vercel (Settings → Environment Variables).

```bash
npm run dev                    # sirve el front y /api localmente
node scripts/test-rules.mjs    # pruebas de reglas y medidas (sin credenciales)
node scripts/validate.mjs      # compara contra scripts/baseline.mjs (local, no versionado) y las credenciales
```

## Reglas del modelo que conviene recordar

- `Tipo_Plan_Cuenta` sale del primer dígito del código de cuenta (3 = Ganancia, 4 = Gasto).
- `Monto_EERR` = crédito si existe, si no débito × −1 (solo Ganancia/Gasto).
- `TipoGasto`: manda `Clasificacion_manoObra` del plan; si no, centro `GN…` = Administrativo,
  centro general del área (código `XXXGNR…`) = Indirecto, resto = Directo. "TYP - General Prieto"
  es una obra, por lo tanto Directo. DAX no distingue mayúsculas
  ("Gasto directo" = "Gasto Directo"); aquí se normaliza.
- El filtro **Provisiones** reemplaza a la "vista" del reporte original: **Sin provisiones** (antes Económico) excluye la cuenta `3110101002`; **Con provisiones** (antes Financiero) incluye todas.
- Excepción fijada en `rules.js` (`TIPO_POR_CUENTA`): Plataformas digitales (`4510301020`) es Gasto
  Indirecto aunque la hoja del plan diga Directo. Power BI sigue leyendo la hoja.
- El presupuesto de ganancias no depende de tipo de gasto ni de clasificación.
- Los años posteriores al último presupuesto cargado (hoy 2026) se comparan con ese presupuesto
  (2025), mes a mes y hasta el último mes con movimientos. Antes de 2025 no hay desviación.
