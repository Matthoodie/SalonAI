import {createHash} from 'node:crypto'
import {documentIds} from './documentStatus.js'
export const releaseError=(code,statusCode=400)=>Object.assign(new Error(code),{code,statusCode})
export const contentHash=text=>createHash('sha256').update(text,'utf8').digest('hex')
export const versionValid=v=>typeof v==='string'&&v.length<=30&&/^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)(\.(0|[1-9][0-9]*))?$/.test(v)
const keys=(o,list)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join('|')===[...list].sort().join('|')
const fail=()=>{throw releaseError('LEGAL_BUNDLE_INVALID')}
const text=(v,max)=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=max&&!/[\x00-\x1f\x7f]/.test(v)&&!/(\bTODO\b|\bTBD\b|PENDING|NOT REGISTERED|NIJE REGISTRIRAN|\{\{|\[\[)/i.test(v)
export const isoDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
export function validateReleaseIdentity(id,version,language){
 if(!documentIds.includes(id)||!versionValid(version)||!['hr','en'].includes(language))throw releaseError('LEGAL_RELEASE_ID_INVALID')
}
export function parseReviewedBundle(source,{now=Date.now()}={}){
 if(typeof source!=='string'||Buffer.byteLength(source,'utf8')>4000000||source.charCodeAt(0)===0xfeff)fail()
 let b;try{b=JSON.parse(source)}catch{fail()}
 if(!keys(b,['schema_version','provider','approval','documents'])||b.schema_version!==1)fail()
 if(!keys(b.provider,['registered_name','registration_id','registered_address','country','contact_email'])||b.provider.country!=='HR')fail()
 for(const field of ['registered_name','registration_id','registered_address'])if(!text(b.provider[field],200))fail()
 if(!text(b.provider.contact_email,200)||!/^\S+@\S+\.\S+$/.test(b.provider.contact_email))fail()
 if(!keys(b.approval,['status','reviewed_at','review_reference'])||b.approval.status!=='approved'||!text(b.approval.review_reference,200)||!isoDate(b.approval.reviewed_at)||Date.parse(b.approval.reviewed_at)>now)fail()
 if(!Array.isArray(b.documents)||b.documents.length<2||b.documents.length>14)fail()
 const seen=new Set(),pairs=new Map()
 for(const d of b.documents){
  if(!keys(d,['id','version','language','effective_at','content_format','content_text','content_sha256']))fail()
  validateReleaseIdentity(d.id,d.version,d.language)
  if(d.content_format!=='plain_text'||!isoDate(d.effective_at)||Date.parse(d.effective_at)<Date.parse(b.approval.reviewed_at))fail()
  if(typeof d.content_text!=='string'||d.content_text.trim().length===0||d.content_text.length>200000||/[\x00-\x08\x0b-\x1f\x7f]/.test(d.content_text)||/(INTERNAL DRAFT|INTERNI NACRT|\bTODO\b|\bTBD\b|\{\{|\[\[)/i.test(d.content_text))fail()
  if(d.content_sha256!==contentHash(d.content_text))fail()
  const key=d.id+':'+d.language;if(seen.has(key))fail();seen.add(key)
  const pair=pairs.get(d.id)||[];pair.push(d);pairs.set(d.id,pair)
 }
 for(const pair of pairs.values())if(pair.length!==2||pair[0].version!==pair[1].version||pair[0].effective_at!==pair[1].effective_at)fail()
 return {bundle:b,digest:contentHash(source)}
}
