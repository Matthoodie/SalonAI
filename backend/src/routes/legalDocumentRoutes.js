import {createExplicitAcceptanceService} from '../legal/explicitAcceptanceService.js'
import {createReleaseReader} from '../legal/releaseService.js'
import {readFileSync} from 'node:fs'
import pool from '../database/pool.js'
import {requireAuthenticatedUser} from '../middleware/authenticatedUserMiddleware.js'
import {requireCurrentSalon} from '../middleware/currentSalonMiddleware.js'
import {createDocumentStatus} from '../legal/documentStatus.js'
import {createDocumentRouter} from '../legal/documentRouter.js'
import {createLegalAcceptanceService} from '../legal/acceptanceService.js'
// Runtime needs only backend-local metadata. It never loads internal draft Markdown files.
const metadata=JSON.parse(readFileSync(new URL('../legal/documentCatalog.json',import.meta.url),'utf8'))
const status=createDocumentStatus(metadata)
const reader=createReleaseReader({db:pool,status})
const service=createLegalAcceptanceService({dbPool:pool,catalog:{requireAcceptableDocument(){
  throw Object.assign(new Error('LEGAL_ACCEPTANCE_DISABLED'),{code:'LEGAL_ACCEPTANCE_DISABLED',statusCode:409})
}}})
// Default off. Publication does not activate acceptance.
const explicit=process.env.LEGAL_ACCEPTANCE_ENABLED==='true'?createExplicitAcceptanceService({dbPool:pool,enabled:true}):null
export default createDocumentRouter({explicit,authenticate:requireAuthenticatedUser,resolveSalon:requireCurrentSalon,status:reader.documents,readDocument:reader.read,listOwn:service.listOwn})
