import { useEffect, useRef } from 'react'

const INTERVAL = 30_000
const MIN_GAP = 3_000

// Vuelve a pedir los datos al regresar a la pestaña y cada 30 s mientras está visible,
// para ver los cambios hechos desde otro equipo sin recargar la página.
// shortcut: consulta periódica (hasta 30 s de retraso); si hiciera falta tiempo real, pasar a Server-Sent Events.
export default function useAutoRefresh(refresh) {
  const latest = useRef(refresh)
  useEffect(() => { latest.current = refresh })

  useEffect(() => {
    let last = Date.now()
    function run() {
      if (document.hidden || Date.now() - last < MIN_GAP) return
      // No pisa lo que se está editando: panel lateral, diálogo abierto o un campo con el foco
      if (document.querySelector('dialog[open]') || document.activeElement?.matches('input, select, textarea')) return
      last = Date.now()
      latest.current()
    }
    const timer = setInterval(run, INTERVAL)
    document.addEventListener('visibilitychange', run)
    window.addEventListener('focus', run)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', run)
      window.removeEventListener('focus', run)
    }
  }, [])
}
