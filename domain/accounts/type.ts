export type AccountType = 'engineer' | 'recruiter'
export function isAccountType(value: unknown): value is AccountType {
  return value === 'engineer' || value === 'recruiter'
}
export function accountHome(type: unknown) {
  return type === 'recruiter' ? '/employers/listings' : '/account'
}

export function signInDestination(kind: unknown, query: { intent?: unknown; edit?: unknown }) {
  if (kind === 'recruiter' && query.intent === 'post-role') {
    const edit = typeof query.edit === 'string' ? query.edit : undefined
    return { path: '/employers/post-a-role', query: { edit } }
  }
  return accountHome(kind)
}
