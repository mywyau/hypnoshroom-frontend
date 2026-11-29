import { isAccountType, type AccountType } from '~/domain/accounts/type'

type Workspace = AccountType | 'needs_review' | 'unassigned' | 'unavailable'

export function useAccountType() {
  const user = useAccountUser()
  const state = useState<{ id: string; kind: Workspace } | null>('account-type', () => null)
  const kind = computed(() => state.value && state.value.id === user.value?.id ? state.value.kind : null)
  async function refresh() {
    const id = user.value?.id
    state.value = null
    if (!id) return
    try {
      const { data } = await useAccountClient().from('account_types').select('kind').eq('user_id', id).maybeSingle().throwOnError()
      if (user.value?.id === id) {
        const value = data?.kind
        let workspace: Workspace = 'unavailable'
        if (!data) workspace = 'unassigned'
        else if (isAccountType(value) || value === 'needs_review') workspace = value
        state.value = { id, kind: workspace }
      }
    } catch {
      if (user.value?.id === id) state.value = { id, kind: 'unavailable' }
    }
  }
  return { kind, refresh }
}
