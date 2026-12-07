import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const script=fileURLToPath(new URL('../scripts/legal-final-check.js',import.meta.url))
const run=(args,env={})=>spawnSync(process.execPath,[script,...args],{encoding:'utf8',env:{...process.env,DATABASE_URL:'postgres://invalid:invalid@127.0.0.1:1/not_a_database',LEGAL_ACCEPTANCE_ENABLED:'false',...env}})
test('final offline check verifies draft hashes and migration manifest without DB',()=>{const r=run(['--check']);assert.equal(r.status,0,r.stderr);const b=JSON.parse(r.stdout);assert.equal(b.document_count,14);assert.equal(b.draft_count,14);assert.equal(b.language_pairs,7);assert.equal(b.migration_files,JSON.parse(readFileSync(new URL('../src/hosting/stagingMigrationManifest.json',import.meta.url),'utf8')).files.length);assert.equal(b.database_checked,false);assert.equal(b.public_launch_approved,false);assert.equal(b.network_requests,0);assert.equal(b.database_writes,0)})
test('final offline check refuses an enabled current-process flag',()=>{const r=run(['--check'],{LEGAL_ACCEPTANCE_ENABLED:'true'});assert.equal(r.status,1);assert.match(r.stderr,/LEGAL_FINAL_ACCEPTANCE_MUST_REMAIN_DISABLED/);assert.doesNotMatch(r.stderr,/postgres|invalid:invalid/)})
test('help does not run checks or need DB',()=>{const r=run(['--help'],{LEGAL_ACCEPTANCE_ENABLED:'true'});assert.equal(r.status,0);assert.match(r.stdout,/Does not read .env/)})
test('unknown or missing arguments rejected',()=>{for(const a of [[],['--apply'],['--check','--apply']])assert.equal(run(a).status,1)})
