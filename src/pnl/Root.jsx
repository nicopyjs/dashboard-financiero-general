import { useEffect, useState } from 'react'
import { PnlProvider, usePnl } from './PnlProvider'
import { NavBar } from './layout'
import { Resumen } from './ResumenPage'
import { Ingresos, IngresosDetalle } from './IngresosPages'
import { Egresos, EgresosDetalle } from './EgresosPages'
import { EerrArea, EerrEmpresa } from './EerrPages'
import { Centros } from './CentrosPage'
import { Loader } from './ui'
import { VentanaMovimientos } from './tables'

const readRoute = () => window.location.hash.replace(/^#\/?/, '').split('?')[0]

function useRoute() {
  const [route, setRoute] = useState(readRoute)
  useEffect(() => {
    const onChange = () => {
      setRoute(readRoute())
      window.scrollTo({ top: 0 })
    }
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return route
}

const PAGES = {
  '': Resumen,
  ingresos: Ingresos,
  'ingresos-detalle': IngresosDetalle,
  egresos: Egresos,
  'egresos-detalle': EgresosDetalle,
  'eerr-area': EerrArea,
  'eerr-empresa': EerrEmpresa,
  resumen: Centros,
}

function Shell() {
  const route = useRoute()
  const { status, error, reload, engine, setMovimientos } = usePnl()
  useEffect(() => setMovimientos(null), [route, setMovimientos])

  if (status === 'loading') return <Loader />

  if (status === 'error') {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen gap-4 px-6 text-center">
        <p className="text-accent-red text-sm font-medium">No se pudieron cargar los datos</p>
        <p className="text-txt-secondary text-xs max-w-xl break-words">{error}</p>
        <button type="button" onClick={reload} className="btn">
          Reintentar
        </button>
      </div>
    )
  }

  const current = route in PAGES ? route : ''
  const Page = PAGES[current]
  const presupuesto = engine.pptoPropios.join(', ')
  return (
    <div className="min-h-screen flex flex-col">
      <NavBar route={current} />
      <main className="flex-1">
        {/* key: cada pestaña monta de cero y no arrastra estado de la anterior. */}
        <Page key={current} />
      </main>
      <VentanaMovimientos />
      <footer className="px-6 py-4 border-t border-border text-center">
        <p className="text-txt-secondary text-xs">
          NEB Chile · Defontana (asientos contables) vía Google Sheets{presupuesto && ` · Presupuesto ${presupuesto}`}
        </p>
      </footer>
    </div>
  )
}

export default function Root() {
  return (
    <PnlProvider>
      <Shell />
    </PnlProvider>
  )
}
