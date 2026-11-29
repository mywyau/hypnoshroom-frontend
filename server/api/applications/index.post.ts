import { cvTypes, type CvExtension } from '../../../domain/applications/cv'

export default defineEventHandler(async event => {
  const db = applicationRequest(event)
  const identity = await applicationIdentity(event, db)
  const form = await readCvForm(event)
  const listingId = applicationId(form.get('listing'))
  const name = form.get('name')
  const note = form.get('message') ?? ''
  const recipient = form.get('recipient')
  const role = form.get('role')
  if (typeof name !== 'string' || !name.trim() || name.length > 140 || typeof note !== 'string' || note.length > 3000 ||
      typeof recipient !== 'string' || !recipient || recipient.length > 140 || typeof role !== 'string' || !role || role.length > 160) {
    throw createError({ statusCode: 400, statusMessage: 'Check the applicant and listing details.' })
  }
  const savedId = form.get('saved_cv_id')
  if (savedId !== null && form.has('cv')) throw createError({ statusCode: 400, statusMessage: 'Choose one CV.' })
  let source: string | undefined
  let upload: Awaited<ReturnType<typeof readCvFile>> | undefined
  let extension: CvExtension
  if (savedId !== null) {
    if (!identity.id) throw createError({ statusCode: 403, statusMessage: 'Sign in to use your saved CV.' })
    const { data: saved } = await db.from('account_cvs').select('id,cv_extension')
      .eq('id', applicationId(savedId)).eq('owner_id', identity.id).eq('active', true).maybeSingle().throwOnError()
    if (!saved) throw createError({ statusCode: 409, statusMessage: 'That saved CV is no longer available. Refresh or choose another file.' })
    extension = saved.cv_extension
    source = saved.id + '.' + extension
  } else {
    upload = await readCvFile(form.get('cv'))
    extension = upload.extension
  }
  const fields = 'id,role_title,recipient,submitted_at'
  const { data: reservation, error } = await db.from('role_applications').insert({
    listing_id: listingId, applicant_id: identity.id, email: identity.email, applicant_name: name.trim(),
    message: note.trim(), role_title: role, recipient, cv_extension: extension,
  }).select('id').single()
  if (error) {
    if (error.code === '23505') throw createError({ statusCode: 409, statusMessage: 'An application for this role already exists. Check Your applications.' })
    if (error.code === 'P0001' || error.code === '23503') throw createError({ statusCode: 409, statusMessage: 'This role has changed or closed. Refresh the listing.' })
    throw createError({ statusCode: 503, statusMessage: 'Could not start the application. Please try again.' })
  }
  try {
    const bucket = db.storage.from(cvBucket)
    const path = reservation.id + '.' + extension
    const stored = upload
      ? await bucket.upload(path, upload.bytes, { contentType: cvTypes[extension] })
      : await bucket.copy(source!, path)
    if (stored.error) throw stored.error
    const { data } = await db.from('role_applications').update({ submitted_at: new Date().toISOString() })
      .eq('id', reservation.id).select(fields).single().throwOnError()
    return data
  } catch {
    // An ambiguous commit must never discard a successfully submitted application.
    await db.from('role_applications').delete().eq('id', reservation.id).is('submitted_at', null)
    throw createError({ statusCode: 409, statusMessage: 'Could not confirm submission. Check Your applications before retrying.' })
  }
})
