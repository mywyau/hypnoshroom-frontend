export default defineEventHandler(async event => {
  const { db, owner } = await accountCvRequest(event)
  const { data } = await db.from('account_cvs').select('id,filename')
    .eq('owner_id', owner).eq('active', true).maybeSingle().throwOnError()
  return { cv: data }
})
