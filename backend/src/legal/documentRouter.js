import express from 'express'
const allowedErrors=new Set(['UNAUTHENTICATED','LEGAL_LANGUAGE_INVALID','LEGAL_QUERY_INVALID','LEGAL_CATALOG_UNAVAILABLE','LEGAL_ACCEPTANCE_DISABLED','LEGAL_ACCEPTANCE_FORBIDDEN','LEGAL_SALON_REQUIRED','LEGAL_ROUTE_NOT_FOUND','LEGAL_RELEASE_NOT_FOUND','LEGAL_RELEASE_ID_INVALID','LEGAL_RELEASE_INTEGRITY_FAILED'])
export function legalNoStore(req,res,next){res.set('Cache-Control','private, no-store');res.set('Pragma','no-cache');res.vary('Authorization');next()}
export function legalErrorHandler(error,req,res,next){
  if(res.headersSent)return next(error)
  const status=Number(error.statusCode??error.status)
  if(allowedErrors.has(error.code))return res.status(status>=400&&status<=599?status:500).json({error:{code:error.code}})
  // Existing auth/salon middleware may return other codes; do not expose SQL, tokens or messages.
  if(status===401||status===403)return res.status(status).json({error:{code:status===401?'UNAUTHENTICATED':'LEGAL_ACCEPTANCE_FORBIDDEN'}})
  return res.status(500).json({error:{code:'LEGAL_REQUEST_FAILED'}})
}
export function createDocumentRouter({authenticate,resolveSalon,status,listOwn,readDocument=async()=>{throw Object.assign(Error(),{code:'LEGAL_RELEASE_NOT_FOUND',statusCode:404})}}){
  if([authenticate,resolveSalon,status,listOwn].some(f=>typeof f!=='function'))throw Error('LEGAL_ROUTER_DEPENDENCIES_REQUIRED')
  const router=express.Router()
  router.use(legalNoStore,authenticate)
  router.get('/documents',async(req,res)=>{
    if(Object.keys(req.query).some(k=>k!=='language'))return res.status(400).json({error:{code:'LEGAL_QUERY_INVALID'}})
    res.json(await status(req.query.language??'hr'))
  })
  router.get('/documents/:documentId/:version',async(req,res)=>{
    if(Object.keys(req.query).some(k=>k!=='language'))return res.status(400).json({error:{code:'LEGAL_QUERY_INVALID'}})
    res.json(await readDocument(req.params.documentId,req.params.version,req.query.language??'hr'))
  })
  router.get('/receipts',(req,res,next)=>{
    if(Object.keys(req.query).length)return res.status(400).json({error:{code:'LEGAL_QUERY_INVALID'}})
    // Never silently fall back to another salon when a header is omitted.
    if(!/^[1-9][0-9]{0,18}$/.test(req.get('x-salon-id')??''))return res.status(400).json({error:{code:'LEGAL_SALON_REQUIRED'}})
    next()
  },resolveSalon,async(req,res)=>{
    if(req.currentMembership?.role!=='owner')return res.status(403).json({error:{code:'LEGAL_ACCEPTANCE_FORBIDDEN'}})
    const rows=await listOwn(req.currentUser.id,req.currentSalon.id)
    const receipts=rows.map(r=>({document_id:r.document_id,version:r.version,language:r.language,accepted_at:r.accepted_at}))
    res.json({receipts,limit:100})
  })
  // No parser and no write call. Draft acceptance is disabled regardless of body or role.
  router.post('/receipts',(req,res)=>res.status(409).json({error:{code:'LEGAL_ACCEPTANCE_DISABLED'}}))
  router.use((req,res)=>res.status(404).json({error:{code:'LEGAL_ROUTE_NOT_FOUND'}}))
  router.use(legalErrorHandler)
  return router
}
