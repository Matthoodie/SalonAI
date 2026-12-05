// Metadata only: no Markdown content, internal paths, identifiers or hashes leave the server.
export const documentIds = Object.freeze(['PROVIDER','PRIVACY','TERMS','DPA','SUBPROCESSORS','COOKIES','SUBSCRIPTION'])
export function createDocumentStatus(manifest) {
  const fail=()=>{throw Object.assign(new Error('LEGAL_CATALOG_UNAVAILABLE'),{code:'LEGAL_CATALOG_UNAVAILABLE',statusCode:503})}
  if(manifest?.schemaVersion!==1 || manifest.mode!=='internal-draft' || !Array.isArray(manifest.documents) || manifest.documents.length!==14)fail()
  const versions=new Map()
  for(const id of documentIds){
    const pair=manifest.documents.filter(d=>d.id===id)
    if(pair.length!==2 || new Set(pair.map(d=>d.language)).size!==2 || pair.some(d=>!['hr','en'].includes(d.language)||d.status!=='draft'||d.reviewStatus!=='pending'||d.effectiveAt!==null||!/^\d+\.\d+(?:\.\d+)?$/.test(d.version)) || pair[0].version!==pair[1].version)fail()
    versions.set(id,pair[0].version)
  }
  return language=>{
    if(!['hr','en'].includes(language))throw Object.assign(new Error('LEGAL_LANGUAGE_INVALID'),{code:'LEGAL_LANGUAGE_INVALID',statusCode:400})
    return {acceptance_enabled:false,language,documents:documentIds.map(id=>({id,version:versions.get(id),status:'draft',available:false}))}
  }
}
