<script setup lang="ts">
import { takeEmailLogin } from '~/domain/accounts/emailLogin'
import { signInDestination } from '~/domain/accounts/type'
definePageMeta({
  key: route => route.path,
  middleware: to => {
    if (import.meta.client && to.path === '/login' && (to.query.code || to.query.error || to.hash.includes('error='))) {
      const entry = takeEmailLogin()
      if (entry) return navigateTo({ path: entry.path, query: { ...to.query, ...entry.query }, hash: to.hash }, { replace: true })
    }
  },
  validate: route => !route.params.audience || ['employer', 'engineer'].includes(String(route.params.audience)),
})
const config = useRuntimeConfig().public
const enabled = Boolean(config.employerSupabaseUrl && config.employerSupabaseKey)
const route = useRoute()
const loginType = route.params.audience === 'employer' ? 'recruiter' : route.params.audience === 'engineer' ? 'engineer' : undefined
const heading = loginType === 'recruiter' ? 'Employer sign-in' : loginType === 'engineer' ? 'Engineer sign-in' : 'Sign in'
const showChooser = enabled && !loginType
const deletionNotice = useState('account-deleted', () => false)
const showDeleted = deletionNotice.value
onMounted(() => { deletionNotice.value = false })
usePageSeo({ title: heading + ' | Hypnoshroom', description: 'Sign in to Hypnoshroom or create an account.', path: route.path, robots: 'noindex, follow' })
</script>

<template>
  <div class="page-shell py-12 sm:py-20">
    <section class="employer-workspace mx-auto"
      :class="[showChooser ? 'max-w-5xl' : 'max-w-md rounded-2xl border border-line bg-white/50 p-6 sm:p-8',
        { 'employer-signin': loginType === 'recruiter' }]"
      aria-label="Hypnoshroom account">
      <p v-if="showDeleted" role="status" class="mb-4">Your account has been deleted.</p>
      <ClientOnly v-if="enabled">
        <AccountAccess :login-type="loginType" :choose-login="!loginType" @authenticated="kind => navigateTo(signInDestination(kind, route.query), { replace: true })" />
        <template #fallback><p>Loading sign-in…</p></template>
      </ClientOnly>
      <template v-else>
        <h1 class="font-display text-3xl">{{ heading }}</h1>
        <p class="mt-4">Account sign-in is unavailable in this environment.</p>
      </template>
    </section>
  </div>
</template>
