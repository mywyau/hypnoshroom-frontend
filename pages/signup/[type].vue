<script setup lang="ts">
import { signInDestination, isAccountType } from '~/domain/accounts/type'

definePageMeta({ key: route => route.path })
const route = useRoute()
const type = route.params.type
if (!isAccountType(type)) throw createError({ statusCode: 404 })
const config = useRuntimeConfig().public
usePageSeo({ title: (type === 'engineer' ? 'Engineer' : 'Recruiter') + ' sign-up | Hypnoshroom', description: 'Create your account.', path: route.path, robots: 'noindex, nofollow' })
</script>
<template>
  <div class="page-shell py-12 sm:py-20">
    <section class="employer-workspace mx-auto max-w-md rounded-2xl border border-line bg-white/50 p-6 sm:p-8">
      <AccountAccess v-if="config.employerSupabaseUrl && config.employerSupabaseKey" :signup-type="type" @authenticated="kind => navigateTo(signInDestination(kind, route.query), { replace: true })" />
      <p v-else>Account creation is unavailable in this environment.</p>
    </section>
  </div>
</template>
