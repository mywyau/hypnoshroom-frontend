import test from 'node:test'
import assert from 'node:assert/strict'
import { checkPostingStep, cleanPostingText, postingLimits, postingSaveMessage, postingUrl } from '../domain/employers/postingValidation.ts'

const contract = {
  employment_type: 'contract', company_name: 'Engineering Co', title: 'C++ engineer', location: 'Bristol',
  duration: '6 months', day_rate_gbp: 550, ir35: 'Outside IR35', discipline: 'Backend',
  languages: [], description: 'Build C++ tools.', apply_onsite: true, apply_url: null, apply_email: null, closes_on: '2099-01-01',
}
const check = (step, changes = {}, draft = false, other = false) => checkPostingStep({ ...contract, ...changes }, step, draft, other)?.field

test('posting text limits and normalization preserve meaningful technical text and paragraphs', () => {
  assert.equal(cleanPostingText('  C++\t and   C#\u0000 '), 'C++ and C#')
  assert.equal(cleanPostingText('  .NET\r\n\r\nScala & Go  ', true), '.NET\n\nScala & Go')
  assert.equal(check(1, { title: 'x'.repeat(postingLimits.title + 1) }), 'title')
  assert.equal(check(1, { location: '' }), 'location')
  assert.equal(check(3, { description: 'x'.repeat(5001) }), 'description')
  assert.equal(check(3, { other_language: '' }, false, true), 'other_language')
})
test('pay step validates each employment type and the explicit draft exception', () => {
  assert.equal(check(2, { day_rate_gbp: null }), 'day_rate_gbp')
  assert.equal(check(2, { day_rate_gbp: null }, true), undefined)
  for (const amount of [0, 1.5, 100000]) assert.equal(check(2, { day_rate_gbp: amount }, true), 'day_rate_gbp')
  const salary = { employment_type: 'permanent', salary_gbp: 50000, salary_max_gbp: 49000 }
  assert.equal(check(2, salary), 'salary_max_gbp')
  assert.equal(check(2, { ...salary, salary_max_gbp: 50000 }), undefined)
  assert.equal(check(2, { ...salary, employment_type: 'temporary', duration: '' }), 'duration')
})
test('review checks application routes, date and optional contact fields', () => {
  assert.equal(postingUrl(' https://example.test?role=123 '), 'https://example.test/?role=123')
  for (const url of ['http://example.test', 'https://user:pass@example.test', 'https://example.test:99999', 'https://example.test/bad path']) {
    assert.equal(check(3, { apply_url: postingUrl(url) }), 'apply_url')
  }
  assert.equal(check(3, { apply_email: 'jobs@example.test,hr@example.test' }), 'apply_email')
  assert.equal(check(3, { apply_email: 'jobs+scala@example.test' }), undefined)
  assert.equal(check(3, { apply_onsite: false }), 'apply_onsite')
  assert.equal(check(3, { apply_onsite: false }, true), undefined)
  assert.equal(check(3, { closes_on: '2000-01-01' }), 'closes_on')
  assert.equal(check(3, { closes_on: '2099-02-30' }), 'closes_on')
  assert.match(postingSaveMessage({ code: 'PGRST204' }), /pending employer migrations/)
  assert.match(postingSaveMessage({ code: 'PGRST116' }), /latest version/)
})
