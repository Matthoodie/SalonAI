export function classifyInboxEvent(source) {
  if(source?.kind==='status')return 'status_recorded'
  if(source?.kind==='message' && source.payload?.type==='text' && typeof source.payload?.text?.body==='string')return 'text_ready'
  return 'manual_review'
}
export async function processOneInboxEvent(repository,scope,classify=classifyInboxEvent) {
  const claim=await repository.claim(scope)
  if(!claim.claimed)return {claimed:false,reason:claim.reason,job:claim.job,messages_sent:0,booking_actions:0}
  let outcome
  try {outcome=await classify(claim.source);if(!['text_ready','status_recorded','manual_review'].includes(outcome))throw Error('INVALID_OUTCOME')}
  catch {outcome=null}
  const job=await repository.finish(scope,claim.token,outcome)
  return {claimed:true,job,messages_sent:0,booking_actions:0}
}
