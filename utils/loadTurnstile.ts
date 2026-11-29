interface Turnstile {
  render: (container: HTMLElement, options: {
    sitekey: string
    action: string
    theme: 'light'
    callback: (token: string) => void
    'error-callback': () => void
    'expired-callback': () => void
    'timeout-callback': () => void
  }) => string
  reset: (widget: string) => void
  remove: (widget: string) => void
}

declare global {
  interface Window { turnstile?: Turnstile }
}

let loading: Promise<Turnstile> | undefined

export function loadTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loading) return loading

  loading = new Promise<Turnstile>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
    script.async = true
    function failed() {
      script.remove()
      loading = undefined
      reject(new Error('Verification could not load.'))
    }
    script.onload = () => window.turnstile ? resolve(window.turnstile) : failed()
    script.onerror = failed
    document.head.appendChild(script)
  })
  return loading
}
