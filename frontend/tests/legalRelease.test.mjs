import test from 'node:test'
import assert from 'node:assert/strict'
import {createLegalDocumentApi,validateDocumentStatus,validateReadableDocument} from '../src/api/legalDocumentApi.js'
const published={id:'TERMS',version:'1.0',status:'approved',available:true,effective_at:'2021-01-01T00:00:00.000Z',content_sha256:'a'.repeat(64)}
const response=()=>({...published,language:'hr',content_format:'plain_text',content_text:'Plain <script> text',is_current:true,acceptance_enabled:false})
const list=()=>({language:'hr',acceptance_enabled:false,documents:['PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION'].map(id=>id==='TERMS'?published:{id,version:'0.1',status:'draft',available:false})})
test('mixed draft/published list validates',()=>assert.equal(validateDocumentStatus(list(),'hr').documents.filter(d=>d.available).length,1))
test('reader keeps plain text and historical marker',()=>{const r=response();r.is_current=false;assert.equal(validateReadableDocument(r,published,'hr').content_text,'Plain <script> text');assert.equal(validateReadableDocument(r,published,'hr').is_current,false)})
for(const change of [r=>r.language='en',r=>r.version='2.0',r=>r.content_sha256='b'.repeat(64),r=>r.content_format='html',r=>r.acceptance_enabled=true,r=>r.content_text='',r=>r.is_current='true'])test('mismatched detail rejected '+change.toString(),()=>{const r=response();change(r);assert.throws(()=>validateReadableDocument(r,published,'hr'))})
test('read uses versioned authenticated path and abort signal',async()=>{const controller=new AbortController();const api=createLegalDocumentApi(async(url,opts)=>{assert.equal(url,'/api/legal/documents/TERMS/1.0?language=hr');assert.equal(opts.signal,controller.signal);return {ok:true,json:async()=>response()}});assert.equal((await api.read(published,'hr',controller.signal)).version,'1.0')})
test('draft has no read request',async()=>{let n=0;const api=createLegalDocumentApi(async()=>{n++});await assert.rejects(api.read({...published,status:'draft',available:false},'hr'));assert.equal(n,0)})
test('404 detail does not become an empty document',async()=>{const api=createLegalDocumentApi(async()=>({ok:false,status:404}));await assert.rejects(api.read(published,'hr'),{status:404})})
