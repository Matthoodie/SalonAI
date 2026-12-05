import {contentHash} from '../../src/legal/releaseValidation.js'
export function releaseBundle({ids=['TERMS'],version='1.0',effective='2021-01-01T00:00:00.000Z'}={}){
 return {schema_version:1,provider:{registered_name:'Synthetic test provider',registration_id:'TEST-ONLY-001',registered_address:'Synthetic test address',country:'HR',contact_email:'test@example.invalid'},approval:{status:'approved',reviewed_at:'2020-01-01T00:00:00.000Z',review_reference:'AUTOMATED TEST ONLY'},documents:ids.flatMap(id=>['hr','en'].map(language=>{
 const content_text=`Synthetic test fixture only. ${id} ${version} ${language}. No real contract. <script>alert(1)</script>`
 return {id,version,language,effective_at:effective,content_format:'plain_text',content_text,content_sha256:contentHash(content_text)}
 }))}
}
