import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLegalDocumentApi,validateDocumentStatus,validateReceipts} from '../src/api/legalDocumentApi.js'
import {legalText} from '../src/components/Legal/legalText.js'
const status=()=>({acceptance_enabled:false,language:'hr',documents:['PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION'].map(id=>({id,version:'0.1',status:'draft',available:false}))})
test('valid draft metadata',()=>assert.equal(validateDocumentStatus(status(),'hr').documents.length,7))
for(const modify of [b=>b.acceptance_enabled=true,b=>b.language='en',b=>b.documents.pop(),b=>b.documents[0].id='PRIVACY',b=>b.documents[0].status='approved',b=>b.documents[0].available=true,b=>b.documents[0].version='<script>'])test('unexpected release/schema is rejected: '+modify.toString(),()=>{const b=status();modify(b);assert.throws(()=>validateDocumentStatus(b,'hr'))})
test('internal fields are not retained',()=>{const b=status();b.documents[0].path='secret';assert.equal(validateDocumentStatus(b,'hr').documents[0].path,undefined)})
test('document request uses authenticated transport and signal',async()=>{let options;const controller=new AbortController();const api=createLegalDocumentApi(async(url,opts)=>{assert.equal(url,'/api/legal/documents?language=hr');options=opts;return {ok:true,json:async()=>status()}});await api.documents('hr',controller.signal);assert.equal(options.signal,controller.signal)})
test('receipt request sends salon header only, never actor/body',async()=>{const api=createLegalDocumentApi(async(url,opts)=>{assert.equal(url,'/api/legal/receipts');assert.deepEqual(opts.headers,{'x-salon-id':'8'});assert.equal(opts.body,undefined);return {ok:true,json:async()=>({receipts:[],limit:100})}});assert.deepEqual(await api.receipts(8),[])})
test('401 propagates as failure rather than empty receipts',async()=>{const api=createLegalDocumentApi(async()=>({ok:false,status:401}));await assert.rejects(api.receipts(8),{status:401})})
test('invalid scope makes no request',async()=>{let n=0;const api=createLegalDocumentApi(async()=>{n++});await assert.rejects(api.receipts('../1'));await assert.rejects(api.documents('de'));assert.equal(n,0)})
test('receipt validation allows empty list only with explicit limit',()=>{assert.deepEqual(validateReceipts({receipts:[],limit:100}),[]);assert.throws(()=>validateReceipts({receipts:[]}))})
test('receipt validation rejects malformed dates and unknown documents',()=>{for(const r of [{document_id:'DPA',version:'1.0',language:'hr',accepted_at:'bad'},{document_id:'PRIVACY',version:'1.0',language:'hr',accepted_at:'2026-01-01'}])assert.throws(()=>validateReceipts({receipts:[r],limit:100}))})
test('HR and EN cover all document labels',()=>{for(const l of ['hr','en'])for(const d of status().documents)assert.ok(legalText(l).titles[d.id]);assert.notEqual(legalText('hr').title,legalText('en').title)})
