<script setup lang="ts">
const props = defineProps<{ posting?: boolean; editId?: string }>()
const user = useAccountUser()
const { kind } = useAccountType()
const config = useRuntimeConfig().public
const enabled = Boolean(config.employerSupabaseUrl && config.employerSupabaseKey)
if (import.meta.client) {
  watch(user, current => {
    if (!enabled || current === null) {
      const query = props.posting ? { intent: 'post-role', edit: props.editId } : {}
      return navigateTo({ path: '/login/employer', query }, { replace: true })
    }
  }, { immediate: true })
}
</script>

<template>
  <slot v-if="kind === 'recruiter' && user" :user="user" />
  <p v-else-if="user && kind">This workspace is for recruiter accounts. <NuxtLink to="/account" class="link">Go to your account</NuxtLink></p>
  <p v-else role="status">Loading your workspace…</p>
</template>
