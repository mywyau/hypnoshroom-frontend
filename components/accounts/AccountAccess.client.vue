<script setup lang="ts">
import { isAuthError, type User } from '@supabase/supabase-js'
import { ArrowRight, Eye, EyeClosed } from '@lucide/vue'
import { rememberEmailLogin } from '~/domain/accounts/emailLogin'
import { accountHome, isAccountType, type AccountType } from '~/domain/accounts/type'

const props = defineProps<{ signupType?: AccountType; loginType?: AccountType; chooseLogin?: boolean }>()
const emit = defineEmits<{ authenticated: [kind: string] }>()
type Mode = 'signin' | 'signup' | 'magic' | 'forgot'
const heading = computed(() => {
  if (mode.value === 'signup') return type.value === 'engineer' ? 'Create an engineer account' : 'Create a recruiter account'
  if (mode.value === 'forgot') return 'Reset your password'
  if (mode.value === 'magic') return 'Sign in by email'
  if (type.value === 'engineer') return 'Engineer sign-in'
  if (type.value === 'recruiter') return 'Employer sign-in'
  return 'Sign in'
})
const actions = { signin: 'Sign in', signup: 'Create account', magic: 'Email me a sign-in link', forgot: 'Send password reset link' }
const client = useAccountClient()
const route = useRoute()
const type = computed(() => props.signupType ?? props.loginType)
const mismatched = computed(() => type.value && isAccountType(kind.value) && type.value !== kind.value)
const user = shallowRef<User | null>(null)
const mode = ref<Mode>(props.signupType ? 'signup' : 'signin')
const { kind } = useAccountType()
const sessionUser = useAccountUser()
const email = ref('')
const password = ref('')
const passwordId = useId()
const passwordVisible = ref(false)
const message = ref('')
const loading = ref(true)
const busy = ref(false)
const { data: { subscription } } = client.auth.onAuthStateChange((event, session) => {
  user.value = session?.user ?? null
  if (event === 'SIGNED_OUT') {
    email.value = ''
    selectMode('signin')
  }
})
onBeforeUnmount(() => subscription.unsubscribe())

// Wait for any email callback to finish before leaving the sign-in page.
watchEffect(() => {
  if (!loading.value && user.value && user.value.id === sessionUser.value?.id && kind.value && !mismatched.value) {
    emit('authenticated', kind.value)
  }
})

function emailLinkError(code?: string | null) {
  if (code === 'otp_expired' || code === 'flow_state_expired' || code === 'flow_state_not_found') {
    return 'This email link has expired or has already been used. If you created an account, try signing in with your email and password. For email sign-in, request a new link.'
  }
  if (code === 'pkce_code_verifier_not_found' || code === 'bad_code_verifier') {
    return 'This browser could not finish signing you in. If you created an account, try your email and password. For email sign-in, request one new link and open it in the same browser profile at the same site address.'
  }
  return 'Email sign-in could not be completed. Try signing in with your email and password, or request a new email link.'
}

onMounted(async () => {
  try {
    const url = new URL(window.location.href)
    const code = url.searchParams.get('code')
    const fragment = new URLSearchParams(url.hash.slice(1))
    const errorCode = url.searchParams.get('error_code') || fragment.get('error_code')
    const failed = errorCode || url.searchParams.has('error') || fragment.has('error')
    if (code || failed) {
      window.history.replaceState(window.history.state, '', url.pathname)
      if (failed) {
        message.value = emailLinkError(errorCode)
      } else if (code) {
        const { error } = await client.auth.exchangeCodeForSession(code)
        if (error) message.value = emailLinkError(error.code)
      }
    }
    const { data, error } = await client.auth.getSession()
    if (error) throw error
    user.value = data.session?.user ?? null
  } catch {
    message.value = 'Sign-in is temporarily unavailable. Please try again.'
  } finally {
    loading.value = false
  }
})

function selectMode(next: Mode) {
  mode.value = next
  password.value = ''
  passwordVisible.value = false
  message.value = ''
}

async function submit() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  const emailRedirectTo = window.location.origin + '/login'
  // The email callback uses the allowlisted /login URL and shares Supabase's browser-local PKCE flow.
  if (mode.value === 'magic' || mode.value === 'signup') {
    rememberEmailLogin(type.value, route.query)
  }
  const address = email.value.trim()
  try {
    switch (mode.value) {
      case 'signin': {
        const { error } = await client.auth.signInWithPassword({ email: address, password: password.value })
        if (error) throw error
        break
      }
      case 'signup': {
        if (!props.signupType) return
        const { data, error } = await client.auth.signUp({
          email: address, password: password.value, options: { emailRedirectTo, data: { signup_type: props.signupType } },
        })
        if (error) throw error
        if (!data.session) {
          selectMode('signin')
          message.value = 'Check your inbox for a confirmation link and open it in this browser. If you already have an account, sign in.'
        }
        break
      }
      case 'forgot': {
        const { error } = await client.auth.resetPasswordForEmail(address, { redirectTo: window.location.origin + '/jobs/reset-password' })
        if (error) throw error
        message.value = 'If this email has an account, a reset link will arrive. Open it in this browser.'
        break
      }
      case 'magic': {
        const { error } = await client.auth.signInWithOtp({ email: address, options: { emailRedirectTo, shouldCreateUser: false } })
        if (error) throw error
        message.value = 'Check your inbox. Open the sign-in link in this browser to continue.'
        break
      }
    }
    password.value = ''
  } catch (error) {
    if (isAuthError(error) && error.code === 'weak_password') message.value = error.message
    else if (isAuthError(error) && error.code === 'email_not_confirmed') message.value = 'Confirm your email address before signing in.'
    else if (isAuthError(error) && error.code === 'email_address_not_authorized') message.value = 'This project can only send account emails to Supabase team members. Use a team email address or configure a custom SMTP sender.'
    else if (isAuthError(error) && error.code === 'over_email_send_rate_limit') {
      message.value = mode.value === 'signup' ? 'Check your inbox and spam folder for a confirmation email. ' : 'Check your inbox for the previous email. '
      message.value += error.message || 'The email sending limit has been reached. Try again later.'
    }
    else if (isAuthError(error) && error.status === 429) message.value = 'Too many authentication requests. Wait before trying again.'
    else if (import.meta.dev && isAuthError(error) && error.code !== 'invalid_credentials') message.value = error.message
    else if (mode.value === 'signin') message.value = 'Unable to sign in. Check your email and password or request a password reset.'
    else message.value = 'Unable to complete this request. Please try again shortly.'
  } finally {
    busy.value = false
  }
}

</script>

<template>
  <div>
    <p v-if="loading" role="status">Loading your account…</p>
    <template v-else-if="user">
      <p v-if="mismatched">You’re signed in with {{ kind === 'engineer' ? 'an engineer' : 'a recruiter' }} account. <NuxtLink :to="accountHome(kind)" class="link">Open your workspace</NuxtLink> or sign out to use another account.</p>
      <slot v-else :user="user" />
    </template>
    <template v-else-if="chooseLogin">
      <h1 class="mb-6 font-display text-3xl">Sign in</h1>
      <nav aria-label="Sign-in options" class="grid gap-4 sm:grid-cols-2">
        <NuxtLink to="/login/engineer" class="sign-in-card group">
          <span class="font-display text-3xl">Engineers</span>
          <span class="mb-8 mt-2">Apply for jobs and track your applications.</span>
          <span class="mt-auto inline-flex items-center gap-2 rounded-full bg-paper px-4 py-2 font-semibold text-moss group-hover:bg-moss group-hover:text-white group-hover:underline group-focus-visible:bg-moss group-focus-visible:text-white">
            Engineer sign-in <ArrowRight class="size-4" aria-hidden="true" />
          </span>
        </NuxtLink>
        <NuxtLink to="/login/employer" class="sign-in-card sign-in-card--employer group">
          <span class="font-display text-3xl">Employers &amp; recruiters</span>
          <span class="mb-8 mt-2">Post roles and manage applicants.</span>
          <span class="mt-auto inline-flex items-center gap-2 rounded-full bg-plum px-4 py-2 font-semibold text-white ring-1 ring-inset ring-paper/75 group-hover:underline">
            Employer sign-in <ArrowRight class="size-4" aria-hidden="true" />
          </span>
        </NuxtLink>
      </nav>
    </template>
    <form v-else class="max-w-md" @submit.prevent="submit">
      <h1 class="font-display text-3xl">{{ heading }}</h1>
      <p v-if="mode === 'signup'" class="text-sm text-ink/75">{{ signupType === 'engineer' ? 'Save a CV, apply for roles and track your applications.' : 'Post roles for your organisation or clients and review the applications you receive.' }}</p>
      <fieldset :disabled="busy" class="grid gap-4">
        <label>Email<input v-model.trim="email" type="email" autocomplete="email" required></label>
        <div v-if="mode === 'signin' || mode === 'signup'">
          <label :for="passwordId">Password</label>
          <div class="relative">
            <input :id="passwordId" v-model="password" :type="passwordVisible ? 'text' : 'password'"
              :autocomplete="mode === 'signin' ? 'current-password' : 'new-password'" autocapitalize="none" :spellcheck="false" class="!pr-12" required>
            <button type="button" :aria-controls="passwordId" :aria-label="passwordVisible ? 'Hide password' : 'Show password'"
              class="password-toggle absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-moss hover:bg-moss/10"
              @click="passwordVisible = !passwordVisible">
              <component :is="passwordVisible ? EyeClosed : Eye" class="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
        <button class="action justify-self-start">{{ actions[mode] }}</button>
        <div class="flex flex-wrap gap-x-4 gap-y-2">
          <button v-if="mode !== 'signin'" type="button" class="link" @click="selectMode('signin')">Back to sign in</button>
          <template v-else>
            <NuxtLink v-if="type !== 'recruiter'" to="/signup/engineer" class="link">Create an engineer account</NuxtLink>
            <NuxtLink v-if="type !== 'engineer'" :to="{ path: '/signup/recruiter', query: route.query.intent === 'post-role' ? { intent: 'post-role', edit: route.query.edit } : {} }" class="link">Create a recruiter account</NuxtLink>
            <button type="button" class="link" @click="selectMode('forgot')">Forgot password?</button>
            <button type="button" class="link" @click="selectMode('magic')">Use an email link</button>
          </template>
        </div>
      </fieldset>
      <NuxtLink v-if="loginType" to="/login" class="link mt-4 inline-block">Back to sign-in options</NuxtLink>
    </form>
    <p role="status" class="mt-4">{{ message }}</p>
  </div>
</template>

<style scoped>
.sign-in-card {
  --accent: theme('colors.moss');
  --active-tint: 32%;
  @apply flex flex-col items-start rounded-2xl border-2 border-transparent bg-moss p-6 text-white sm:p-8;
}
.sign-in-card--employer {
  --accent: theme('colors.plum');
  --active-tint: 10%;
  @apply border-line bg-white/50 text-ink;
}
.sign-in-card:is(:hover, :focus-visible) {
  @apply text-ink;
  background-color: color-mix(in srgb, var(--accent) var(--active-tint), theme('colors.paper'));
  border-color: var(--accent);
  box-shadow: 0 0 24px color-mix(in srgb, var(--accent) 35%, transparent);
}
@media (prefers-reduced-motion: no-preference) {
  .sign-in-card { transition: box-shadow 160ms ease, border-color 160ms ease; }
}
</style>


