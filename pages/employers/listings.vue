<script setup lang="ts">
usePageSeo({ title: 'Your listings | Hypnoshroom', description: 'Manage your engineering job listings.', path: '/employers/listings', robots: 'noindex, nofollow' })
</script>

<template>
  <section class="page-shell py-10">
    <div class="employer-workspace mx-auto max-w-3xl [&_form]:mx-auto">
      <h1 class="mb-6 font-display text-3xl">Your listings</h1>
      <EmployerAccountGate v-slot="{ user }">
        <EmployerWorkspace :key="user.id" view="listings" />
      </EmployerAccountGate>
    </div>
  </section>
</template>
