<script setup lang="ts">
import { cvAccept, cvFileError } from '~/domain/applications/cv'

defineProps<{ label: string }>()
const model = defineModel<File | null>({ required: true })
function choose(event: Event) {
  const input = event.target as HTMLInputElement
  model.value = input.files?.[0] ?? null
  input.setCustomValidity(model.value ? cvFileError(model.value) : '')
  input.reportValidity()
}
</script>
<template>
  <label>{{ label }} (PDF or Word, up to 3 MB)
    <input type="file" :accept="cvAccept" required @change="choose">
  </label>
</template>
