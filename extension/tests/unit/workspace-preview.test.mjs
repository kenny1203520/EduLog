import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { JSDOM } from '../../../app/node_modules/jsdom/lib/api.js'
import { labels, splitBatches, validateBatches, importBatchRequest } from '../../workspace/workspace-model.js'
import { bindingStillMatches, historyIdentity } from '../../workspace/history-sync.js'
import { prepareStaleReviewBatchRefresh } from '../../workspace/history-review-batches.js'
import { workspaceInterfaceFailure } from '../../workspace/workspace-operation-errors.js'

// Exercise the real preview orchestration with isolated API/storage effects.
const script = readFileSync(new URL('../../workspace/workspace.js', import.meta.url), 'utf8')
const prepareScript = script.slice(script.indexOf('function prepareRows()'), script.indexOf('async function preview('))
const previewScript = script.slice(script.indexOf('async function preview('), script.indexOf('function renderNoopSummary('))
const staleScript = script.slice(script.indexOf('function refreshStaleReviewBatchRows()'), script.indexOf('function summarizeImportRows('))
const staleReasonScript = script.slice(script.indexOf('function staleReasonLabel('), script.indexOf('function renderImportOutcome('))
const outcomeStateScript = script.slice(script.indexOf('function currentImportIssueCounts('), script.indexOf('function renderImportOutcome('))
const applyScript = script.slice(script.indexOf('async function apply()'), script.indexOf('async function resumeImport()'))
const resumeScript = script.slice(script.indexOf('async function refreshImportCheckpoint()'), script.indexOf('async function saveWorkMetadata('))
const progressScript=script.slice(script.indexOf('function progress()'),script.indexOf('function taipeiToday()'))
const applyGateScript=script.slice(script.indexOf('function canApplyCurrentPreview()'),script.indexOf('function stage('))
const staleNavigationScript=script.slice(script.indexOf('function captureStaleSummaryState()'),script.indexOf('function renderDifferences()'))
const bindingScript=script.slice(script.indexOf('async function applyHistoryBindings('),script.indexOf('async function apply()'))
function bindingFixture() {
 const plan={historyId:'history',itemKey:'301:report:401',expectedFields:{content:'confirmed'},occurrence:{id:'occurrence',report:{version:1}},body:{key:'original-key',class_occurrence_id:'occurrence',overwrite:[]},status:'pending'},calls=[],saved=[]
 const context=vm.createContext({work:{historyBindings:[plan],needs:[]},generation:1,bindingStillMatches,save:async()=>saved.push(structuredClone(context.work)),api:async(operation,body)=>{
  calls.push({operation,body:structuredClone(body)})
  if(operation==='history-detail')return{version:4,content:'confirmed'}
  if(operation==='history-bind-preview')return{report_version:context.reportVersion??1}
  if(context.late)context.generation++
  if(context.fail){context.fail=false;const error=new Error('network');error.code='API_NETWORK_ERROR';throw error}
  return{classification:'updated',status:'linked'}
 }})
 vm.runInContext(bindingScript,context);return{plan,calls,saved,context,apply:()=>context.applyHistoryBindings()}
}
test('lost binding response retries the exact saved key and body without creating another preview',async()=>{
 const f=bindingFixture();f.context.fail=true;await assert.rejects(f.apply(),e=>e.code==='API_NETWORK_ERROR');assert.equal(f.plan.status,'previewed');await f.apply()
 const writes=f.calls.filter(c=>c.operation==='history-bind-apply');assert.deepEqual(writes[0].body,writes[1].body);assert.equal(writes[0].body.key,'original-key');assert.equal(writes[0].body.history_version,4);assert.equal(f.calls.filter(c=>c.operation==='history-bind-preview').length,1);assert.equal(f.plan.status,'done')
})
test('changed report version preserves saved history and requires rechecking instead of binding',async()=>{
 const f=bindingFixture();f.context.reportVersion=2;await f.apply();assert.equal(f.plan.status,'blocked');assert.equal(f.context.work.needs.length,1);assert.equal(f.calls.some(c=>c.operation==='history-bind-apply'),false)
})
test('a late binding response cannot update a changed work context',async()=>{
 const f=bindingFixture();f.context.late=true;await assert.rejects(f.apply(),e=>e.code==='API_RESPONSE_INVALID');assert.equal(f.plan.status,'previewed');assert.equal(f.plan.result,undefined);assert.equal(f.saved.length,1)
})
const row = n => ({source_id:String(n),target_id:`target-${n}`,overwrite:[],record:{kind:'course',data:{subject:'合成課程',stage:'初階'}}})
function previewFixture(work, rows) {
  const calls=[],saved=[],controls={apply:{disabled:false},'preview-section':{hidden:false}}
  const context=vm.createContext({work,rows,labels,splitBatches,validateBatches,importBatchRequest,crypto:{randomUUID:(()=>{let n=0;return()=>`new-key-${++n}`})()},integrationCapabilities:{enrollment_history_reports:true},refreshHistoryPlan:async()=>{},previewAutoDecisions:async()=>calls.push({operation:'auto-decisions'}),batchBytes:180000,previewResults:[{old:true}],saveState:'saved',saveFailureWorkId:'',unsavedWorkId:'',mappingController:{ensureSourceEnrollments:async()=>[],resolveFieldRules:async()=>{},verifyReportRelationships:async()=>{}},prepareRows:()=>rows,$:id=>controls[id],save:async()=>saved.push(structuredClone(context.work)),renderNoopSummary:()=>calls.push({operation:'empty-summary'}),renderDifferences:()=>calls.push({operation:'render'}),taskStatus(){},notice(){},api:async(operation,body,extra)=>{
    calls.push({operation,body:structuredClone(body),extra})
    if(['preview','apply'].includes(operation)&&Object.keys(body).some(key=>!['key','rows','dependencies'].includes(key)))throw Object.assign(new Error('Unrecognized key'),{code:'VALIDATION_FAILED'})
    if(operation==='job')return{id:'new-job'}
    if(operation==='preview'){
      if(context.failure){const error=context.failure;context.failure=null;throw error}
      return context.results?.shift()||{rows:[],counts:{}}
    }
    return{}
  }})
  context.edulogUi={t:key=>key}
  context.workspaceInterfaceFailure=workspaceInterfaceFailure
  context.updateHistoryPlanLocal=()=>{}
  context.structuredClone=structuredClone
  Object.assign(context,{reviewSaveCoordinator:undefined,prepareStaleReviewBatchRefresh,historyRoutes:new Map(),historyView:{updateStatus(){}}})
  vm.runInContext(`${applyGateScript}\n${prepareScript}\n${staleScript}\n${previewScript}\n${resumeScript}`,context)
  context.prepareRows=()=>rows
  return {context,calls,saved,controls,preview:reuse=>context.preview(reuse),resume:()=>context.resumeImport()}
}
const work = () => ({id:'local-work',type:'import',status:'collected',done:0,jobId:'old-job',batches:[{key:'old-key',rows:[row(1)]}],snapshot:{sourceOrigin:'https://corp.orangeapple.co',classId:'11'},destination:{course_ids:['course']},uiState:[{id:'student',value:'kept'}]})
test('no new data produces a review summary without cancelling or creating a server job',async()=>{
 const current=work(),original=structuredClone(current),f=previewFixture(current,[]);await f.preview(false);assert.deepEqual(current,{...original,previewDirty:true});assert.deepEqual(f.calls,[{operation:'auto-decisions'},{operation:'empty-summary'}],'roster-only changes are still checked when nothing new is imported');assert.equal(f.saved.length,1);assert.equal(f.controls.apply.disabled,true)
})

test('sync stays disabled until the current preview, stale decisions, and local save are all valid',()=>{
 const cases=[
  [{type:'import',jobId:'job',status:'previewed',batches:[{key:'batch'}],previewDirty:false,staleReviewPending:[]},[{rows:[{}]}],'saved',true],
  [{type:'import',jobId:'job',status:'previewed',batches:[{key:'batch'}],previewDirty:false,staleReviewPending:[{kind:'history_report',source_id:'301'}]},[{rows:[{}]}],'saved',false],
  [{type:'import',jobId:'job',status:'previewed',batches:[{key:'batch'}],previewDirty:false,staleReviewPending:[]},[{rows:[{}]}],'failed',false],
  [{type:'import',jobId:'job',status:'previewed',batches:[{key:'batch'}],previewDirty:true,staleReviewPending:[]},[{rows:[{}]}],'saved',false],
  [{type:'import',jobId:'job',status:'previewed',batches:[{key:'batch'}],previewDirty:false,staleReviewPending:[]},[],'saved',false]
 ]
 for(const [work,previewResults,saveState,expected] of cases){const context=vm.createContext({work,previewResults,saveState,saveFailureWorkId:'',unsavedWorkId:work.id,reviewSaveCoordinator:undefined,$:()=>({disabled:null})});vm.runInContext(applyGateScript,context);assert.equal(context.canApplyCurrentPreview(),expected)}
})

test('stale preview details are shown only when they came from an actual version check',()=>{
 const context=vm.createContext({work:{staleDiagnosticSource:null}})
 vm.runInContext(staleReasonScript,context)
 const legacy=context.staleReasonLabel({'rows.student.121251.target_version':['TARGET_VERSION_CHANGED']})
 assert.match(legacy,/原因尚未確認/)
 context.work.staleDiagnosticSource='version_check'
 const trusted=context.staleReasonLabel({'rows.student.121251.target_version':['TARGET_VERSION_CHANGED']})
 assert.match(trusted,/目標資料版本改變/)
})

test('review persistence disables one-click sync and refresh before any request or batch mutation',async()=>{
 const current=work(),before=structuredClone(current),f=previewFixture(current,[])
 f.context.reviewSaveCoordinator={isSaving:()=>true}
 f.context.busy=false
 f.controls.sync={disabled:false};f.controls.repreview={disabled:false}
 f.context.updateApplyAvailability()
 assert.equal(f.controls.apply.disabled,true);assert.equal(f.controls.sync.disabled,true);assert.equal(f.controls.repreview.disabled,true)
 await assert.rejects(f.preview(true),error=>error.code==='REVIEW_SAVE_IN_PROGRESS')
 assert.deepEqual(current,before);assert.equal(f.calls.length,0);assert.equal(f.saved.length,0)
})

test('local report blockers retain every batch and give actionable data before HTTP preview',async()=>{
 const current=work(),key='admission:report:report',data={enrollment_id:'enrollment',report_date:'2026-10-04',content:'original'}
 current.needs=[];current.staleReviewRows=[{batchKey:'old-key',source_id:key}]
 current.batches[0].rows=[{source_id:key,target_id:'history',overwrite:[],record:{kind:'history_report',data}}]
 const original=structuredClone(current.batches),f=previewFixture(current,[])
 f.context.historyPlan=[{key,category:'needs',record:{date:'2026-10-04'},data,issues:[{target:'enrollment'}]}]
 await assert.rejects(f.preview(true),error=>error.code==='STALE_REPORT_REVIEW_REQUIRED'&&error.reviewIssues[0].source_id===key)
 assert.deepEqual(current.batches,original);assert.equal(f.controls.apply.disabled,true)
 assert.equal(current.staleReviewIssues[0].source_id,key);assert.equal(f.calls.some(call=>['preview','apply','job'].includes(call.operation)),false)
 assert.equal(f.controls['preview-section'].hidden,false)
})

test('stale report navigation opens the reports drawer before focusing and retains summary state',()=>{
 const dom=new JSDOM('<div id="diff-list"><article data-stale-review-key="history_report:301"><details open data-stale-review-detail="history_report:301:values"><summary>欄位</summary></details><button data-stale-review-open>前往核對</button></article></div><div id="history-sync"></div>'),calls=[],work={id:'work'}
 dom.window.scrollTo=({top})=>{dom.window.__scrollTop=top};dom.window.document.getElementById('history-sync').scrollIntoView=()=>calls.push('scroll')
 const context=vm.createContext({work,window:dom.window,document:dom.window.document,$:id=>dom.window.document.getElementById(id),stage:(...args)=>calls.push(['stage',...args]),openAdvanced:p=>calls.push(['advanced',p]),historyView:{focusReport:(key,field)=>{calls.push(['focus',key,field]);return true}},notice:()=>{}})
 vm.runInContext(staleNavigationScript,context)
 dom.window.document.querySelector('[data-stale-review-open]').focus()
 assert.equal(context.openStaleReport({key:'301'},'content'),true);assert.deepEqual(calls,[['stage','import','preview'],['advanced','reports'],['focus','301','content']]);assert.deepEqual(Array.from(work.staleReviewSummaryUI.open),['history_report:301:values']);assert.equal(work.staleReviewSummaryUI.focusKey,'history_report:301')
 dom.window.document.querySelector('details').open=false;context.restoreStaleSummaryState();assert.equal(dom.window.document.querySelector('details').open,true);dom.window.close()
})

test('stale review summary groups 32 field confirmations into 18 distinct reports',()=>{
 const dom=new JSDOM('<div id="diff-list"></div>'),context=vm.createContext({window:dom.window,document:dom.window.document,work:{},$:id=>dom.window.document.getElementById(id),historyView:{},stage(){},reviewPane(){},notice(){}})
 vm.runInContext(staleNavigationScript,context)
 const rows=Array.from({length:32},(_,index)=>({kind:'history_report',source_id:`report-${index<14?index:index-14}`})),grouped=context.groupStaleReviewPending(rows)
 assert.equal(rows.length,32);assert.equal(grouped.size,18);assert.equal([...grouped.values()].filter(fields=>fields.length===2).length,14);dom.window.close()
})

test('invalid local rows never cancel the old job, replace its preview, or create a new one',async()=>{
  const current=work(),original=structuredClone(current),f=previewFixture(current,[row(1),{...row(1),target_id:'conflict'}])
  await assert.rejects(f.preview(false),e=>e.code==='SOURCE_ID_CONFLICT')
  assert.equal(current.previewError.code,'SOURCE_ID_CONFLICT');assert.equal(JSON.stringify({...current,previewError:undefined}),JSON.stringify({...original,previewDirty:true,previewError:undefined}));assert.equal(f.controls.apply.disabled,true);assert.equal(f.context.previewResults.length,0);assert.equal(f.calls.length,0);assert.equal(f.saved.length,2)
})

test('failed previews retain the new job and choices, and can regenerate without applying anything',async()=>{
  const current=work(),f=previewFixture(current,[row(1),row(2)])
  f.context.failure=Object.assign(new Error('Duplicate source IDs'),{code:'VALIDATION_FAILED'})
  await assert.rejects(f.preview(false),/Duplicate source IDs/)
  assert.equal(current.jobId,'new-job');assert.equal(current.previewDirty,true);assert.equal(current.done,0)
  assert.deepEqual(current.uiState,[{id:'student',value:'kept'}]);assert.equal(f.controls.apply.disabled,true)
  assert.equal(f.saved[1].batches[0].key,current.batches[0].key,'keys are saved before the preview request')
  const cancelledBeforeRetry=f.calls.filter(c=>c.operation==='job-status'&&c.body.status==='cancelled').length
  await f.preview(false)
  assert.equal(current.status,'previewed');assert.equal(current.previewDirty,false)
  assert.equal(f.calls.filter(c=>c.operation==='job').length,1,'retry reuses the job whose identifier was already retained');assert.equal(f.calls.filter(c=>c.operation==='job-status'&&c.body.status==='cancelled').length,cancelledBeforeRetry,'retry does not cancel the retained job');assert.equal(f.calls.some(c=>c.operation==='apply'),false)
})

test('committed and uncertain write checkpoints cannot be regenerated, including a zero-checkpoint unknown write',async()=>{
  for(const properties of [{done:1,status:'paused'},{done:0,status:'outcome_unknown'},{done:0,status:'applying'},{done:0,status:'failed'}]){
    const current={...work(),...properties},before=structuredClone(current),f=previewFixture(current,[row(2)])
    await assert.rejects(f.preview(false),/檢查並續傳/)
    assert.deepEqual(current,before);assert.equal(f.calls.length,0)
  }
})

test('resume keeps original keys and rows, skips completed batches and checks uncertain batches before retry',async()=>{
  const current={...work(),done:1,status:'outcome_unknown',batches:[{key:'committed',rows:[row(1)]},{key:'uncertain',rows:[row(2)]},{key:'remaining',rows:[row(3)]}]}
  const before=JSON.stringify(current.batches),f=previewFixture(current,[])
  f.context.results=[{applied:1},{rows:[],counts:{}}]
  await f.preview(true)
  assert.equal(JSON.stringify(current.batches),before);assert.equal(current.done,2)
  assert.deepEqual(f.calls.filter(c=>c.operation==='preview').map(c=>c.body.key),['uncertain','remaining'])
  assert.equal(f.calls.some(c=>['job','job-status','apply'].includes(c.operation)),false)
  assert.equal(f.context.previewResults[0].batchIndex,2)
  assert.ok(current.completedSourceKeys.includes('course:2'),'a server-confirmed applied batch must be excluded from a later submission round')
})
test('restoring a saved work with batches rechecks the original checkpoint but never writes automatically',async()=>{
  const current={...work(),status:'paused',batches:[{key:'saved-batch',rows:[row(5)],previewFingerprint:'a'.repeat(64)}]},f=previewFixture(current,[])
  const baseApi=f.context.api;f.context.api=async(operation,body,extra)=>operation==='import-info'?{job:{status:'paused'},batches:[{key:'saved-batch',status:'previewed'}]}:baseApi(operation,body,extra)
  f.context.results=[{rows:[],counts:{}}]
  await f.resume()
  assert.deepEqual(f.calls.filter(call=>call.operation==='preview').map(call=>call.body.key),['saved-batch'])
  assert.equal(f.calls.some(call=>call.operation==='apply'),false)
  assert.equal(current.status,'previewed');assert.equal(current.batches[0].key,'saved-batch');assert.equal(current.previewDirty,false)
})
test('saved preview fingerprints stay local when existing batches are checked again',async()=>{
  const dependency={key:'parent-key',fingerprint:'a'.repeat(64)}
  const current={...work(),batches:[{key:'saved-key',rows:[row(2)],previewFingerprint:'b'.repeat(64),dependencies:[dependency]}]}
  const f=previewFixture(current,[]);f.context.results=[{rows:[],counts:{}}]
  await f.preview(true)
  const request=f.calls.find(call=>call.operation==='preview').body
  assert.deepEqual(Object.keys(request),['key','rows','dependencies'])
  assert.equal(request.dependencies[0].fingerprint,dependency.fingerprint)
  assert.equal(current.batches[0].previewFingerprint,'b'.repeat(64))
  assert.equal(current.previewDirty,false)
})
test('a fingerprint returned by preview can flow through apply and the confirmed checkpoint is counted',async()=>{
  const current=work(),preview=previewFixture(current,[row(8)])
  preview.context.results=[{rows:[],counts:{},batch_fingerprint:'e'.repeat(64)}]
  await preview.preview(false)
  assert.equal(current.batches[0].previewFingerprint,'e'.repeat(64))
  const persisted=structuredClone(current.batches[0]),calls=[],controls={pause:{},'cancel-work':{},mapping:{},'preview-section':{}}
  const context=vm.createContext({work:{type:'import',status:'previewed',previewDirty:false,jobId:current.jobId,done:0,batchCount:1,batches:[persisted],needs:[],submissionRoundNo:1},historyPlan:[],previewResults:[{batchIndex:0,rows:[{kind:'course',status:'added'}]}],generation:1,paused:false,cancelRequested:false,importBatchRequest,send:async()=>({closed:false}),api:async(operation,body)=>{calls.push({operation,body:structuredClone(body)});if(operation==='apply'&&Object.keys(body).some(key=>!['key','rows','dependencies'].includes(key)))throw Object.assign(new Error('Unrecognized key'),{code:'VALIDATION_FAILED'});return{}},save:async()=>{},progress(){},finalizeImport:async()=>{},notice(){},stage(){},$:id=>controls[id]})
  vm.runInContext(outcomeStateScript,context)
  vm.runInContext(applyScript,context);await context.apply()
  assert.equal(calls.filter(call=>call.operation==='apply').length,1)
  assert.equal(Object.hasOwn(calls.find(call=>call.operation==='apply').body,'previewFingerprint'),false)
  assert.equal(persisted.previewFingerprint,'e'.repeat(64))
  assert.deepEqual(Array.from(context.work.appliedBatchKeys),[current.batches[0].key])
  assert.equal(context.work.batchSummaries[current.batches[0].key].course.added,1)
})
test('a failed resume check invalidates the old summary and preserves the uncertain checkpoint',async()=>{
  const current={...work(),status:'outcome_unknown',batches:[{key:'uncertain-key',rows:[row(9)],previewFingerprint:'f'.repeat(64)}]}
  const f=previewFixture(current,[]);f.context.failure=Object.assign(new Error('Unrecognized key'),{code:'VALIDATION_FAILED'})
  await assert.rejects(f.preview(true),e=>e.code==='VALIDATION_FAILED')
  assert.equal(current.previewDirty,true);assert.equal(f.controls.apply.disabled,true);assert.equal(f.controls['preview-section'].hidden,true);assert.equal(f.context.previewResults.length,0)
  assert.equal(current.status,'outcome_unknown');assert.equal(current.jobId,'old-job');assert.equal(current.batches[0].key,'uncertain-key')
  assert.equal(current.previewError.code,'VALIDATION_FAILED')
})
test('PREVIEW_STALE pauses before further writes and preserves the failed key and confirmed checkpoints',async()=>{
  const current={...work(),status:'previewed',done:1,batchCount:3,appliedBatchKeys:['already-saved'],appliedSourceKeys:['course:old'],batches:[{key:'committed-key',rows:[row(1)]},{key:'stale-key',rows:[row(2)]},{key:'later-key',rows:[row(3)]}]}
  const calls=[],controls={pause:{},'cancel-work':{},mapping:{},'preview-section':{hidden:false},apply:{disabled:false}}
  const context=vm.createContext({work:current,previewResults:[{batchIndex:1,rows:[{kind:'course',source_id:'2',status:'updated',before:{},after:{}}]}],generation:1,paused:false,cancelRequested:false,importBatchRequest,send:async()=>({closed:false}),save:async()=>{},progress(){},finalizeImport:async()=>{throw new Error('must not finalize')},notice(){},stage(){},rememberSubmissionRound(row){row.roundSnapshot=true},$:id=>controls[id],api:async(operation,body)=>{calls.push({operation,body:structuredClone(body)});if(operation==='apply')throw Object.assign(new Error('stale'),{code:'PREVIEW_STALE',fields:{'batches.stale-key.preview':['TARGET_VERSION_CHANGED']}});return{}}})
  vm.runInContext(applyScript,context)
  await assert.rejects(context.apply(),error=>error.code==='PREVIEW_STALE')
  assert.equal(current.status,'stale');assert.equal(current.previewDirty,true);assert.equal(current.done,1)
  assert.equal(current.batches[1].key,'stale-key');assert.deepEqual(current.appliedBatchKeys,['already-saved']);assert.equal(current.roundSnapshot,true)
  assert.equal(controls['preview-section'].hidden,true);assert.equal(controls.apply.disabled,true)
  assert.deepEqual(calls.map(call=>call.operation),['job-status','apply','job-status'])
})
test('stale progress remains visibly marked as an error',()=>{
  const elements=new Map(['progress','progress-label','resume','pause','cancel-work','operation-status','operation-title','operation-detail','operation-progress'].map(id=>[id,{dataset:{},hidden:false}]))
  const context=vm.createContext({work:{status:'stale',done:0,batchCount:3,needs:[{}],staleDiagnostics:{'batches.key.preview':['TARGET_VERSION_CHANGED']}},historyPlan:[],show(){},stage(){},staleReasonLabel:()=> 'EduLog 目標資料已更新',renderImportOutcome(){},renderDone(){},$:id=>elements.get(id)})
  vm.runInContext(`${outcomeStateScript}\n${progressScript}\nprogress()`,context)
  assert.equal(elements.get('operation-status').hidden,false)
  assert.equal(elements.get('operation-status').dataset.state,'error')
  assert.match(elements.get('operation-title').textContent,/同步受阻/)
  assert.match(elements.get('operation-detail').textContent,/目前批次尚未提交/)
})
test('resume reads the server checkpoint before re-preview and never applies automatically',async()=>{
  const calls=[],saved=[]
  const current={id:'work-1',type:'import',status:'failed',jobId:'job-1',done:0,batchCount:2,appliedBatchKeys:[],completedSourceKeys:[],batches:[
    {key:'already-applied',rows:[{source_id:'1',record:{kind:'student'}}]},
    {key:'still-pending',rows:[{source_id:'2',record:{kind:'student'}}]},
  ]}
  const context=vm.createContext({work:current,api:async(operation)=>{calls.push(operation);if(operation==='import-info')return{job:{status:'paused'},batches:[{key:'already-applied',status:'applied',classifications:{student:{added:1}}},{key:'still-pending',status:'previewed'}]};throw new Error(`unexpected ${operation}`)},save:async()=>saved.push(structuredClone(current)),preview:async(reuse)=>{calls.push(`preview:${reuse}`);current.status='previewed'},notice(){}})
  vm.runInContext(resumeScript,context)
  await context.resumeImport()
  assert.deepEqual(calls,['import-info','preview:true'])
  assert.equal(current.done,1);assert.deepEqual(Array.from(current.appliedBatchKeys),['already-applied'])
  assert.deepEqual(Array.from(current.completedSourceKeys),['student:1']);assert.deepEqual(JSON.parse(JSON.stringify(current.batchSummaries['already-applied'])),{student:{added:1}})
  assert.equal(calls.some(operation=>operation==='apply'),false);assert.equal(saved.length,1)
})
test('checkpoint mismatch stops recovery before re-preview',async()=>{
  const current={id:'work-1',type:'import',status:'failed',jobId:'job-1',done:1,batchCount:1,appliedBatchKeys:['key'],batches:[{key:'key',rows:[row(1)]}]},calls=[]
  const context=vm.createContext({work:current,api:async()=>({job:{status:'paused'},batches:[{key:'key',status:'previewed'}]}),save:async()=>{},preview:async()=>calls.push('preview'),notice(){}})
  vm.runInContext(resumeScript,context)
  await assert.rejects(context.resumeImport(),error=>error.code==='IMPORT_CHECKPOINT_MISMATCH')
  assert.deepEqual(calls,[]);assert.equal(current.done,1)
})
test('cancelled and completed server jobs refresh checkpoints and never preview again',async()=>{
  for(const status of ['cancelled','complete']){
    const current={...work(),status:'stale',done:0,needs:[]},calls=[]
    const context=vm.createContext({work:current,api:async operation=>{calls.push(operation);return{job:{status},batches:[]}},save:async()=>{},progress(){},renderImportOutcome(){},currentImportIssueCounts:()=>({pending:0,skipped:0}),notice(){},preview:async()=>calls.push('preview')})
    vm.runInContext(resumeScript,context);await context.resumeImport()
    assert.deepEqual(calls,['import-info']);assert.equal(current.status,status)
  }
})
test('an applying server job is paused after checkpoint verification before it is re-previewed',async()=>{
  const current={...work(),status:'outcome_unknown'},calls=[]
  const context=vm.createContext({work:current,api:async(operation,body)=>{calls.push({operation,body});if(operation==='import-info')return{job:{status:'applying'},batches:[{key:'old-key',status:'previewed'}]};return{status:'paused'}},save:async()=>{},preview:async reuse=>{calls.push({operation:`preview:${reuse}`});current.status='previewed'},notice(){}})
  vm.runInContext(resumeScript,context);await context.resumeImport()
  assert.deepEqual(calls.map(call=>call.operation),['import-info','job-status','preview:true'])
  assert.equal(JSON.stringify(calls[1].body),JSON.stringify({status:'paused'}));assert.equal(calls.some(call=>call.operation==='apply'),false)
})
test('legacy server refusal is checked once and reported without changing or recreating the job',async()=>{
  const current={...work(),status:'stale'},calls=[]
  const context=vm.createContext({work:current,api:async operation=>{calls.push(operation);return{job:{status:'paused'},batches:[{key:'old-key',status:'previewed'}]}},save:async()=>{},preview:async reuse=>{calls.push(`preview:${reuse}`);throw Object.assign(new Error('stopped'),{code:'JOB_STOPPED'})},progress(){},renderImportOutcome(){},notice(){}})
  vm.runInContext(resumeScript,context)
  await assert.rejects(context.resumeImport(),error=>error.code==='PAUSED_PREVIEW_UNSUPPORTED')
  assert.deepEqual(calls,['import-info','preview:true','import-info'])
  assert.equal(current.jobId,'old-job');assert.equal(current.batches[0].key,'old-key');assert.equal(current.status,'failed')
})
test('when every batch is confirmed saved, recovery waits for explicit finalization',async()=>{
  const current={...work(),status:'outcome_unknown',done:0,batchCount:1},calls=[]
  const context=vm.createContext({work:current,api:async operation=>{calls.push(operation);return{job:{status:'paused'},batches:[{key:'old-key',status:'applied',applied:1}]}},save:async()=>{},preview:async reuse=>{calls.push(`preview:${reuse}`);current.status='previewed'},progress(){},notice(){},finalizeImport:async()=>calls.push('finalize')})
  vm.runInContext(resumeScript,context);await context.resumeImport()
  assert.deepEqual(calls,['import-info','preview:true']);assert.equal(current.status,'awaiting-finalization');assert.equal(current.done,1)
  assert.equal(calls.includes('finalize'),false)
})
test('apply immediately records the successful batch summary and preserves local fingerprint metadata',async()=>{
  const batch={key:'saved-key',rows:[row(1)],previewFingerprint:'c'.repeat(64),dependencies:[{key:'parent-key',fingerprint:'d'.repeat(64)}]}
  const calls=[],controls={pause:{},'cancel-work':{},mapping:{},'preview-section':{}}
  const context=vm.createContext({work:{type:'import',status:'previewed',previewDirty:false,jobId:'job',done:0,batchCount:1,batches:[batch],needs:[],submissionRoundNo:1},historyPlan:[],previewResults:[{batchIndex:0,rows:[{kind:'student',status:'added'}]}],generation:1,paused:false,cancelRequested:false,importBatchRequest,send:async()=>({closed:false}),api:async(operation,body)=>{calls.push({operation,body:structuredClone(body)});if(['preview','apply'].includes(operation)&&Object.keys(body).some(key=>!['key','rows','dependencies'].includes(key)))throw Object.assign(new Error('Unrecognized key'),{code:'VALIDATION_FAILED'});return{}},save:async()=>{},progress(){},finalizeImport:async()=>{},notice(){},stage(){},$:id=>controls[id]})
  vm.runInContext(outcomeStateScript,context)
  vm.runInContext(applyScript,context);await context.apply()
  assert.deepEqual(calls.filter(call=>call.operation==='apply'),[{operation:'apply',body:{key:'saved-key',rows:batch.rows,dependencies:batch.dependencies}}])
  assert.equal(batch.previewFingerprint,'c'.repeat(64))
  assert.deepEqual(Array.from(context.work.appliedBatchKeys),['saved-key'])
  assert.equal(context.work.batchSummaries['saved-key'].student.added,1)
})
test('current work counts deduplicate report issues and include only confirmed history report targets',()=>{
  const record={enrollment_source_id:'admission-1',source_id:'report-1',date:'2026-08-22'}
  const work={needs:['report ad:report-2 still needs review','enrollment mapping missing'],history:{issues:[{...record,skipped:true}]},snapshot:{records:[{kind:'report',...record,sourceSkipped:true}]},staleReviewPending:[{kind:'history_report',source_id:'admission-1:report:report-2'}],submissionRounds:[{roundNo:1,historySummary:{saved:1,reportIds:['history-target-1']}}],submissionRoundNo:2,appliedBatchKeys:['batch-1'],batches:[{key:'batch-1',rows:[{target_id:'history-target-1',record:{kind:'history_report'}},{target_id:'history-target-2',record:{kind:'history_report'}}]}]}
  const context=vm.createContext({work,historyIdentity,historyPlan:[
    {key:'admission-1:report:report-1',category:'skipped',record},
    {key:'admission-1:report:report-2',category:'needs',record:{...record,source_id:'report-2',date:'2026-08-29'}},
    {key:'system-row',category:'system-excluded',record:{enrollment_source_id:'admission-1',source_id:'closed-day',date:'2026-09-05'}},
  ]})
  vm.runInContext(outcomeStateScript,context)
  assert.deepEqual(JSON.parse(JSON.stringify(context.currentImportIssueCounts())),{pending:2,skipped:1,excluded:1,unfilled:0})
  assert.deepEqual(Array.from(context.confirmedHistoryReportIds()),['history-target-1','history-target-2'])
  assert.equal(context.refreshConfirmedHistorySummary().saved,2)
})

test('malformed legacy batches stop before the API and are never silently normalized during resume',async()=>{
  const current={...work(),done:1,batches:[{key:'committed',rows:[row(1)]},{key:'remaining',rows:[row(1)]}]}
  const original=JSON.stringify(current),f=previewFixture(current,[])
  await assert.rejects(f.preview(true),e=>e.code==='DUPLICATE_SOURCE_IDS')
  assert.equal(current.previewError.code,'DUPLICATE_SOURCE_IDS');assert.equal(JSON.stringify({...current,previewError:undefined}),JSON.stringify({...JSON.parse(original),previewDirty:true,previewError:undefined}));assert.equal(f.calls.length,0)
})
test('an invalid reference is preserved as a blocked row while the valid rows receive a fresh preview',async()=>{
  const current=work(),rows=[row(1),row(2)],f=previewFixture(current,rows)
  const failure=Object.assign(new Error('reference failed'),{code:'INVALID_REFERENCE',fields:{'rows.course.1.lesson_id':['LESSON_COURSE_MISMATCH']}})
  f.context.failure=failure;f.context.results=[{rows:[{kind:'course',source_id:'2',status:'added',before:{},after:{subject:'A'}}],counts:{added:1}}]
  await f.preview(false)
  assert.equal(current.blockedRows.length,1);assert.equal(current.blockedRows[0].source_id,'1')
  assert.deepEqual(current.batches[0].rows.map(item=>item.source_id),['2'])
  assert.equal(current.status,'previewed');assert.equal(current.previewDirty,false)
  assert.equal(f.calls.filter(call=>call.operation==='preview').length,2)
  assert.equal(f.controls.apply.disabled,false)
})
test('history batches carry a fingerprinted dependency on an enrollment batch',async()=>{
  const current=work(),studentId='student-1',enrollmentId='enrollment-1'
  const enrollment={source_id:'301',target_id:enrollmentId,overwrite:[],record:{kind:'enrollment',data:{student_id:studentId,course_id:'course',class_session_id:'session'}}}
  const histories=Array.from({length:52},(_,i)=>({source_id:`history-${i}`,target_id:`history-target-${i}`,overwrite:[],record:{kind:'history_report',data:{enrollment_id:enrollmentId,report_date:'2026-10-04'}}}))
  const rows=[enrollment,...histories],f=previewFixture(current,rows)
  f.context.results=Array.from({length:2},(_,i)=>({rows:[],counts:{},batch_fingerprint:`${String(i+1).repeat(64)}`}))
  await f.preview(false)
  const historyBatches=current.batches.filter(batch=>batch.rows.some(item=>item.record.kind==='history_report'))
  assert.equal(historyBatches.filter(batch=>batch.dependencies?.length===1).length,1)
  assert.ok(historyBatches.find(batch=>batch.dependencies?.length===1).dependencies[0].fingerprint==='1'.repeat(64))
  assert.ok(current.batches[0].rows.some(item=>item.record.kind==='enrollment'))
  assert.equal(f.calls.filter(call=>call.operation==='preview')[1].body.dependencies[0].fingerprint,'1'.repeat(64))
})

function classifiedHistoryFixture(items, overrides={}) {
  const enrollment={kind:'enrollment',source_id:'301',student_source_id:'student-source',sourceStudentName:'測試學生',sourceCourseLabel:'測試課程',data:{external_link:'https://corp.orangeapple.co/dt_admissions/301'}}
  const work={id:'classified-work',type:'import',status:'collected',done:0,previewDirty:false,ids:{},includeInternalNotes:false,history:{paths:[],next:0},snapshot:{sourceOrigin:'https://corp.orangeapple.co',classId:'class-source',records:[enrollment]},...overrides}
  const controls={'include-internal-notes':{checked:false},'enrollment-course-301':{value:'course'},'class-session':{value:'session'},classroom:{value:'room'},'start-301':{value:'2026-01-01'},'status-301':{value:'regular'},'enrollment-301':{value:'enrollment-target'},apply:{disabled:false},'preview-section':{hidden:false}}
  const calls=[],saved=[]
  const context=vm.createContext({work,historyPlan:items,context:{class_sessions:[{id:'session',course_ids:['course'],name:'Class',start_date:'2026-01-01',day_of_week:1,start_time:'10:00',end_time:'12:00'}],courses:[{id:'course',display_name:'Test course'}],enrollments:[{id:'enrollment-target',class_session_id:'old-session'}],permissions:{}},mappingController:{ensureSourceEnrollments:async()=>[],validateRow:()=>true,courseRows:()=>[],studentSelect:()=>({value:'student-target'}),resolveFieldRules:async()=>{}},integrationCapabilities:{enrollment_history_reports:true},generation:1,crypto:{randomUUID:(()=>{let n=0;return()=>`generated-${++n}`})()},$:id=>controls[id],admissionIdentity:()=>({}),idFor:(kind,id)=>`${kind}-${id}`,labels,splitBatches,validateBatches,importBatchRequest,batchBytes:180000,previewResults:[],saveState:'saved',saveFailureWorkId:'',unsavedWorkId:'',refreshHistoryPlan:async()=>{},previewAutoDecisions:async()=>{},save:async()=>{saved.push(structuredClone(work))},saveWorkMetadata:async()=>{},renderNoopSummary(){},renderDifferences(){},stage(){},taskStatus(){},notice(){},api:async(operation,body)=>{calls.push({operation,body:structuredClone(body)});if(operation==='job')return{id:'new-job'};if(operation==='preview')return{rows:[],counts:{},batch_fingerprint:'a'.repeat(64)};return{}}})
  context.edulogUi={t:()=>''}
  context.workspaceInterfaceFailure=workspaceInterfaceFailure
  Object.assign(context,{reviewSaveCoordinator:undefined,prepareStaleReviewBatchRefresh,historyRoutes:new Map(),historyView:{updateStatus(){}}})
  vm.runInContext(`${applyGateScript}\n${prepareScript}\n${staleScript}\n${previewScript}`,context)
  return{context,work,calls,saved,controls,preview:()=>context.preview(false)}
}
const historyItem=(category,key,extra={})=>({key,category,reason:`${category} reason`,record:{kind:'report',enrollment_source_id:'301',source_id:key,date:'2026-10-04'},...extra})
test('preview assembles and submits only valid history categories while keeping exclusions and unknowns out of report rows',async()=>{
  const valid=historyItem('history','history-1',{data:{enrollment_id:'enrollment-target',report_date:'2026-10-04',content:'saved comment'},includedFields:['content']})
  const items=[historyItem('unfilled','unfilled-1'),historyItem('other-admission','other-1'),historyItem('system-excluded','excluded-1'),valid,historyItem('new-unrecognized-category','unknown-1')]
  const f=classifiedHistoryFixture(items);await f.preview()
  const allRows=f.work.batches.flatMap(batch=>batch.rows),historyRows=allRows.filter(row=>row.record.kind==='history_report')
  assert.equal(historyRows.length,1);assert.equal(historyRows[0].source_id,'history-1');assert.equal(historyRows[0].record.data.enrollment_id,'enrollment-target')
  assert.match(f.work.needs.join(' '),/new-unrecognized-category/)
  assert.equal(f.calls.filter(call=>call.operation==='preview').length,1);assert.equal(f.work.previewDirty,false)
})
test('a later submission round omits source reports recorded as already saved',async()=>{
  const saved=historyItem('history','history-saved',{data:{enrollment_id:'enrollment-target',report_date:'2026-10-04',content:'already saved'},includedFields:['content']})
  const pending=historyItem('history','history-pending',{data:{enrollment_id:'enrollment-target',report_date:'2026-10-05',content:'still pending'},includedFields:['content']})
  const f=classifiedHistoryFixture([saved,pending],{continuationMode:true,completedSourceKeys:['history_report:history-saved']})
  await f.preview()
  const historyRows=f.work.batches.flatMap(batch=>batch.rows).filter(row=>row.record.kind==='history_report')
  assert.deepEqual(historyRows.map(row=>row.source_id),['history-pending'])
})
test('a previous admission is made a source enrollment before preview and never added to this class',async()=>{
  const item=historyItem('history','history-previous',{data:{enrollment_id:'enrollment-target',report_date:'2026-10-04',content:'earlier class'},includedFields:['content']})
  const f=classifiedHistoryFixture([item]),order=[]
  f.work.snapshot.records[0].sourcePreviousAdmission=true
  f.context.mappingController.ensureSourceEnrollments=async()=>{order.push('ensure');return []}
  f.controls['enrollment-301'].value='new'
  const failure=await f.preview().then(()=>null,error=>error)
  assert.deepEqual(order,['ensure'])
  const rows=(f.work.batches||[]).flatMap(batch=>batch.rows)
  assert.equal(rows.some(row=>row.record.kind==='enrollment'),false)
  assert.equal(rows.some(row=>row.record.kind==='history_report'),false)
  assert.match([...(f.work.needs||[]),failure?.message||''].join(' '),/原站報名/)
})
test('the next round of a new student carries its source enrollment reports without adding it to this class',async()=>{
  const item=historyItem('history','history-previous',{data:{enrollment_id:'source-enrollment',report_date:'2026-10-04',content:'earlier class'},includedFields:['content']})
  const f=classifiedHistoryFixture([item],{continuationMode:true,completedSourceKeys:['student:student-source']}),order=[]
  f.work.snapshot.records[0].sourcePreviousAdmission=true
  f.context.mappingController.studentSelect=()=>({value:'new'})
  // The round that created the student is done; ensureSourceEnrollments now made the classless enrollment.
  f.context.mappingController.ensureSourceEnrollments=async()=>{order.push('ensure');f.controls['enrollment-301'].value='source-enrollment';f.context.context.enrollments.push({id:'source-enrollment',class_session_id:null});return ['301']}
  f.controls['enrollment-301'].value='new'
  await f.preview()
  assert.deepEqual(order,['ensure'])
  const rows=f.work.batches.flatMap(batch=>batch.rows)
  assert.equal(rows.some(row=>row.record.kind==='enrollment'),false)
  assert.equal(rows.some(row=>row.record.kind==='student'),false,'the student was saved in the earlier round')
  assert.deepEqual(rows.filter(row=>row.record.kind==='history_report').map(row=>row.record.data.enrollment_id),['source-enrollment'])
  assert.doesNotMatch((f.work.needs||[]).join(' '),/原站報名/)
})
test('a finished round starts the next one only when a new student now has a pending source enrollment',async()=>{
  const continueScript=script.slice(script.indexOf('async function continueSourceEnrollments()'),script.indexOf('async function refreshImportCheckpoint()'))
  for(const [pending,expected] of [[[],[]],[['301'],['flow:import','mapping','issues','preview:false','notice']]]){
    const calls=[],context=vm.createContext({work:{snapshot:{records:[]}},activeStages:{import:3},mappingController:{pendingSourceEnrollments:()=>pending},flow:v=>calls.push('flow:'+v),mappingView:async()=>calls.push('mapping'),renderHistoryIssues:()=>calls.push('issues'),preview:async reuse=>calls.push('preview:'+reuse),notice:()=>calls.push('notice')})
    vm.runInContext(continueScript,context);await context.continueSourceEnrollments()
    assert.deepEqual(calls,expected)
    if(pending.length){assert.equal(context.work.continuationMode,true);assert.equal(context.activeStages.import,2)}
  }
})
test('server round metadata is merged with the current local checkpoint instead of replacing it',()=>{
  const roundsScript=script.slice(script.indexOf('function roundImportSummary('),script.indexOf('function renderImportOutcome('))
  const work={jobId:'current-job',submissionRoundNo:2,status:'stale',done:1,batchCount:3,appliedBatchKeys:['local-applied'],batchSummaries:{'local-applied':{course:{added:2}}},submissionRounds:[{roundNo:1,jobId:'old-job',appliedBatchKeys:['old-applied'],batchSummaries:{student:{added:1}}},{roundNo:2,jobId:'current-job',status:'previewed',done:0,batchCount:0,appliedBatchKeys:[],batchSummaries:{}}]}
  const context=vm.createContext({work});vm.runInContext(roundsScript,context)
  const rounds=context.allSubmissionRounds()
  assert.equal(rounds.length,2);assert.equal(rounds[1].status,'stale');assert.equal(rounds[1].done,1)
  assert.deepEqual(rounds[1].appliedBatchKeys,['local-applied']);assert.equal(rounds[1].batchSummaries['local-applied'].course.added,2)
})
test('history rows missing required references fail before preview without replacing saved batches',async()=>{
  const malformed={...row(2),record:{kind:'history_report',data:undefined}},current={...work(),batches:[{key:'saved-batch',rows:[malformed]}],jobId:'saved-job',done:0}
  const f=previewFixture(current,[])
  await assert.rejects(f.preview(true),e=>e.code==='HISTORY_REFERENCE_INVALID')
  assert.equal(current.batches[0].key,'saved-batch');assert.equal(current.jobId,'saved-job');assert.equal(f.calls.length,0)
})

test('stale history decisions update the original unsubmitted row while preserving batch and reconciliation keys',()=>{
 const report={kind:'history_report',source_id:'301',target_id:'history-id',overwrite:['content'],record:{kind:'history_report',enrollment_source_id:'401',data:{content:'old'},historyOverwrite:['content']},history_reconciliation:{key:'reconciliation-key',class_occurrence_id:'old-occurrence',overwrite:['content']}}
 const current=work();current.staleReviewRows=[{batchKey:'old-key',source_id:'301'}];current.batches=[{key:'old-key',rows:[report]}];current.historyBindings=[{historyId:'history-id',itemKey:'301',expectedFields:{content:'old'},occurrence:{id:'old-occurrence'},body:{key:'reconciliation-key',class_occurrence_id:'old-occurrence',overwrite:['content']},status:'pending',atomic:true}]
 const f=previewFixture(current,[]);f.context.teachingFields=['content'];f.context.historyPlan=[{key:'301',category:'bind',data:{content:'teacher-reviewed'},includedFields:['content'],record:{historyOverwrite:['content']},occurrence:{id:'new-occurrence'}}]
 f.context.refreshStaleReviewBatchRows()
 assert.equal(current.batches[0].key,'old-key');assert.equal(current.batches[0].rows[0],report);assert.deepEqual(report.record.data,{content:'teacher-reviewed'});assert.deepEqual(Array.from(report.overwrite),['content']);assert.equal(report.history_reconciliation.key,'reconciliation-key');assert.equal(report.history_reconciliation.class_occurrence_id,'new-occurrence');assert.equal(current.historyBindings[0].body.key,'reconciliation-key');assert.deepEqual(JSON.parse(JSON.stringify(current.historyBindings[0].expectedFields)),{content:'teacher-reviewed'})
})

test('stale decisions cannot rewrite an already submitted batch',()=>{
 const report={kind:'history_report',source_id:'301',target_id:'history-id',record:{kind:'history_report',enrollment_source_id:'401',data:{content:'old'}}},current=work();current.done=1;current.staleReviewRows=[{batchKey:'old-key',source_id:'301'}];current.batches=[{key:'old-key',rows:[report]}];const f=previewFixture(current,[]);f.context.historyPlan=[{key:'301',category:'history',data:{content:'new'},record:{historyOverwrite:[]}}]
 assert.throws(()=>f.context.refreshStaleReviewBatchRows(),error=>error.code==='STALE_SUBMITTED_BATCH_IMMUTABLE');assert.deepEqual(report.record.data,{content:'old'});assert.equal(current.batches[0].key,'old-key')
})
