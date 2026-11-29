<script setup lang="ts">
import type { SavedCv } from '~/domain/applications/cv'
import type { PublicContract } from '~/domain/employers/contract'
const props = defineProps<{ listing: PublicContract }>()
const { user, headers, failure } = useApplicationIdentity()
const name = ref(preferredName(user.value ?? null))
const note = ref('')
const cv = shallowRef<File | null>(null)
const busy = ref(false)
const message = ref('')
const receipt = ref<ApplicationReceipt>()
const saved = ref<SavedCv | null>(null)
const choice = ref<'saved' | 'upload'>('upload')
const checking = ref(Boolean(user.value?.email_confirmed_at))
const lookupError = ref(false)
onMounted(async () => {
  if (!checking.value) return
  try {
    const data = await $fetch<{ cv: SavedCv | null }>('/api/account/cv', { headers: await headers() })
    saved.value = data.cv
    if (saved.value) choice.value = 'saved'
  } catch { lookupError.value = true }
  finally { checking.value = false }
})
async function submit() {
  if (busy.value || checking.value || (choice.value === 'saved' ? !saved.value : !cv.value)) return
  busy.value = true
  message.value = ''
  try {
    const data = new FormData()
    data.set('listing', props.listing.id)
    data.set('recipient', props.listing.company_name)
    data.set('role', props.listing.title)
    data.set('name', name.value.trim())
    data.set('message', note.value.trim())
    if (choice.value === 'saved' && saved.value) data.set('saved_cv_id', saved.value.id)
    else if (cv.value) data.set('cv', cv.value)
    receipt.value = await $fetch<ApplicationReceipt>('/api/applications', { method: 'POST', headers: await headers(), body: data })
    cv.value = null
    note.value = ''
  } catch (error) { message.value = failure(error, 'Could not submit your application. Please try again.') }
  finally { busy.value = false }
}
</script>

<template>
  <p v-if="receipt" role="status">Application submitted for <strong>{{ receipt.role_title }}</strong> to {{ receipt.recipient }} on {{ formatArticleDate(receipt.submitted_at.slice(0,10)) }}.</p>
  <form v-else @submit.prevent="submit">
    <label>Your name<input v-model.trim="name" autocomplete="name" maxlength="140" required pattern=".*\S.*"></label>
    <p v-if="checking" role="status">Checking for a saved CV…</p>
    <template v-else>
      <p v-if="lookupError" role="status">Your saved CV could not be loaded. You can upload a file for this role.</p>
      <fieldset v-if="saved" class="grid gap-2">
        <legend class="mb-2 font-semibold">CV for this application</legend>
        <label class="flex items-center gap-2"><input v-model="choice" name="application-cv-choice" type="radio" class="!m-0 !inline !w-auto" value="saved"> Use saved CV · {{ saved.filename }}</label>
        <label class="flex items-center gap-2"><input v-model="choice" name="application-cv-choice" type="radio" class="!m-0 !inline !w-auto" value="upload" @change="cv = null"> Upload a different CV</label>
      </fieldset>
      <CvFileInput v-if="choice === 'upload'" v-model="cv" label="CV" />
    </template>
    <label>Message (optional)<textarea v-model="note" maxlength="3000" rows="4" /></label>
    <p class="text-sm">The poster for {{ listing.company_name }} will receive your details and CV. You can withdraw from Your applications. <NuxtLink to="/privacy" class="link">Privacy notice</NuxtLink></p>
    <button class="action justify-self-start" :disabled="busy || checking">{{ busy ? 'Submitting…' : 'Submit application' }}</button>
    <p v-if="message" role="alert">{{ message }}</p>
  </form>
</template>
