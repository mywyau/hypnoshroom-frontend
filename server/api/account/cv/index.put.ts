import { cvTypes } from '../../../../domain/applications/cv'

export default defineEventHandler(async event => {
  const { db, owner } = await accountCvRequest(event)
  const form = await readCvForm(event)
  const file = await readCvFile(form.get('cv'))
  const { data: version } = await db.from('account_cvs').insert({
    owner_id: owner, filename: file.filename, cv_extension: file.extension,
  }).select('id,filename').single().throwOnError()
  try {
    const { error } = await db.storage.from(cvBucket).upload(version.id + '.' + file.extension, file.bytes, { contentType: cvTypes[file.extension] })
    if (error) throw error
    await db.rpc('activate_account_cv', { account_id: owner, version_id: version.id }).throwOnError()
    return { cv: version }
  } catch {
    await db.from('account_cvs').delete().eq('id', version.id).eq('active', false)
    throw createError({ statusCode: 503, statusMessage: 'Could not confirm the upload. Refresh your saved CV before retrying.' })
  }
})
