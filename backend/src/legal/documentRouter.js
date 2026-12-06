import express from 'express'
const allowedErrors=new Set(['UNAUTHENTICATED','LEGAL_LANGUAGE_INVALID','LEGAL_QUERY_INVALID','LEGAL_CATALOG_UNAVAILABLE','LEGAL_ACCEPTANCE_DISABLED','LEGAL_ACCEPTANCE_FORBIDDEN','LEGAL_SALON_REQUIRED','LEGAL_ROUTE_NOT_FOUND','LEGAL_RELEASE_NOT_FOUND','LEGAL_RELEASE_ID_INVALID','LEGAL_RELEASE_INTEGRITY_FAILED','LEGAL_REQUEST_INVALID','LEGAL_EXPLICIT_ACCEPTANCE_REQUIRED','LEGAL_DOCUMENT_NOT_CONTRACT','LEGAL_VERSION_INVALID','LEGAL_REQUEST_ID_INVALID','LEGAL_CONTENT_HASH_INVALID','LEGAL_RELEASE_UNAVAILABLE','LEGAL_REQUEST_CONFLICT','LEGAL_VERSION_ALREADY_ACCEPTED'])
export function legalNoStore(req,res,next){res.set('Cache-Control','private, no-store');res.set('Pragma','no-cache');res.vary('Authorization');next()}
export function legalErrorHandler(error,req,res,next){
  if(res.headersSent)return next(error)
  const status=Number(error.statusCode??error.status)
  if(error.type==='entity.parse.failed'||error.type==='entity.too.large')return res.status(error.type==='entity.too.large'?413:400).json({error:{code:'LEGAL_REQUEST_INVALID'}})
  if(allowedErrors.has(error.code))return res.status(status>=400&&status<=599?status:500).json({error:{code:error.code}})
  // Existing auth/salon middleware may return other codes; do not expose SQL, tokens or messages.
  if(status===401||status===403)return res.status(status).json({error:{code:status===401?'UNAUTHENTICATED':'LEGAL_ACCEPTANCE_FORBIDDEN'}})
  return res.status(500).json({error:{code:'LEGAL_REQUEST_FAILED'}})
}
export function createDocumentRouter({authenticate,resolveSalon,status,listOwn,explicit=null,readDocument=async()=>{throw Object.assign(Error(),{code:'LEGAL_RELEASE_NOT_FOUND',statusCode:404})}}){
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
  const salonRequired=(req,res,next)=>{
    if(!/^[1-9][0-9]{0,18}$/.test(req.get('x-salon-id')??''))return res.status(400).json({error:{code:'LEGAL_SALON_REQUIRED'}})
    next()
  }
  const ownerRequired=(req,res,next)=>{
    if(req.currentMembership?.role!=='owner')return res.status(403).json({error:{code:'LEGAL_ACCEPTANCE_FORBIDDEN'}})
    next()
  }
  router.get('/acceptance-status',salonRequired,resolveSalon,ownerRequired,async(req,res)=>{
    res.json(explicit?await explicit.eligibility(req.currentUser.id,req.currentSalon.id,req.query):{enabled:false})
  })
  router.post('/receipts',(req,res,next)=>{
    if(!explicit)return res.status(409).json({error:{code:'LEGAL_ACCEPTANCE_DISABLED'}})
    if(!/^Bearer [^\s]+$/.test(req.get('Authorization')??''))return res.status(401).json({error:{code:'UNAUTHENTICATED'}})
    if(Object.keys(req.query).length)return res.status(400).json({error:{code:'LEGAL_QUERY_INVALID'}})
    if(!req.is('application/json'))return res.status(415).json({error:{code:'LEGAL_REQUEST_INVALID'}})
    next()
  },salonRequired,resolveSalon,ownerRequired,express.json({limit:'4kb',strict:true}),async(req,res)=>{
    const result=await explicit.accept(req.currentUser.id,req.currentSalon.id,req.body)
    res.status(result.replayed?200:201).json(result)
  })
  router.use((req,res)=>res.status(404).json({error:{code:'LEGAL_ROUTE_NOT_FOUND'}}))
  router.use(legalErrorHandler)
  return router
}
