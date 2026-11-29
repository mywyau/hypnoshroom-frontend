<script setup lang="ts">
import type { SavedCv } from '~/domain/applications/cv'

const { headers, failure } = useApplicationIdentity()
const saved = ref<SavedCv | null>(null)
const file = shallowRef<File | null>(null)
const busy = ref(false)
const loaded = ref(false)
const message = ref('')
async function load() {
  busy.value = true
  message.value = ''
  try {
    const data = await $fetch<{ cv: SavedCv | null }>('/api/account/cv', { headers: await headers() })
    saved.value = data.cv
    loaded.value = true
  } catch (error) { message.value = failure(error, 'Could not load your saved CV.') }
  finally { busy.value = false }
}
async function save(event: SubmitEvent) {
  if (busy.value || !file.value) return
  const form = event.currentTarget as HTMLFormElement
  const body = new FormData()
  body.set('cv', file.value)
  busy.value = true
  try {
    const data = await $fetch<{ cv: SavedCv }>('/api/account/cv', { method: 'PUT', headers: await headers(), body })
    saved.value = data.cv
    form.reset()
    file.value = null
    message.value = 'CV saved.'
  } catch (error) { message.value = failure(error, 'Could not save your CV.') }
  finally { busy.value = false }
}
async function remove() {
  if (!saved.value || busy.value || !window.confirm('Remove the saved CV from your account?')) return
  busy.value = true
  try {
    await $fetch('/api/account/cv/' + saved.value.id, { method: 'DELETE', headers: await headers() })
    saved.value = null
    message.value = 'Saved CV removed.'
  } catch (error) { message.value = failure(error, 'Could not confirm removal. Refresh your saved CV.') }
  finally { busy.value = false }
}
onMounted(load)
</script>
<template>
  <div>
    <p class="mb-4 text-sm">Keep a private CV here to use when applying on Hypnoshroom. Each application gets its own copy.</p>
    <p v-if="!loaded && busy" role="status">Loading your saved CV…</p>
    <template v-if="loaded">
      <p v-if="saved" class="mb-3 break-words font-semibold">{{ saved.filename }}</p>
      <form @submit.prevent="save">
        <fieldset :disabled="busy" class="grid gap-3">
          <CvFileInput v-model="file" :label="saved ? 'Replacement CV' : 'Your CV'" />
          <div class="flex flex-wrap gap-4">
            <button class="action" :disabled="!file">{{ saved ? 'Replace CV' : 'Save CV' }}</button>
            <button v-if="saved" type="button" class="link" @click="remove">Remove saved CV</button>
          </div>
        </fieldset>
      </form>
    </template>
    <p v-if="message" class="mt-3 text-sm" role="status">{{ message }}
      <button type="button" class="link" :disabled="busy" @click="load">Refresh</button>
    </p>
  </div>
</template>
