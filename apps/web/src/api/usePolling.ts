import { useCallback, useEffect, useRef, useState } from 'react'

type Loader<T> = (signal: AbortSignal) => Promise<T>

/** Pass a stable loader. Changing it clears the previous result and starts a new poll. */
export function usePolling<T>(load: Loader<T>, interval = 1500) {
  const [state, setState] = useState({ load, data: null as T | null, error: null as unknown })
  const refreshRef = useRef<(() => void) | null>(null)
  const refresh = useCallback(() => refreshRef.current?.(), [])
  const sameLoader = state.load === load

  if (!sameLoader) setState({ load, data: null, error: null })

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    let running = false
    let queued = false

    async function run() {
      if (controller.signal.aborted) return
      running = true
      queued = false
      try {
        const data = await load(controller.signal)
        if (!controller.signal.aborted && !queued) setState({ load, data, error: null })
      } catch (error) {
        if (!controller.signal.aborted && !queued) {
          setState(previous => ({ load, data: previous.data, error }))
        }
      } finally {
        running = false
        if (!controller.signal.aborted) {
          timer = setTimeout(run, queued ? 0 : interval)
        }
      }
    }

    refreshRef.current = () => {
      if (running) {
        queued = true
      } else {
        clearTimeout(timer)
        void run()
      }
    }
    void run()

    return () => {
      refreshRef.current = null
      clearTimeout(timer)
      controller.abort()
    }
  }, [load, interval])

  return { data: sameLoader ? state.data : null, error: sameLoader ? state.error : null, refresh }
}
