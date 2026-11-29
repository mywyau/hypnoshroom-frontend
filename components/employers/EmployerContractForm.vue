<script setup lang="ts">
import { checkPostingStep, cleanPostingText, postingLimits, postingSaveMessage, postingUrl, type PostingIssue } from '~/domain/employers/postingValidation'
import { disciplines, employmentLabels, languageChoices, advertisedIr35Options, type ContractBrief, type EmployerContract, type ListingStatus } from '~/domain/employers/contract'

const props = defineProps<{
  listing: EmployerContract | null
  defaultCompany: string
  preview?: boolean
  submitListing: (listing: EmployerContract) => void | Promise<void>
}>()
const emit = defineEmits<{ cancel: [] }>()
const initial = props.listing
const id = initial?.id ?? crypto.randomUUID()
const otherSelected = ref(Boolean(initial?.other_language))
const arrangement = ref(initial?.fully_remote ? 'remote' : initial?.hybrid ? 'hybrid' : initial?.fully_onsite ? 'onsite' : '')
type PostingForm = Omit<ContractBrief, 'ir35' | 'fully_remote' | 'hybrid' | 'fully_onsite'> & { ir35: ContractBrief['ir35'] | '' }
const form = reactive<PostingForm>({
  employment_type: initial?.employment_type ?? 'contract',
  discipline: initial?.discipline ?? '',
  other_language: initial?.other_language ?? null, languages: [...(initial?.languages ?? [])], salary_gbp: initial?.salary_gbp ?? null, salary_max_gbp: initial?.salary_max_gbp ?? null,
  title: initial?.title ?? '', location: initial?.fully_remote && initial.location === 'Remote' ? '' : initial?.location ?? '', duration: initial?.duration ?? '',
  day_rate_gbp: initial?.day_rate_gbp ?? null, ir35: initial?.ir35 === 'Unspecified' ? '' : initial?.ir35 ?? '',
  apply_onsite: initial?.apply_onsite ?? false,
  description: initial?.description ?? '', apply_url: initial?.apply_url ?? '', apply_email: initial?.apply_email ?? '', closes_on: initial?.closes_on ?? '',
})
const companyOverride = ref(initial?.company_name ?? null)
const listingCompany = computed({
  get: () => companyOverride.value ?? props.defaultCompany,
  set: (value: string) => { companyOverride.value = value },
})
const isContract = computed(() => form.employment_type === 'contract')
const busy = ref(false)
const message = ref('')
const issue = ref<PostingIssue>()
const formElement = ref<HTMLFormElement>()
const issueId = useId()
const canSaveDraft = !props.preview && initial?.status !== 'published'

function fieldAttrs(name: string) {
  return { name, 'aria-invalid': issue.value?.field === name || undefined,
    'aria-describedby': issue.value?.field === name ? issueId : undefined }
}

const steps = ['Role details', 'Pay and terms', 'Skills and applications', 'Review your listing']
const step = ref(1)
const stepHeading = ref<HTMLElement | null>(null)

async function goToStep(next: number) {
  issue.value = undefined
  step.value = next
  message.value = ''
  await nextTick()
  stepHeading.value?.focus()
}

const brief = computed(() => ({
  ...form, id, company_name: cleanPostingText(listingCompany.value), title: cleanPostingText(form.title),
  location: cleanPostingText(form.location) || (arrangement.value === 'remote' ? 'Remote' : ''),
  description: cleanPostingText(form.description, true),
  fully_remote: arrangement.value === 'remote', hybrid: arrangement.value === 'hybrid', fully_onsite: arrangement.value === 'onsite',
  apply_url: postingUrl(form.apply_url), apply_email: form.apply_email?.trim() || null,
  duration: form.employment_type !== 'permanent' ? cleanPostingText(form.duration) : null, ir35: isContract.value ? form.ir35 || null : null,
  other_language: otherSelected.value ? cleanPostingText(form.other_language) : null,
  day_rate_gbp: isContract.value && String(form.day_rate_gbp ?? '') !== '' ? Number(form.day_rate_gbp) : null,
  salary_gbp: isContract.value ? null : Number(form.salary_gbp) || null,
  salary_max_gbp: isContract.value ? null : Number(form.salary_max_gbp) || null,
}))

async function advance(event: SubmitEvent) {
  if (busy.value) return
  const draft = canSaveDraft && (event.submitter as HTMLButtonElement | null)?.value === 'draft'
  const status: ListingStatus = draft ? 'draft' : 'pending'
  const listing = { ...brief.value, status }
  const numbers = formElement.value?.querySelectorAll<HTMLInputElement>('input[type="number"]') ?? []
  for (const input of numbers) {
    if (input.validity.badInput) {
      issue.value = { step: step.value, field: input.name, message: 'Enter a valid whole-pound amount.' }
      input.focus()
      return
    }
  }
  for (let page = 1; page <= Math.min(step.value, 3); page++) {
    const problem = checkPostingStep(listing, page, draft, otherSelected.value)
    if (problem) {
      await goToStep(page)
      issue.value = problem
      await nextTick()
      formElement.value?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
  }
  if (step.value < steps.length && !(draft && step.value === 3)) {
    await goToStep(step.value + 1)
    return
  }
  busy.value = true
  message.value = ''
  try {
    await props.submitListing(listing)
  } catch (error) {
    message.value = postingSaveMessage(error)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <form ref="formElement" class="employer-workspace [&_[aria-invalid=true]]:border-red-700" novalidate @submit.prevent="advance" @input="issue = undefined; message = ''">
    <div>
      <p class="text-sm font-semibold text-moss">{{ listing ? 'Edit listing' : 'New listing' }} · Step {{ step }} of {{ steps.length }}</p>
      <div role="progressbar" aria-label="Listing progress" :aria-valuenow="step" :aria-valuemax="steps.length"
        :aria-valuetext="`Step ${step} of ${steps.length}`" class="mt-2 h-2 overflow-hidden rounded-full bg-moss/15">
        <div class="h-full rounded-full bg-moss" :style="{ width: (step / steps.length) * 100 + '%' }" />
      </div>
      <h2 ref="stepHeading" tabindex="-1" class="mt-4 scroll-mt-40">{{ steps[step - 1] }}</h2>
    </div>
    <fieldset :disabled="busy" class="grid gap-4">
      <template v-if="step === 1">
        <label>Company shown on this listing<input v-model.trim="listingCompany" v-bind="fieldAttrs('company_name')" required pattern=".*\S.*" :maxlength="postingLimits.company_name" autocomplete="organization"></label>
        <label>Employment type<select class="inset-select" v-model="form.employment_type" v-bind="fieldAttrs('employment_type')"><option v-for="(label, value) in employmentLabels" :key="value" :value="value">{{ label }}</option></select></label>
        <label>Role title<input v-model.trim="form.title" v-bind="fieldAttrs('title')" required :maxlength="postingLimits.title"></label>
        <div class="grid gap-4 sm:grid-cols-2">
          <label>Location or eligible region<input v-model.trim="form.location" v-bind="fieldAttrs('location')" :required="arrangement !== 'remote'" :maxlength="postingLimits.location" placeholder="e.g. Bristol or UK-wide"></label>
          <label>Work arrangement<select v-model="arrangement" class="inset-select">
            <option value="">Use location only</option>
            <option value="remote">Fully remote</option>
            <option value="hybrid">Hybrid</option>
            <option value="onsite">Fully on-site</option>
          </select></label>
        </div>
      </template>
      <div v-else-if="step === 2" class="grid gap-4 sm:grid-cols-2">
        <label v-if="form.employment_type !== 'permanent'">{{ isContract ? 'Contract duration' : 'Fixed-term duration' }}<input v-model.trim="form.duration" v-bind="fieldAttrs('duration')" required :maxlength="postingLimits.duration" placeholder="e.g. 6 months"></label>
        <label v-if="isContract">Day rate in GBP
          <input v-model.number="form.day_rate_gbp" v-bind="fieldAttrs('day_rate_gbp')" type="number" min="1" :max="postingLimits.day_rate_gbp" step="1" required>
          <span class="text-sm font-normal text-ink/70">Required to submit for review.</span>
        </label>
        <label v-if="isContract">Advertised IR35 status or engagement basis
          <select v-model="form.ir35" v-bind="fieldAttrs('ir35')" required class="inset-select">
            <option disabled value="">Select an option</option>
            <option v-for="value in advertisedIr35Options" :key="value">{{ value }}</option>
          </select>
        </label>
        <template v-if="!isContract">
          <label>Minimum annual salary in GBP<input v-model.number="form.salary_gbp" v-bind="fieldAttrs('salary_gbp')" type="number" min="1" :max="postingLimits.salary" step="1" required></label>
          <label>Maximum annual salary in GBP<input v-model.number="form.salary_max_gbp" v-bind="fieldAttrs('salary_max_gbp')" type="number" required :min="form.salary_gbp || 1" :max="postingLimits.salary" step="1"></label>
        </template>
      </div>
      <template v-else-if="step === 3">
        <label>Engineering discipline<select class="inset-select" v-model="form.discipline" v-bind="fieldAttrs('discipline')" required><option disabled value="">Select a discipline</option><option v-for="item in disciplines" :key="item">{{ item }}</option></select></label>
        <fieldset>
          <legend class="mb-2 text-sm font-semibold">Languages used in the role</legend>
          <div class="flex flex-wrap gap-2">
            <label v-for="item in languageChoices" :key="item" class="relative cursor-pointer">
              <input v-if="item === 'Other'" v-model="otherSelected" type="checkbox" class="peer sr-only">
              <input v-else v-model="form.languages" v-bind="fieldAttrs('languages')" type="checkbox" :value="item" class="peer sr-only">
              <span class="flex items-center gap-2 rounded-lg border border-line bg-white/60 px-3 py-2 peer-checked:border-moss peer-checked:bg-moss/25 peer-checked:font-bold peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-moss">
                <LanguageIcon :language="item" />
                {{ item }}
              </span>
            </label>
          </div>
          <label v-if="otherSelected" class="mt-3">Other language name<input v-model.trim="form.other_language" v-bind="fieldAttrs('other_language')" required :maxlength="postingLimits.other_language" pattern=".*\S.*"></label>
        </fieldset>
        <label>Role brief<textarea v-model.trim="form.description" v-bind="fieldAttrs('description')" rows="6" required :maxlength="postingLimits.description" />
          <span class="text-sm font-normal text-ink/70">{{ form.description.length.toLocaleString('en-GB') }} / 5,000 characters</span>
        </label>
        <fieldset class="grid gap-3">
          <legend class="mb-2 text-sm font-semibold">How candidates apply</legend>
          <p class="text-sm">Choose at least one application method.</p>
          <label><input v-model="form.apply_onsite" v-bind="fieldAttrs('apply_onsite')" type="checkbox"> Accept CVs on Hypnoshroom</label>
          <label>Application URL (optional)<input v-model.trim="form.apply_url" v-bind="fieldAttrs('apply_url')" type="url" :maxlength="postingLimits.apply_url" pattern="https://.+" placeholder="https://"></label>
          <label>Recruitment email (optional)<input v-model.trim="form.apply_email" v-bind="fieldAttrs('apply_email')" type="email" :maxlength="postingLimits.apply_email" placeholder="jobs@example.com"></label>
        </fieldset>
        <label>Applications close (UK date)<input v-model="form.closes_on" v-bind="fieldAttrs('closes_on')" type="date" required></label>
      </template>
      <article v-else class="min-w-0 rounded-2xl border border-line bg-white/40 p-5 sm:p-8">
        <p class="break-words text-sm text-moss">{{ brief.company_name }}</p>
        <h3 class="mt-2 break-words font-display text-3xl">{{ brief.title }}</h3>
        <RoleBriefDetails :listing="brief" />
        <p v-if="brief.apply_onsite">Candidates can submit their CV on Hypnoshroom.</p>
        <p v-if="brief.apply_url" class="break-all text-sm">Application URL · {{ brief.apply_url }}</p>
        <p v-if="brief.apply_email" class="break-all text-sm">Recruitment email · {{ brief.apply_email }}</p>
      </article>
      <p v-if="step === steps.length && !preview" class="text-sm">{{ listing?.status === 'published' ? 'Submitting changes takes this listing off the board until an administrator approves it again.' : 'An administrator reviews the brief and company name before the listing goes live.' }}</p>
      <p v-if="issue" :id="issueId" role="alert" class="text-sm font-semibold text-red-800">{{ issue.message }}</p>
      <div class="flex flex-wrap gap-4">
        <button v-if="step > 1" type="button" class="link" @click="goToStep(step - 1)">Back</button>
        <button v-if="!preview" type="button" class="link" @click="emit('cancel')">Cancel</button>
        <button v-if="step < steps.length" type="submit" class="action">{{ step === steps.length - 1 ? 'Review listing' : 'Continue' }}</button>
        <template v-else>
          <button v-if="canSaveDraft" type="submit" value="draft" class="link">Save draft</button>
          <button type="submit" value="pending" class="action">{{ preview ? 'Submit for mock review' : 'Submit for review' }}</button>
        </template>
        <button v-if="canSaveDraft && step === 2 && isContract && brief.day_rate_gbp === null" type="submit" value="draft" class="link">Continue as draft</button>
        <button v-if="canSaveDraft && step === 3" type="submit" value="draft" class="link">Save draft</button>
      </div>
    </fieldset>
    <p role="status">{{ message }}</p>
  </form>
</template>
