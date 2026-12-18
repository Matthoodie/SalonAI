import {templateExamples} from '../src/whatsapp/appointmentTemplates.js'
const args=process.argv.slice(2)
if(args.length!==1||!['--check','--preview','--help'].includes(args[0])){
  console.error('WA_TEMPLATE_ARGUMENTS')
  process.exitCode=1
}else if(args[0]==='--help'){
  console.log('Offline only: --check | --preview. Examples use synthetic records.')
}else{
  const catalog=templateExamples()
  if(catalog.length!==8||new Set(catalog.map(x=>x.name+'/'+x.languageCode)).size!==8||
    catalog.some(x=>!x.draft||x.delivery_authorized||!x.preview||x.preview.includes('{{')))throw Error('WA_TEMPLATE_CATALOG')
  if(args[0]==='--preview')for(const x of catalog)console.log('\n['+x.kind+' / '+x.language+']\n'+x.preview)
  console.log(JSON.stringify({ok:true,templates:catalog.length,kinds:4,languages:['hr','en'],
    drafts:8,delivery_authorized:false,network_requests:0,database_writes:0,messages_sent:0,ai_calls:0},null,2))
}
