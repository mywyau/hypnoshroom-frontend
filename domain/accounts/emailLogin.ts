import type { AccountType } from './type'

const key = 'hypnoshroom-email-login'

export function rememberEmailLogin(type: AccountType | undefined, query: { intent?: unknown; edit?: unknown }) {
  try {
    if (!type) return localStorage.removeItem(key)
    const posting = type === 'recruiter' && query.intent === 'post-role'
    localStorage.setItem(key, JSON.stringify({ type, posting, edit: posting && typeof query.edit === 'string' ? query.edit : undefined }))
  } catch { /* The generic callback also works without browser storage. */ }
}

export function takeEmailLogin() {
  try {
    const saved = localStorage.getItem(key)
    localStorage.removeItem(key)
    if (!saved) return
    const entry = JSON.parse(saved)
    if (entry?.type === 'engineer') return { path: '/login/engineer', query: {} }
    if (entry?.type === 'recruiter') {
      const edit = typeof entry.edit === 'string' ? entry.edit : undefined
      return { path: '/login/employer', query: entry.posting === true ? { intent: 'post-role', edit } : {} }
    }
  } catch { /* Previously issued links can finish on the generic callback. */ }
}
