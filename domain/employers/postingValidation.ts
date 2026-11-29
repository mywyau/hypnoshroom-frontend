import { advertisedIr35Options, disciplines, employmentLabels, languages, londonDate } from './contract.ts'
import type { EmployerContract } from './contract.ts'

export const postingLimits = {
  company_name: 140, title: 160, location: 160, duration: 100, other_language: 60,
  description: 5000, apply_url: 2048, apply_email: 254, day_rate_gbp: 99999, salary: 9999999,
} as const

export function cleanPostingText(value: string | null, multiline = false) {
  const text = (value ?? '').normalize('NFC').replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, character => character === '\n' ? '\n' : character === '\t' ? ' ' : '')
  return (multiline ? text : text.replace(/\s+/gu, ' ')).trim()
}

export function postingUrl(value: string | null) {
  const text = value?.trim() || ''
  if (!text) return null
  // Keep invalid input for the field error. Store a valid URL in the format accepted by the database.
  try {
    if (!/^https:\/\//i.test(text) || /[\s\p{Cc}\\]/u.test(text)) return text
    return new URL(text).href
  } catch { return text }
}

export interface PostingIssue { step: number; field: string; message: string }

export function checkPostingStep(role: EmployerContract, step: number, draft: boolean, otherSelected: boolean): PostingIssue | undefined {
  const issue = (field: string, message: string) => ({ step, field, message })
  const validText = (value: string | null, maximum: number) => !!value && value.length <= maximum
  const validMoney = (value: number | null, maximum: number) =>
    value !== null && Number.isInteger(value) && value >= 1 && value <= maximum
  if (step === 1) {
    if (!validText(role.company_name, postingLimits.company_name)) return issue('company_name', 'Enter a company name of 1–140 characters.')
    if (!Object.hasOwn(employmentLabels, role.employment_type)) return issue('employment_type', 'Choose an employment type.')
    if (!validText(role.title, postingLimits.title)) return issue('title', 'Enter a role title of 1–160 characters.')
    if (!validText(role.location, postingLimits.location)) return issue('location', 'Enter a location or eligible region of 1–160 characters.')
  }
  if (step === 2) {
    if (role.employment_type !== 'permanent' && !validText(role.duration, postingLimits.duration)) return issue('duration', 'Enter a duration of 1–100 characters.')
    if (role.employment_type === 'contract') {
      if (!(draft && role.day_rate_gbp === null) && !validMoney(role.day_rate_gbp, postingLimits.day_rate_gbp)) {
        return issue('day_rate_gbp', 'Enter a whole-pound day rate between £1 and £99,999.')
      }
      if (!advertisedIr35Options.some(option => option === role.ir35)) return issue('ir35', 'Choose the advertised IR35 status or engagement basis.')
    } else {
      if (!validMoney(role.salary_gbp, postingLimits.salary)) return issue('salary_gbp', 'Enter a minimum annual salary between £1 and £9,999,999 in whole pounds.')
      if (!validMoney(role.salary_max_gbp, postingLimits.salary) || (role.salary_max_gbp ?? 0) < (role.salary_gbp ?? 0)) {
        return issue('salary_max_gbp', 'Enter a whole-pound maximum salary at least equal to the minimum and no more than £9,999,999.')
      }
    }
  }
  if (step === 3) {
    if (!role.discipline || !disciplines.includes(role.discipline)) return issue('discipline', 'Choose an engineering discipline.')
    if (role.languages.some(language => !languages.includes(language)) || role.languages.length > languages.length) return issue('languages', 'Choose languages from the list or select Other.')
    if (otherSelected && !validText(role.other_language, postingLimits.other_language)) return issue('other_language', 'Enter the other language name using 1–60 characters.')
    if (!validText(role.description, postingLimits.description)) return issue('description', 'Enter a role brief of 1–5,000 characters.')
    if (role.apply_url && (role.apply_url.length > postingLimits.apply_url || !URL.canParse(role.apply_url) || /[\p{Cc}\s\\]/u.test(role.apply_url) || !/^https:\/\/[a-z0-9.-]+(:[0-9]+)?(\/[^\s\\]*)?$/i.test(role.apply_url))) {
      return issue('apply_url', 'Enter an HTTPS application URL of up to 2,048 characters, without spaces or embedded sign-in details.')
    }
    if (role.apply_email && (role.apply_email.length > postingLimits.apply_email || !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(role.apply_email))) {
      return issue('apply_email', 'Enter one recruitment email address of up to 254 characters.')
    }
    if (!draft && !role.apply_onsite && !role.apply_email && !role.apply_url) return issue('apply_onsite', 'Choose on-site applications or add an application URL or recruitment email.')
    const closingDate = new Date(role.closes_on + 'T00:00:00Z')
    if (!/^\d{4}-\d{2}-\d{2}$/.test(role.closes_on) || !Number.isFinite(closingDate.getTime()) || closingDate.toISOString().slice(0, 10) !== role.closes_on) {
      return issue('closes_on', 'Choose a valid UK closing date.')
    }
    if (!draft && role.closes_on < londonDate()) return issue('closes_on', 'Choose today or a later closing date.')
  }
}

export function postingSaveMessage(error: unknown): string {
  const failure = error as { code?: string; message?: string } | null
  const code = failure?.code
  if (['PGRST204', 'PGRST205', '42703', '42P01'].includes(code ?? '')) {
    return 'The connected database is missing a listing field or table. Apply the pending employer migrations and refresh the database schema cache before retrying.'
  }
  if (code === 'PGRST116') return 'This listing changed or was removed. Reopen it from Your listings to edit the latest version.'
  if (code === '23505') return 'A listing with this ID already exists. Open Your listings to check whether the previous save succeeded.'
  if (code === '42501' || code === 'PGRST301' || code === 'PGRST303') return 'Your session does not have permission to save this listing. Check that you are signed in with the posting account.'
  if (code === '23514' || code === '23502') {
    const detail = failure?.message ?? ''
    if (/day_rate|contract_rate/.test(detail)) return 'The database rejected the contract rate. Check the whole-pound day rate in Pay and terms.'
    if (/salary|terms_match_type|ir35|duration/.test(detail)) return 'The database rejected the advertised terms. Check the salary range, duration and engagement basis in Pay and terms.'
    if (/apply_|application_route/.test(detail)) return 'The database rejected the application details. Check the application method and contact details in Skills and applications.'
    if (/company_name|title|location|work_arrangement/.test(detail)) return 'The database rejected the role details. Check the company, title, location and work arrangement in step one.'
    return 'The database rejected a listing field. Check the brief, discipline and languages against the posting requirements.'
  }
  if (error instanceof TypeError || /fetch|network/i.test(failure?.message ?? '')) {
    return 'Could not reach the listing service. Check your connection and Your listings before retrying.'
  }
  return 'Could not confirm the save. Check Your listings before retrying. Your entries are still in this form.'
}
