export default defineEventHandler(async event => {
  const { db, owner } = await accountCvRequest(event)
  const id = applicationId(getRouterParam(event, 'id'))
  const { data } = await db.from('account_cvs').delete().eq('owner_id', owner)
    .eq('active', true).eq('id', id).select('id').maybeSingle().throwOnError()
  if (!data) throw createError({ statusCode: 409, statusMessage: 'Your saved CV has changed. Refresh to see the current file.' })
  return { removed: true }
})
