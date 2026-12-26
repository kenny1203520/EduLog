import test from 'node:test'
import assert from 'node:assert/strict'
import { carryChoices, combineText, planHistory, bindingStillMatches } from '../../workspace/history-sync.js'
import { mergeClearToken, mergeSignature } from '../../workspace/history-merge.js'
const record=(extra={})=>({kind:'report',enrollment_source_id:'301',source_id:'401',historyKey:'report:401',sourceClassId:'11',date:'2026-10-04',sourceFields:[{key:'content',label:'評語',type:'text',value:''}],data:{is_completed:false,class_participation:0,classroom_behavior:4.5,content:''},...extra})
const target=new Map([['301',{id:'enrollment',courseId:'course',name:'測試學生'}]])
const occurrence={id:'sunday-occurrence',class_session_id:'sunday-session',class_name:'週日班',occurrence_date:'2026-10-04',can_write:true}
const options={dateFrom:'1900-01-01',dateTo:'9999-12-31',sourceClassSessions:new Map([['11','sunday-session']])}
// A complete EduLog report: no blank field, so only real differences are reviewed.
const full=report=>({is_completed:false,class_participation:0,classroom_behavior:4.5,external_link:'https://corp.orangeapple.co/dt_admissions/301/reports/401/edit',...report})
const plan=(records,archive=[],routes=[occurrence],settings=options)=>planHistory(records,target,new Map([['enrollment',archive]]),new Map([['enrollment',routes]]),settings)
test('transfer date routes to the effective Sunday occurrence without enrollment or occurrence writes',()=>{
 const [item]=plan([record()]);assert.equal(item.category,'bind');assert.equal(item.occurrence.class_session_id,'sunday-session');assert.equal(item.data.is_completed,false);assert.equal(item.data.class_participation,0);assert.equal(item.data.classroom_behavior,4.5);assert.equal(item.data.class_session_id,undefined)
 assert.equal(bindingStillMatches(item,{report_version:null}),true);assert.equal(bindingStillMatches(item,{report_version:2}),false)
 assert.equal(plan([record({date:'2026-10-03'})])[0].category,'history')
})
test('rows without a report ID are attendance evidence only, never report payloads',()=>{
 const r=record({source_id:null,historyKey:'evidence:hash',identityUnverified:true})
 const [item]=plan([r]);assert.equal(item.category,'system-excluded');assert.equal(item.attendanceEvidence,true);assert.equal(item.data,undefined);assert.equal(item.issues,undefined)
 const [verified]=plan([record()]);assert.equal(verified.data.identity_status,'verified');assert.equal(verified.data.source_report_id,'401');assert.equal(verified.data.source_key,'report:301:401')
 const [noLink]=plan([record()],[],[occurrence],{...options,syncFields:{external_link:false}});assert.equal(noLink.data.source_report_id,'401','identity does not depend on syncing the edit link to the lesson');assert.equal(noLink.includedFields.includes('external_link'),false)
})
test('same-day reports map to that day occurrences by reportId and lesson time; count mismatches are exceptions',()=>{
 const early={...occurrence,id:'early',start_time:'10:00:00'},late={...occurrence,id:'late',start_time:'14:00:00'}
 const items=plan([record({source_id:'410'}),record({source_id:'409'})],[],[late,early])
 assert.deepEqual(items.map(item=>[item.record.source_id,item.category,item.occurrence?.id]),[['410','bind','late'],['409','bind','early']])
 const mismatch=plan([record({source_id:'410'}),record({source_id:'409'})],[],[early])
 assert.ok(mismatch.every(item=>item.category==='needs'&&item.issues[0].code==='occurrence-mismatch'))
 const taken=plan([record({source_id:'410'})],[],[{...early,report:{id:'other',version:1,source_report_id:'999'}}])
 assert.equal(taken[0].category,'needs');assert.equal(taken[0].issues[0].code,'occurrence-mismatch');assert.match(taken[0].reason,/其他原站報告/)
})
test('class comes from the class page or report page, never from guesses; cross-class reports are exceptions',()=>{
 const [missing]=plan([record({sourceClassId:null})]);assert.equal(missing.category,'needs');assert.equal(missing.issues[0].code,'class')
 const [other]=plan([record({sourceClassId:'99',sourceClassBasis:'report-page'})]);assert.equal(other.category,'history','another class is kept as history, not sent to review');assert.equal(other.occurrence,undefined)
 assert.equal(plan([record({sourceClassId:'99',historyOnly:true})])[0].category,'history')
 assert.equal(plan([record({sourceClassId:null})],[],[])[0].category,'history','no EduLog lesson on that date needs no class decision')
 const [chosen]=plan([record({sourceClassId:null,historyOccurrenceId:occurrence.id})]);assert.equal(chosen.category,'bind')
 const [bound]=plan([record({sourceClassId:null})],[],[{...occurrence,report:{id:'report',version:2,source_report_id:'401',source_synced_version:2,source_synced_fields:{}}}]);assert.equal(bound.category,'bind','an existing reportId binding identifies the lesson by itself')
})
test('the source wins every non-empty difference, even after EduLog edits; unticked fields are kept',()=>{
 const edited=full({id:'report',version:4,source_report_id:'401',source_synced_version:3,source_synced_fields:{content:'old'},content:'EduLog edit'})
 const source=extra=>record({data:{...record().data,content:'new'},...extra})
 const [item]=plan([source()],[],[{...occurrence,report:edited}])
 assert.equal(item.category,'bind');assert.deepEqual(item.conflicts,[]);assert.ok(item.autoOverwrite.includes('content'))
 assert.deepEqual(item.overwrites.find(o=>o.field==='content'),{field:'content',before:'EduLog edit',after:'new',checked:true})
 const [kept]=plan([source({historyFieldDecisions:{content:'keep'}})],[],[{...occurrence,report:edited}])
 assert.equal(kept.includedFields.includes('content'),false);assert.equal((kept.autoOverwrite||[]).includes('content'),false);assert.equal(kept.overwrites.find(o=>o.field==='content').checked,false)
 const [blank]=plan([record({data:{...record().data,content:''}})],[],[{...occurrence,report:edited}])
 assert.equal(blank.includedFields.includes('content'),false,'an empty source value never erases EduLog');assert.equal((blank.overwrites||[]).some(o=>o.field==='content'),false)
})
test('multiple legal occurrences and nonempty content conflicts require explicit choices',()=>{
 const two=[occurrence,{...occurrence,id:'other'}]
 assert.equal(plan([record()],[],two)[0].category,'needs')
 assert.equal(plan([record({historyOnly:true})],[],two)[0].category,'history')
 const conflict={...occurrence,report:full({id:'report',version:3,content:'existing',is_completed:true})}
 const initial=plan([record()],[],[conflict])[0];assert.equal(initial.category,'bind')
 const confirmedRecord=record({historyConflictConfirmed:true,historyConflictSignature:initial.conflictSignature,historyOverwrite:['content']})
 const [confirmed]=plan([confirmedRecord],[],[conflict]);assert.equal(confirmed.category,'bind');assert.deepEqual(confirmed.conflicts,['is_completed']);assert.equal(confirmed.includedFields.includes('content'),false,'an empty source value never erases EduLog');assert.equal(bindingStillMatches(confirmed,{report_version:3}),true)
 const changedTarget=plan([confirmedRecord],[],[{...conflict,report:{...conflict.report,version:4}}])[0];assert.equal(changedTarget.category,'bind');assert.ok(changedTarget.autoOverwrite.includes('is_completed'),'a newer EduLog version is still replaced by the source')
})
test('stale preview fields require a fresh per-field decision and change the comparison signature',()=>{
 const route={...occurrence,report:full({id:'report',version:4,content:'EduLog 現值',is_completed:false})},stale=record({data:{content:'來源內容'},staleReviewFields:['content'],historyFieldDecisions:{},historyOverwrite:[]})
 const [pending]=plan([stale],[],[route]);assert.equal(pending.category,'needs');assert.deepEqual(pending.staleReviewFields,['content']);assert.ok(pending.issues.some(issue=>issue.fieldKey==='content'&&/預覽失效/.test(issue.message)))
 const selected=record({data:{content:'來源內容'},historyFieldDecisions:{content:'source'},historyOverwrite:['content'],staleReviewFields:['content']}),[selectedPlan]=plan([selected],[],[route]),confirmed={...selected,historyConflictConfirmed:true,historyConflictSignature:selectedPlan.conflictSignature}
 assert.equal(plan([confirmed],[],[route])[0].category,'bind')
})
test('an unrecognized learning status holds only the internal notes; an identity conflict holds the report',()=>{
  const [item]=plan([record({historyOnly:true,sourceLearningStatusRaw:'unrecognized marker'})])
  assert.equal(item.category,'history');assert.equal(item.includedFields.includes('class_notes'),false);assert.match(item.pendingMapping[0],/學習狀態/)
  const [identity]=plan([record({historyOnly:true,sourceStudentIdentityConflict:true})])
  assert.equal(identity.category,'needs');assert.equal(identity.issues[0].code,'mapping')
})
test('history-only decisions compare against saved history and confirm with the same current signature',()=>{
 const existing={id:'saved-history',report_date:'2026-10-04',source_admission_id:'301',source_key:'report:401',content:'old text',version:4}
 const [pending]=plan([record({historyOnly:true,data:{content:'new text'}})],[existing]);assert.equal(pending.category,'history');assert.equal(pending.comparisonReport,existing);assert.ok(pending.autoOverwrite.includes('content'))
 const [confirmed]=plan([record({historyOnly:true,data:{content:'new text'},historyConflictConfirmed:true,historyConflictSignature:pending.conflictSignature,historyOverwrite:['content']})],[existing]);assert.equal(confirmed.category,'history');assert.equal(confirmed.data.content,'new text')
})
test('changed linked reports can be reviewed against their existing occurrence without changing the link',()=>{
 const existing={id:'saved-history',report_date:'2026-10-04',source_admission_id:'301',source_key:'report:401',linked_report_id:'report',content:'old text',version:4}
 const linkedOccurrence={...occurrence,report:full({id:'report',version:3,content:'older text'})}
 const [pending]=plan([record({data:{content:'new text'}})],[existing],[linkedOccurrence]);assert.equal(pending.category,'bind');assert.equal(pending.boundExisting,true);assert.equal(pending.occurrence.id,occurrence.id);assert.deepEqual(pending.conflicts,[]);assert.ok(pending.autoOverwrite.includes('content'))
 const [confirmed]=plan([record({data:{content:'new text'},historyConflictConfirmed:true,historyConflictSignature:pending.conflictSignature,historyOverwrite:['content']})],[existing],[linkedOccurrence]);assert.equal(confirmed.category,'bind');assert.equal(confirmed.occurrence.id,occurrence.id)
})
test('a changed already-bound history cannot be saved history-only and must reconcile its original occurrence',()=>{
 const existing={id:'saved-history',report_date:'2026-10-04',source_admission_id:'301',source_key:'report:401',linked_report_id:'report',content:'old history',version:4}
 const linked={...occurrence,report:full({id:'report',version:3,content:'old lesson'})}
 const recordWithChoice=record({historyOnly:true,data:{content:'new text'}})
 const [blocked]=plan([recordWithChoice],[existing],[linked]);assert.equal(blocked.category,'needs');assert.equal(blocked.issues[0].id,'bound-history-reconcile');assert.equal(blocked.comparisonReport.id,'report')
 recordWithChoice.historyOnly=false
 const [review]=plan([recordWithChoice],[existing],[linked]);assert.equal(review.category,'bind');assert.ok(review.autoOverwrite.includes('content'))
})
test('mixed text uses the exact source and chosen EduLog signature for the payload',()=>{
 const report={...occurrence,report:{id:'report',version:3,content:'old\nkeep'}}
 const r=record({data:{content:'keep\nnew'},historyMerge:{content:{signature:JSON.stringify(['keep\nnew','old\nkeep']),text:'old\nkeep\nnew'}},historyConflictConfirmed:true})
 const first=plan([r],[],[report])[0];r.historyConflictSignature=first.conflictSignature
 const [item]=plan([r],[],[report]);assert.equal(item.category,'bind');assert.equal(item.data.content,'old\nkeep\nnew');assert.equal(item.sourceData.content,'keep\nnew')
})
test('mixed empty text blocks history and occurrence payloads until the exact clear result is confirmed',()=>{
 const report={...occurrence,report:full({id:'report',version:3,content:'keep this'})}
 const merge={signature:mergeSignature('', 'keep this'),text:''}
 const pendingRecord=record({data:{content:''},historyMerge:{content:merge},historyFieldDecisions:{content:'mixed'},historyOverwrite:['content']})
 const [pending]=plan([pendingRecord],[],[report]);assert.equal(pending.category,'needs');assert.equal(pending.mergeClearNeeds.includes('content'),true);assert.equal(pending.issues[0].code,'merge-clear')
 pendingRecord.historyMergeClearConfirmed={content:mergeClearToken(merge)}
 const [confirmed]=plan([pendingRecord],[],[report]);assert.equal(confirmed.category,'bind');assert.equal(confirmed.data.content,'')
})
test('unread, changed linked and conflicting duplicate data cannot be silently imported',()=>{
 const [unread]=plan([record({sourceReadStatus:'failed'})]);assert.equal(unread.category,'needs');assert.equal(unread.issues[0].id,'source-read');assert.equal(unread.issues[0].target,'source')
 assert.equal(plan([record(),record()]).length,1)
 assert.equal(plan([record(),record({data:{content:'different'}})])[0].category,'needs')
 const linked={id:'archive',enrollment_id:'enrollment',report_date:'2026-10-04',source_fields:[{key:'content',label:'評語',text:''}],source_admission_id:'301',source_key:'report:401',linked_report_id:'report',is_completed:false,class_participation:0,classroom_behavior:4.5,content:'',external_link:'https://corp.orangeapple.co/dt_admissions/301/reports/401/edit'}
 assert.equal(plan([record()],[linked])[0].category,'needs','unread bound report is not a verified no-op')
 assert.equal(plan([record()],[linked],[{...occurrence,report:{id:'report',is_completed:false,class_participation:0,classroom_behavior:4.5,content:''}}])[0].category,'linked')
 const changedLinked={...occurrence,report:{id:'report',version:3,content:''}}
 const [filled]=plan([record({data:{content:'changed'}})],[linked],[changedLinked])
 assert.equal(filled.category,'bind','a blank EduLog field takes the source value');assert.ok(filled.includedFields.includes('content'));assert.equal(filled.pendingConflicts,undefined)
})

test('matching source and history still expose a changed bound lesson for a fresh decision',()=>{
 const source=record(),[original]=plan([source]),history={...original.data,id:'archive',version:3,linked_report_id:'report'},route={...occurrence,report:full({...source.data,id:'report',version:5,content:'new EduLog text'})}
 const [pending]=plan([source],[history],[route]);assert.equal(pending.category,'bind');assert.equal(pending.comparisonReport,route.report);assert.equal(pending.includedFields.includes('content'),false,'the empty source text keeps the EduLog one')
 source.historyFieldDecisions={content:'keep'};source.historyConflictConfirmed=true;source.historyConflictSignature=plan([source],[history],[route])[0].conflictSignature
 const [reviewed]=plan([source],[history],[route]);assert.equal(reviewed.category,'bind');assert.equal(reviewed.record.historyFieldDecisions.content,'keep');assert.equal(reviewed.record.historyOverwrite?.includes('content')||false,false);assert.equal(reviewed.occurrence.id,route.id)
 assert.equal(plan([record()],[history],[{...route,can_write:false}])[0].category,'needs')
})

test('company history preview compares the mapped enrollment lesson entry, not the report primary projection',()=>{
 const report={...occurrence,id:'shared-occurrence',report:{class_participation:0,classroom_behavior:4.5,content:'本週內容',external_link:'https://corp.orangeapple.co/dt_admissions/301/reports/401/edit',id:'shared-report',version:8,primary_lesson_entry_id:'entry-a',lesson_id:'lesson-a',is_completed:true,progress_letter:'C',lesson_entries:[
  {id:'entry-a',enrollment_id:'enrollment-a',course_id:'course-a',lesson_id:'lesson-a',is_completed:true,progress_letter:'C'},
  {id:'entry-b',enrollment_id:'enrollment',course_id:'course',lesson_id:'lesson-b',is_completed:false,progress_letter:'B'}
 ]}}
 const source=record({historyOccurrenceId:'shared-occurrence',sourceFields:[{key:'lesson_id',label:'課次',type:'stage',value:'lesson:2',options:[]},{key:'content',label:'評語',type:'text',value:'本週內容'}],data:{is_completed:true,progress_letter:'C',content:'本週內容'}})
 const [review]=plan([source],[],[report],{...options,lessons:[{id:'lesson-b',course_id:'course',sequence:2,title:'Lesson B'}]})
 assert.equal(review.category,'bind')
 assert.deepEqual(review.overwrites.map(row=>[row.field,row.before,row.after]),[['lesson_id','lesson-a','lesson-b'],['is_completed',false,true],['progress_letter','B','C']])
 const item=review
 assert.equal(item.category,'bind')
 assert.deepEqual(item.lessonSyncTarget,{enrollment_id:'enrollment',enrollment_name:'測試學生',course_id:'course',lesson_id:'lesson-b',lesson_name:'Lesson B',entry_id:'entry-b',primary:false})
 assert.deepEqual(item.conflicts,[])
 assert.equal(item.comparisonReport.lesson_id,'lesson-b')
})

test('a corrected linked occurrence needs explicit reconfirmation and cannot be rebound to a different source report',()=>{
 const originalSource=record({historyOccurrenceId:occurrence.id,data:{...record().data,lesson_id:'lesson-b',is_completed:false,progress_letter:'B',content:'old text'}})
 const [original]=plan([originalSource],[],[occurrence]);const history={...original.data,id:'saved-history',version:4,linked_report_id:'report'}
 const moved={...occurrence,id:'corrected-occurrence',occurrence_date:'2026-10-11',report:{...original.data,id:'report',version:6,source_report_id:'401',source_synced_version:6,source_synced_fields:{content:'old text'},lesson_entries:[{id:'entry',enrollment_id:'enrollment',course_id:'course',lesson_id:'lesson-b',is_completed:false,progress_letter:'B'}]}}
 const source=record({historyOccurrenceId:'corrected-occurrence',data:{...record().data,lesson_id:'lesson-b',is_completed:false,progress_letter:'B',content:'new text'}})
 const [pending]=plan([source],[history],[moved],{...options,lessons:[{id:'lesson-b',course_id:'course',title:'Lesson B'}]})
 assert.equal(pending.category,'needs')
 assert.equal(pending.issues[0].code,'linked-target-reconfirm')
 assert.equal(pending.occurrence,undefined)
 source.historyOccurrenceConfirmation=pending.targetConfirmationOptions['corrected-occurrence']
 const [confirmed]=plan([source],[history],[moved],{...options,lessons:[{id:'lesson-b',course_id:'course',title:'Lesson B'}]})
 assert.equal(confirmed.category,'bind')
 assert.equal(confirmed.occurrence.id,'corrected-occurrence')
 assert.equal(confirmed.reconfirmedTarget,true)
 const staleTarget={...moved,report:{...moved.report,version:7}}
 assert.equal(plan([source],[history],[staleTarget])[0].issues[0].code,'linked-target-reconfirm','a report version change invalidates the stored target confirmation')
 const other={...moved,id:'different-report-occurrence',report:{...moved.report,id:'different-report',source_report_id:'999'}}
 source.historyOccurrenceId='different-report-occurrence'
 source.historyOccurrenceConfirmation=JSON.stringify({occurrence_id:'different-report-occurrence'})
 assert.equal(plan([source],[history],[moved,other])[0].issues[0].code,'linked-target-reconfirm')
})
test('a remapped enrollment can reconfirm only the original source-bound report',()=>{
 const source=record({data:{lesson_id:'lesson-b',is_completed:false,progress_letter:'B',content:'same'},sourceFields:[{key:'lesson_id',label:'課次',type:'stage',value:'lesson:2',options:[]},{key:'content',label:'評語',type:'text',value:'same'}]})
 const history={id:'saved-history',enrollment_id:'old-enrollment',report_date:'2026-10-04',source_admission_id:'301',source_key:'report:301:401',source_report_id:'401',linked_report_id:'bound-report',version:4,content:'same',is_completed:false,progress_letter:'B'}
 const bound={id:'corrected-occurrence',class_session_id:'sunday-session',class_name:'週日班',occurrence_date:'2026-10-11',can_write:true,report:{id:'bound-report',version:6,source_report_id:'401',source_synced_version:6,source_synced_fields:{content:'same'},primary_lesson_entry_id:'entry-a',lesson_entries:[
  {id:'entry-a',enrollment_id:'other-enrollment',course_id:'other-course',lesson_id:'lesson-a',is_completed:true,progress_letter:'C'},
  {id:'entry-b',enrollment_id:'new-enrollment',course_id:'course',lesson_id:'lesson-b',is_completed:false,progress_letter:'B'}
 ]}}
 const decoy={...bound,id:'decoy-occurrence',report:{...bound.report,id:'decoy-report',source_report_id:'999'}}
 const targets=new Map([['301',{id:'new-enrollment',courseId:'course',name:'測試學生'}]])
 const archives=new Map([['new-enrollment',[history]]]),routes=new Map([['new-enrollment',[bound,decoy]]])
 const settings={...options,lessons:[{id:'lesson-b',course_id:'course',sequence:2,title:'Lesson B'}]}
 const [pending]=planHistory([source],targets,archives,routes,settings)
 assert.equal(pending.category,'needs')
 assert.equal(pending.issues[0].code,'linked-target-reconfirm')
 assert.equal(pending.reconfirmationRequired,true)
 assert.deepEqual(pending.candidates.map(candidate=>candidate.report.id),['bound-report'],'the picker exposes only the report already bound to this source')
 assert.equal(pending.occurrence,undefined)
 source.historyOccurrenceId='corrected-occurrence'
 source.historyOccurrenceConfirmation=pending.targetConfirmationOptions['corrected-occurrence']
 const [confirmed]=planHistory([source],targets,archives,routes,settings)
 assert.equal(confirmed.category,'bind')
 assert.equal(confirmed.occurrence.id,'corrected-occurrence')
 assert.equal(confirmed.occurrence.report.id,'bound-report')
 assert.equal(confirmed.reconfirmedTarget,true)
})
test('a list/editor disagreement holds only that field until it is confirmed',()=>{
 const conflict={key:'content',label:'學習表現',listValue:'舊列表',editValue:'已儲存內容'}
 const [held]=plan([record({sourceFieldConflicts:[conflict]})])
 assert.equal(held.category,'bind');assert.equal(held.includedFields.includes('content'),false);assert.equal(Object.hasOwn(held.data,'content'),false);assert.ok(held.includedFields.includes('class_participation'))
 const [confirmed]=plan([record({sourceFieldConflicts:[conflict],sourceConflictAcknowledged:true})])
 assert.equal(confirmed.category,'bind');assert.equal(confirmed.data.content,'')
})
test('two sources for one occurrence require review unless one is saved as history only',()=>{
 assert.ok(plan([record(),record({source_id:'402',historyKey:'report:402'})]).every(i=>i.category==='needs'))
 const one=plan([record(),record({source_id:'402',historyKey:'report:402',historyOnly:true})]);assert.equal(one[0].category,'bind');assert.equal(one[1].category,'history')
})
test('internal notes are separately selected and unknown fields never enter history payloads',()=>{
 const [item]=plan([record({data:{password:'blocked'},sourceInternalNotes:'private',sourceFields:[{key:'password',label:'Password',value:'blocked'},{key:'class_notes',label:'內部',value:'private',internal:true}]})]);assert.equal(item.data.password,undefined);assert.equal(item.data.class_notes,undefined);assert.deepEqual(item.data.source_fields,[])
})
test('remembered course context can inspect a report before its enrollment is confirmed, without making a write payload',()=>{
 const unconfirmed=new Map([['301',{id:null,courseId:'course',name:'測試學生',eligible:false}]]),[item]=planHistory([record()],unconfirmed,new Map(),new Map(),options)
 assert.equal(item.category,'needs');assert.match(item.reason,/課程與教材可先核對/);assert.equal(item.data,undefined);assert.equal(item.target.courseId,'course')
})
test('a report with a conflicting source student identity remains review-only',()=>{
 const [item]=plan([record({sourceStudentIdentityConflict:true})]);assert.equal(item.category,'needs');assert.match(item.reason,/學生身份與來源報名不同/);assert.equal(item.occurrence,undefined)
})

test('placeholder and unverified previous-enrollment rows are categorized without teacher-action issues or payloads',()=>{
 const [unfilled,other]=plan([
  record({sourceRowType:'unfilled',sourceLookupReportId:'6422189',data:{},sourceFields:[]}),
  record({sourceRowType:'other-admission',sourceRowReason:'前一報名學生無法確認',enrollment_source_id:'200'})
 ])
 assert.equal(unfilled.category,'unfilled');assert.equal(unfilled.issues,undefined);assert.equal(unfilled.data,undefined)
 assert.equal(other.category,'other-admission');assert.equal(other.issues,undefined);assert.equal(other.data,undefined)
})

test('verified previous-admission rows route through their original enrollment while holidays and range exclusions stay grouped',()=>{
 const admissions=new Map([['301',{id:'current',courseId:'course',name:'目前學生'}],['200',{id:'previous',courseId:'older-course',name:'目前學生'}]])
 const [previous,holiday,outside]=planHistory([
  record({enrollment_source_id:'200',historyKey:'report:200:401',sourceRowType:'previous-admission',sourceAdmissionContextVerified:true,sourceCourseCode:'dt-python'}),
  record({source_id:'402',historyKey:'report:402',sourceRowType:'system-excluded',sourceRowReason:'休假日，沒有教學資料'}),
  record({source_id:'403',historyKey:'report:403',date:'1800-01-01'})
 ],admissions,new Map([['previous',[]]]),new Map([['previous',[occurrence]]]),options)
 assert.equal(previous.category,'bind');assert.equal(previous.target.id,'previous')
 assert.equal(holiday.category,'system-excluded');assert.equal(holiday.data,undefined);assert.equal(outside.category,'system-excluded');assert.equal(outside.data,undefined)
})

test('sync field preferences exclude payload and raw source text; report exceptions override saved defaults',()=>{
 const source={...record({sourceFields:[{key:'content',label:'評語',type:'text',value:'來源文字'}],data:{content:'來源文字',attendance_status:'present',is_completed:false}})}
 const [excluded]=plan([source],[],[occurrence],{...options,syncFields:{content:false,attendance_status:true,is_completed:true}})
 assert.equal(excluded.data.content,undefined);assert.equal(excluded.data.source_fields.some(f=>f.key==='content'),false);assert.equal(excluded.data.attendance_status,'present');assert.equal(excluded.includedFields.includes('content'),false)
 const [override]=plan([{...source,syncFieldOverrides:{content:true}}],[],[occurrence],{...options,syncFields:{content:false,attendance_status:true,is_completed:true}})
 assert.equal(override.data.content,'來源文字');assert.equal(override.includedFields.includes('content'),true)
 const [none]=plan([{...source,syncFieldOverrides:{content:false,attendance_status:false,is_completed:false,progress_letter:false,lesson_id:false,absence_reason:false,class_participation:false,classroom_behavior:false,contact_notes:false,class_notes:false,external_link:false}}],[],[occurrence],{...options,syncFields:Object.fromEntries(['content','attendance_status','is_completed','progress_letter','lesson_id','absence_reason','class_participation','classroom_behavior','contact_notes','class_notes','external_link'].map(k=>[k,false]))})
 assert.equal(none.category,'system-excluded');assert.match(none.reason,/未選取任何可同步欄位/)
})
test('the source report link fills a blank EduLog link and is reviewed only when EduLog already holds a different one',()=>{
 const link='https://corp.orangeapple.co/dt_admissions/301/reports/401/edit'
 const [blank]=plan([record()],[],[{...occurrence,report:{id:'report',version:1,external_link:null,is_completed:false,class_participation:0,classroom_behavior:4.5}}])
 assert.equal(blank.category,'bind');assert.equal(blank.data.external_link,link);assert.equal(blank.conflicts.includes('external_link'),false)
 const [same]=plan([record()],[],[{...occurrence,report:{id:'report',version:1,external_link:link,is_completed:false,class_participation:0,classroom_behavior:4.5}}])
 assert.equal(same.conflicts.includes('external_link'),false)
 const [other]=plan([record()],[],[{...occurrence,report:{id:'report',version:1,external_link:'https://example.test/own-report',is_completed:false,class_participation:0,classroom_behavior:4.5}}])
 assert.equal(other.category,'bind');assert.ok(other.autoOverwrite.includes('external_link'));assert.ok(other.overwrites.some(row=>row.field==='external_link'&&row.before==='https://example.test/own-report'))
})

test('EduLog blanks and pending attendance take the source without a review',()=>{
 const [item]=plan([record({data:{...record().data,content:'今天完成迷宮',attendance_status:'present'}})],[],[{...occurrence,report:full({id:'report',version:2,content:'',attendance_status:'pending'})}])
 assert.equal(item.category,'bind');assert.equal(item.pendingConflicts,undefined)
 assert.ok(item.includedFields.includes('content'));assert.ok(item.autoOverwrite.includes('attendance_status'))
})
test('a differing field and a blank one of the same report are both written',()=>{
 const [item]=plan([record({data:{...record().data,is_completed:true,content:'今天完成迷宮'}})],[],[{...occurrence,report:full({id:'report',version:2,content:null,is_completed:false})}])
 assert.equal(item.category,'bind');assert.equal(item.pendingConflicts,undefined)
 assert.ok(item.includedFields.includes('content'));assert.ok(item.autoOverwrite.includes('is_completed'))
})
test('re-sync writes the source over EduLog edits and fills blanks',()=>{
 const synced=full({id:'report',version:4,source_report_id:'401',source_synced_version:3,source_synced_fields:{content:'old'},content:'EduLog edit',contact_notes:null})
 const [item]=plan([record({data:{...record().data,content:'old',contact_notes:'請家長協助複習'}})],[],[{...occurrence,report:synced}])
 assert.equal(item.category,'bind');assert.ok(item.includedFields.includes('contact_notes'));assert.ok(item.autoOverwrite.includes('content'));assert.deepEqual(item.conflicts,[])
})
test('a field the last sync left out is written like any other difference',()=>{
 const synced=full({id:'report',version:3,source_report_id:'401',source_synced_version:3,source_synced_fields:{content:'old'},content:'old',is_completed:false})
 const [item]=plan([record({data:{...record().data,content:'new',is_completed:true}})],[],[{...occurrence,report:synced}])
 assert.ok(item.autoOverwrite.includes('content'));assert.ok(item.autoOverwrite.includes('is_completed'))
})

test('a lesson the EduLog course lacks holds the lesson, completion and progress; the rest is written',()=>{
 const source=record({sourceFields:[{key:'lesson_id',label:'課程／教材',type:'stage',value:'lesson:11',options:[{value:'lesson:11',label:'Lesson 11'}]},{key:'content',label:'評語',type:'text',value:'今天完成迷宮'}],data:{is_completed:true,progress_letter:'B-D',class_participation:4,classroom_behavior:3.5,content:'今天完成迷宮',contact_notes:'請複習'}})
 const [item]=plan([source],[],[occurrence],{...options,lessons:[{id:'l10',course_id:'course',sequence:10}]})
 assert.equal(item.category,'bind')
 for(const field of ['lesson_id','is_completed','progress_letter'])assert.equal(item.includedFields.includes(field),false,field)
 for(const field of ['content','contact_notes','class_participation','classroom_behavior'])assert.ok(item.includedFields.includes(field),field)
 assert.ok(item.pendingMapping.some(message=>message.includes('序號 11')))
})

test('unticking a lesson or attendance locks the fields that only follow it',()=>{
  const report={...occurrence,report:{id:'report',version:1,lesson_id:'lesson-a',primary_lesson_entry_id:'entry-a',is_completed:false,progress_letter:'B',attendance_status:'absent',absence_reason:'sick',lesson_entries:[{id:'entry-a',enrollment_id:'enrollment',course_id:'course',lesson_id:'lesson-a',is_completed:false,progress_letter:'B'},{id:'entry-b',enrollment_id:'enrollment',course_id:'course',lesson_id:'lesson-b',is_completed:false,progress_letter:'A'}]}}
  const source=record({sourceFields:[{key:'lesson_id',label:'課次',type:'stage',value:'lesson:2',options:[]}],data:{is_completed:true,progress_letter:'C',attendance_status:'present'},historyFieldDecisions:{lesson_id:'keep',attendance_status:'keep'}})
  const [item]=plan([source],[],[report],{...options,lessons:[{id:'lesson-b',course_id:'course',sequence:2,title:'Lesson B'}]})
  const row=field=>item.overwrites.find(entry=>entry.field===field)
  assert.equal(row('lesson_id').checked,false);assert.equal(row('lesson_id').locked,undefined)
  for(const field of ['is_completed','progress_letter'])assert.deepEqual([row(field).checked,row(field).locked],[false,true],field)
  assert.equal(row('attendance_status').checked,false);assert.equal(item.includedFields.includes('is_completed'),false)
})

test('a source lesson EduLog lacks lists the progress it will clear, locked to the lesson choice',()=>{
  const report={...occurrence,report:{id:'report',version:1,lesson_id:'lesson-a',primary_lesson_entry_id:'entry-a',lesson_entries:[{id:'entry-a',enrollment_id:'enrollment',course_id:'course',lesson_id:'lesson-a',is_completed:true,progress_letter:'B'}]}}
  const settings={...options,lessons:[{id:'lesson-b',course_id:'course',sequence:2,title:'Lesson B'}]}
  const source=decisions=>record({sourceFields:[{key:'lesson_id',label:'課次',type:'stage',value:'lesson:2',options:[]}],data:{content:'x'},historyFieldDecisions:decisions})
  const rows=item=>item.overwrites.filter(row=>row.field!=='content').map(row=>[row.field,row.before,row.after,row.checked,Boolean(row.locked)])
  const [item]=plan([source({})],[],[report],settings)
  assert.deepEqual(rows(item),[['lesson_id','lesson-a','lesson-b',true,false],['is_completed',true,null,true,true],['progress_letter','B',null,true,true]])
  const [kept]=plan([source({lesson_id:'keep'})],[],[report],settings)
  assert.deepEqual(rows(kept).map(row=>row.slice(3)),[[false,false],[false,true],[false,true]])
})

test('the source internal record is written to class notes, and only when internal records are imported',()=>{
  const source=record({sourceInternalNotes:'約14:30到教室\n第一課飛簷走壁',sourceLearningStatus:'on_track'})
  const [item]=plan([source],[],[occurrence],{...options,includeInternal:true})
  assert.ok(item.includedFields.includes('class_notes'),JSON.stringify(item.includedFields))
  assert.match(item.data.class_notes,/^\[corp\.learning_status:on_track\][\s\S]*約14:30到教室\n第一課飛簷走壁$/)
  const [off]=plan([source],[],[occurrence],{...options,includeInternal:false})
  assert.equal(off.includedFields.includes('class_notes'),false)
  const [unticked]=plan([{...source,syncFieldOverrides:{class_notes:false}}],[],[occurrence],{...options,includeInternal:true})
  assert.equal(unticked.includedFields.includes('class_notes'),false)
})

test('a report already synced without its internal record gets it on the next sync, and a differing note is listed',()=>{
  const report=notes=>({...occurrence,report:full({id:'report',version:2,source_report_id:'401',source_synced_version:2,content:'本週內容',contact_notes:'聯絡',class_notes:notes})})
  const source=record({data:{...record().data,content:'本週內容',contact_notes:'聯絡'},sourceInternalNotes:'原站紀錄'})
  const [blank]=plan([source],[],[report(null)],{...options,includeInternal:true})
  assert.equal(blank.category,'bind');assert.ok(blank.includedFields.includes('class_notes'))
  const [differs]=plan([source],[],[report('老師自己的筆記')],{...options,includeInternal:true})
  assert.ok(differs.overwrites.some(row=>row.field==='class_notes'&&row.checked&&row.before==='老師自己的筆記'),JSON.stringify(differs.overwrites))
})

test('a report holding only an internal record is still written',()=>{
  const source=record({sourceFields:[],data:{},sourceInternalNotes:'只有內部紀錄'})
  const [item]=plan([source],[],[occurrence],{...options,includeInternal:true})
  assert.notEqual(item.category,'system-excluded',item.reason);assert.ok(item.includedFields.includes('class_notes'))
})

test('an open text field can be merged: the teacher text is written and both originals stay on offer',()=>{
  const report={...occurrence,report:full({id:'report',version:2,content:'老師觀察'})}
  const source=data=>record({data:{...record().data,content:'原站表現'},...data})
  const merge={signature:mergeSignature('原站表現','老師觀察'),text:'老師觀察\n原站表現',edited:true,lines:[]}
  const [item]=plan([source({historyFieldDecisions:{content:'mixed'},historyMerge:{content:merge}})],[],[report])
  const row=item.overwrites.find(r=>r.field==='content')
  assert.deepEqual([row.before,row.after,row.merged,row.checked],['老師觀察','原站表現','老師觀察\n原站表現',true])
  assert.equal(item.data.content,'老師觀察\n原站表現');assert.ok(item.includedFields.includes('content'))
})

test('EduLog text that already holds the whole source value is kept unless the source is chosen',()=>{
  const report={...occurrence,report:full({id:'report',version:2,content:'老師觀察\n\n原站表現'})}
  const source=data=>record({data:{...record().data,content:'原站表現'},...data})
  const [item]=plan([source({})],[],[report])
  const row=item.overwrites.find(r=>r.field==='content')
  assert.deepEqual([row.checked,row.contained],[false,true]);assert.equal(item.includedFields.includes('content'),false)
  const [picked]=plan([source({historyFieldDecisions:{content:'source'}})],[],[report])
  assert.equal(picked.overwrites.find(r=>r.field==='content').checked,true);assert.ok(picked.includedFields.includes('content'))
  const [part]=plan([source({data:{...record().data,content:'原站'}})],[],[report])
  assert.equal(part.overwrites.find(r=>r.field==='content').checked,true,'a fragment of a line is not the whole value')
})

test('merging class notes keeps one marker block and writes what was offered',()=>{
  const report={...occurrence,report:full({id:'report',version:2,class_notes:'老師筆記'})}
  const source=data=>record({sourceInternalNotes:'約14:30到教室',sourceLearningStatus:'on_track',sourceStaffNote:'未簽到',...data})
  const settings={...options,includeInternal:true}
  const [before]=plan([source({})],[],[report],settings)
  const row=before.overwrites.find(r=>r.field==='class_notes'),text=combineText('class_notes',row.before,row.after)
  assert.equal(text.match(/\[corp\.learning_status:/g).length,1)
  assert.match(text,/老師筆記\n\n約14:30到教室\n\n\[corp\.typing_error\]\n未簽到/)
  const merge={signature:mergeSignature(row.after,row.before),text,edited:true,lines:[]}
  const [after]=plan([source({historyFieldDecisions:{class_notes:'mixed'},historyMerge:{class_notes:merge}})],[],[report],settings)
  assert.equal(after.data.class_notes,text);assert.equal(after.overwrites.find(r=>r.field==='class_notes').merged,text)
})

test('another course holding the primary entry is added to, never listed as cleared',()=>{
  const report={...occurrence,report:{id:'report',version:1,lesson_id:'other-lesson',primary_lesson_entry_id:'entry-x',lesson_entries:[{id:'entry-x',enrollment_id:'other-enrollment',course_id:'other-course',lesson_id:'other-lesson',is_completed:true,progress_letter:'C'}]}}
  const settings={...options,lessons:[{id:'lesson-b',course_id:'course',sequence:2,title:'Lesson B'}]}
  const [item]=plan([record({sourceFields:[{key:'lesson_id',label:'課次',type:'stage',value:'lesson:2',options:[]}],data:{content:'x'}})],[],[report],settings)
  assert.deepEqual(item.overwrites.filter(row=>row.locked),[])
})

const compose=(status,notes,staff)=>globalThis.edulogFieldMappings.composeClassNotes(status,notes,'',staff)
const boundTo=fields=>({...occurrence,report:full({id:'report',version:1,content:'',...fields})})
const internal=extra=>plan([record(extra)],[],[boundTo({class_notes:compose('on_track','老師筆記','舊教務備註')})],{...options,includeInternal:true})[0]

test('a part of the class note the source leaves blank keeps the EduLog one',()=>{
  assert.equal(internal({sourceStaffNote:'新教務備註'}).data.class_notes,compose('on_track','老師筆記','新教務備註'))
  assert.equal(internal({sourceInternalNotes:'原站紀錄'}).data.class_notes,compose('on_track','原站紀錄','舊教務備註'))
})

test('combining class notes keeps both staff notes',()=>{
  const merged=combineText('class_notes',compose(null,'甲','舊教務備註'),compose(null,'乙','新教務備註'))
  assert.equal(merged,compose(null,'甲\n\n乙','舊教務備註\n\n新教務備註'))
})

test('a merge made before EduLog changed keeps EduLog and can still be overruled',()=>{
  const source=decisions=>record({sourceFields:[{key:'content',label:'評語',type:'text',value:'原站'}],data:{content:'原站'},
    historyFieldDecisions:decisions,historyMerge:{content:{signature:mergeSignature('原站','舊內容'),text:'舊內容\n\n原站'}}})
  const [item]=plan([source({content:'mixed'})],[],[boundTo({content:'別人剛改的內容'})])
  assert.equal(item.includedFields.includes('content'),false)
  const row=item.overwrites.find(entry=>entry.field==='content')
  assert.deepEqual([row.checked,Boolean(row.locked),row.outdated],[false,false,true])
})

test('reading again keeps the choices made on the same reports',()=>{
  const before=[record({historyFieldDecisions:{content:'keep'},historyOnly:true})]
  const after=[record(),record({source_id:'402'})]
  carryChoices(before,after)
  assert.deepEqual([after[0].historyFieldDecisions,after[0].historyOnly,after[1].historyFieldDecisions],[{content:'keep'},true,undefined])
})
