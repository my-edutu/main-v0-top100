import { SCRIPT_URL } from '@marsidev/react-turnstile'

type TurnstileApi = NonNullable<Window['turnstile']>
let loading: Promise<TurnstileApi> | undefined

/** Share one SDK request across forms. A failed download can be retried in place. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile?.render) return Promise.resolve(window.turnstile)
  if (loading) return loading
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = SCRIPT_URL + '?render=explicit'
    script.async = true
    const timeout = window.setTimeout(fail, 20_000)
    function fail() {
      clearTimeout(timeout)
      script.onload = script.onerror = null
      script.remove()
      reject(new Error('Security check could not load.'))
    }
    script.onerror = fail
    script.onload = () => {
      if (!window.turnstile?.render) return fail()
      clearTimeout(timeout)
      resolve(window.turnstile)
    }
    document.head.appendChild(script)
  }).finally(() => { loading = undefined })
  return loading
}
