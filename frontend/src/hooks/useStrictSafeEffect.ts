import { useEffect, type DependencyList } from 'react'

export function useStrictSafeEffect(
  effect: () => void | (() => void),
  deps: DependencyList
) {
  useEffect(() => {
    let cleanup: void | (() => void)

    const timer = window.setTimeout(() => {
      cleanup = effect()
    }, 0)

    return () => {
      window.clearTimeout(timer)
      if (typeof cleanup === 'function') {
        cleanup()
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}
