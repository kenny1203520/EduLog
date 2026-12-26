import test from 'node:test'
import assert from 'node:assert/strict'
import '../../shared/field-mappings.js'
import { verifySync, verifySummary } from '../../workspace/sync-verify.js'

const link='https://corp.orangeapple.co/dt_admissions/301/reports/401/edit'
const record=(extra={})=>({kind:'report',enrollment_source_id:'301',source_id:'401',date:'2026-10-04',sourceFields:[],data:{attendance_status:'present',is_completed:false,class_participation:0,content:'本週內容\r\n第二行',contact_notes:''},sourceInternalNotes:'內部紀錄',...extra})
const report=(extra={})=>({id:'r1',source_report_id:'401',attendance_status:'present',is_completed:false,class_participation:0,content:'本週內容\n第二行',contact_notes:'EduLog 原有聯絡',class_notes:'內部紀錄',external_link:link,...extra})
const target={id:'e1',courseId:'c1',name:'學生'}
const run=(rec,rep,{item={},options={includeInternal:true},archive=[],lessons=[]}={})=>verifySync({items:[{key:'k',record:rec,target,category:'history',...item}],
  archives:new Map([['e1',archive]]),routes:new Map([['e1',rep===null?[]:[{id:'o1',occurrence_date:'2026-10-04',can_write:true,report:rep}]]]),lessons,options})[0]
const states=result=>Object.fromEntries(result.fields.map(f=>[f.field,f.state]))

test('a report matching every source value is complete, and an empty source value is not checked',()=>{
  const result=run(record(),report())
  assert.equal(result.status,'complete',JSON.stringify(result));assert.equal('contact_notes' in states(result),false)
})

test('a field the writer silently left out is reported as missing',()=>{
  const result=run(record(),report({class_notes:null}))
  assert.equal(result.status,'missing');assert.equal(states(result).class_notes,'missing')
  const row=result.fields.find(f=>f.field==='class_notes');assert.deepEqual([row.source,row.edulog,row.reason],['內部紀錄',null,'not-written'])
  assert.equal(run(record(),report({content:'別的內容'})).fields.find(f=>f.field==='content').state,'different')
})

test('values the teacher chose to keep or not to import count as kept, not missing',()=>{
  assert.equal(run(record({historyFieldDecisions:{content:'keep'}}),report({content:'別的內容'})).status,'kept')
  assert.equal(run(record(),report({class_notes:null}),{options:{includeInternal:false}}).status,'kept')
  assert.equal(run(record(),report({content:''}),{options:{includeInternal:true,syncFields:{content:false}}}).status,'kept')
})

test('nothing saved anywhere, no EduLog student and no write access are told apart',()=>{
  const none=run(record(),null)
  assert.equal(none.status,'missing');assert.ok(none.fields.every(f=>f.state==='missing'))
  assert.equal(run(record(),report(),{item:{target:{}}}).status,'unverified')
  const locked=verifySync({items:[{key:'k',record:record(),target}],archives:new Map(),routes:new Map([['e1',[{id:'o1',occurrence_date:'2026-10-04',can_write:false,report:report({content:null})}]]]),options:{includeInternal:true}})[0]
  assert.equal(locked.fields.find(f=>f.field==='content').reason,'no-write')
})

test('lesson fields are read from the primary lesson entry, and history-only reports from the archive',()=>{
  const lessons=[{id:'lesson-b',course_id:'c1',sequence:2,title:'Lesson B'}]
  const rec=record({sourceFields:[{key:'lesson_id',label:'課次',type:'stage',value:'lesson:2',options:[]}]})
  const entries=primary=>report({lesson_id:'lesson-a',primary_lesson_entry_id:primary,lesson_entries:[{id:'a',enrollment_id:'e1',course_id:'c1',lesson_id:'lesson-a',is_completed:false},{id:'b',enrollment_id:'e1',course_id:'c1',lesson_id:'lesson-b',is_completed:false}]})
  assert.equal(states(run(rec,entries('b'),{lessons})).lesson_id,'ok')
  assert.equal(states(run(rec,entries('a'),{lessons})).lesson_id,'different')
  const saved=run(record(),null,{archive:[{id:'h',source_report_id:'401',attendance_status:'present',is_completed:false,class_participation:0,content:'本週內容\n第二行',class_notes:'內部紀錄',external_link:link}]})
  assert.equal(saved.status,'complete',JSON.stringify(saved));assert.equal(saved.destination,'history')
  assert.deepEqual(verifySummary([saved,run(record(),null),run(record({historyFieldDecisions:{content:'keep'}}),report({content:'x'}))]),{complete:1,missing:1,kept:1,unverified:0})
})

test('a merged field that still holds the source text counts as complete',()=>{
  const result=run(record(),report({content:'老師觀察\n\n本週內容\n第二行'}))
  assert.equal(states(result).content,'ok');assert.equal(result.status,'complete')
})

test('rows the sync leaves alone on purpose are not reported',()=>{
  for(const category of ['unfilled','other-admission','skipped'])assert.equal(run(record(),null,{item:{category}}),undefined,category)
  assert.equal(run(record({sourceRowType:'system-excluded'}),null,{item:{category:'system-excluded'}}),undefined)
})

test('a report whose source page could not be read is never complete',()=>{
  const result=run(record({sourceReadStatus:'failed'}),report())
  assert.deepEqual([result.status,result.reason],['unverified','source-read'])
})

test('class note parts the source leaves blank may stay in EduLog',()=>{
  const compose=(notes,staff)=>globalThis.edulogFieldMappings.composeClassNotes(null,notes,'',staff)
  const staffOnly=record({sourceInternalNotes:'',sourceStaffNote:'教務備註'})
  assert.equal(states(run(staffOnly,report({class_notes:compose('老師筆記','教務備註')}))).class_notes,'ok')
  assert.equal(states(run(staffOnly,report({class_notes:compose('老師筆記','')}))).class_notes,'different')
})
