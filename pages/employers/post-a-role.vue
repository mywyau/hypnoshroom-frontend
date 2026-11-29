<script setup lang="ts">
definePageMeta({
  middleware: to => {
    if (to.query.view === 'listings' && to.query.preview !== '1') {
      const query = { ...to.query }
      delete query.view
      return navigateTo({ path: '/employers/listings', query, hash: to.hash }, { replace: true })
    }
  },
})
const route = useRoute()
const editId = computed(() => typeof route.query.edit === 'string' ? route.query.edit : undefined)
const preview = computed(() => route.query.preview === '1')
usePageSeo({ title: 'Post a role | Hypnoshroom', description: 'Publish and manage your contract briefs.', path: '/employers/post-a-role', robots: 'noindex, follow' })
</script>

<template>
  <div>
    <section class="page-shell py-10">
      <h1 class="sr-only">Post a role</h1>
      <div class="employer-workspace mx-auto max-w-3xl [&_form]:mx-auto">
        <EmployerPostingPreview v-if="preview" />
        <EmployerAccountGate v-else v-slot="{ user }" posting :edit-id="editId">
          <EmployerWorkspace :key="user.id + (editId ?? '')" view="post" :edit-id="editId" />
        </EmployerAccountGate>
      </div>
    </section>
  </div>
</template>
