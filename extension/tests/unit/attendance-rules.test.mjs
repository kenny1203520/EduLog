import test from 'node:test'
import assert from 'node:assert/strict'
import { AUTO_ABSENT_REASON, isOverridableAttendance, planAutoAttendance, writableAttendance, sourceAttendanceStatus, attendanceChange, overwritesTeacherValue } from '../../workspace/attendance-rules.js'
import { planHistory } from '../../workspace/history-sync.js'

const record=(data)=>({kind:'report',enrollment_source_id:'301',source_id:'401',historyKey:'report:401',sourceClassId:'11',date:'2026-10-04',sourceFields:[],data})
const target=new Map([['301',{id:'enrollment',courseId:'course',name:'學生'}]])
const options={dateFrom:'1900-01-01',dateTo:'9999-12-31',sourceClassSessions:new Map([['11','session']]),syncFields:{}}
const occurrenceWith=report=>({id:'occ',class_session_id:'session',class_name:'班',occurrence_date:'2026-10-04',can_write:true,report})
const plan=(data,report)=>planHistory([record(data)],target,new Map([['enrollment',[]]]),new Map([['enrollment',[occurrenceWith(report)]]]),options)[0]

test('pending and automatic absences are overridable; teacher-entered attendance is not',()=>{
  assert.equal(isOverridableAttendance({attendance_status:'pending'}),true)
  assert.equal(isOverridableAttendance({attendance_status:'absent',absence_reason:AUTO_ABSENT_REASON}),true)
  assert.equal(isOverridableAttendance({attendance_status:'absent',absence_reason:'生病'}),false)
  assert.equal(isOverridableAttendance({attendance_status:'present'}),false)
})

test('source attendance replaces a pending EduLog report without a conflict',()=>{
  const item=plan({attendance_status:'present'},{id:'r',version:2,attendance_status:'pending',absence_reason:null})
  assert.equal(item.category,'bind');assert.deepEqual(item.conflicts,[]);assert.ok(item.autoOverwrite.includes('attendance_status'))
})

test('a student back on the source roster replaces the automatic absence and clears its reason',()=>{
  const item=plan({attendance_status:'present'},{id:'r',version:2,attendance_status:'absent',absence_reason:AUTO_ABSENT_REASON})
  assert.equal(item.category,'bind');assert.equal(item.data.absence_reason,'');assert.ok(item.autoOverwrite.includes('absence_reason'))
  const absent=plan({attendance_status:'absent',absence_reason:'請假'},{id:'r',version:2,attendance_status:'absent',absence_reason:AUTO_ABSENT_REASON})
  assert.equal(absent.category,'bind');assert.equal(absent.data.absence_reason,'請假')
})

test('the source status replaces a teacher-entered one, including back to pending, unless unticked',()=>{
  const teacher={id:'r',version:2,attendance_status:'absent',absence_reason:'生病'}
  const item=plan({attendance_status:'present'},teacher)
  assert.equal(item.category,'bind');assert.ok(item.autoOverwrite.includes('attendance_status'));assert.equal(item.data.absence_reason,'')
  const back=plan({attendance_status:'pending'},{id:'r',version:2,attendance_status:'present'})
  assert.ok(back.autoOverwrite.includes('attendance_status'));assert.equal(back.data.attendance_status,'pending')
  const kept=planHistory([{...record({attendance_status:'present'}),historyFieldDecisions:{attendance_status:'keep'}}],target,new Map([['enrollment',[]]]),new Map([['enrollment',[occurrenceWith(teacher)]]]),options)[0]
  assert.equal(kept.includedFields.includes('attendance_status'),false);assert.equal(kept.includedFields.includes('absence_reason'),false)
})

test('auto attendance days come from a complete grid; a day with an unmapped student is partial',()=>{
  const sessionRoster={
    '2026-10-10':{'301':{state:'in-class',report_id:'1'},'302':{state:'not-in-class'},'303':{state:'holiday'}},
    '2026-10-17':{'301':{state:'in-class',report_id:'2'},'304':{state:'in-class',report_id:'3'}},
    '2026-10-24':{'301':{state:'not-in-class'}},
  }
  const targets=new Map([['301',{id:'e1'}],['302',{id:'e2'}],['303',{id:'e3'}],['305',{id:null,isNew:true}]])
  const {days,skipped}=planAutoAttendance({sessionRoster,rosterComplete:true,targets,sourceStatus:()=> 'present'})
  assert.deepEqual(days,[{date:'2026-10-10',keep:[{enrollment_id:'e1',source_status:'present'}],skip_enrollment_ids:['e3']},{date:'2026-10-17',keep:[{enrollment_id:'e1',source_status:'present'}],skip_enrollment_ids:[],partial:true}])
  assert.deepEqual(skipped.map(s=>[s.date,s.reason]),[['2026-10-17','unmapped'],['2026-10-24','no-class']])
  assert.deepEqual(planAutoAttendance({sessionRoster,rosterComplete:false,targets}).days,[])
})

test('a partial day keeps source attendance but never an inferred absence',()=>{
  const items=[{action:'present',date:'2026-10-17',can_write:true},{action:'absent',date:'2026-10-17',can_write:true},{action:'absent',date:'2026-10-10',can_write:true},{action:'present',date:'2026-10-10',can_write:false}]
  const kept=writableAttendance(items,[{date:'2026-10-10'},{date:'2026-10-17',partial:true}])
  assert.deepEqual(kept.map(item=>[item.action,item.date]),[['present','2026-10-17'],['absent','2026-10-10']])
})

test('a not-yet-taken source status counts only for lessons up to today',()=>{
  assert.equal(sourceAttendanceStatus('present','2026-10-17','2026-10-10'),'present')
  assert.equal(sourceAttendanceStatus('absent','2026-10-03','2026-10-10'),'absent')
  assert.equal(sourceAttendanceStatus('pending','2026-10-10','2026-10-10'),'pending')
  assert.equal(sourceAttendanceStatus('pending','2026-10-17','2026-10-10'),null)
  assert.equal(sourceAttendanceStatus(undefined,'2026-10-03','2026-10-10'),null)
})

test('each automatic attendance change shows the EduLog value and the source value',()=>{
  assert.deepEqual(attendanceChange({action:'present',attendance_status:'absent',absence_reason:'病假'}),{before:'不出席（病假）',after:'出席',why:'原站'})
  assert.deepEqual(attendanceChange({action:'present',attendance_status:null}),{before:'待點名',after:'出席',why:'原站'})
  assert.deepEqual(attendanceChange({action:'source_absent',attendance_status:'present'}),{before:'出席',after:'不出席',why:'原站'})
  assert.deepEqual(attendanceChange({action:'pending',attendance_status:'present'}),{before:'出席',after:'待點名',why:'原站尚未點名'})
  assert.deepEqual(attendanceChange({action:'absent'}),{before:'待點名',after:'不出席',why:AUTO_ABSENT_REASON})
  assert.deepEqual(attendanceChange({action:'restore'}),{before:'自動不出席',after:'待點名',why:'原站名單已有此學生'})
})

test('only a change to a value a person entered needs confirmation before writing',()=>{
  for(const action of ['present','source_absent','pending'])assert.equal(overwritesTeacherValue({action,attendance_status:action==='present'?'absent':'present'}),true,action)
  assert.equal(overwritesTeacherValue({action:'present',attendance_status:'pending'}),false)
  assert.equal(overwritesTeacherValue({action:'present',attendance_status:null}),false)
  assert.equal(overwritesTeacherValue({action:'present',attendance_status:'absent',absence_reason:AUTO_ABSENT_REASON}),false)
  assert.equal(overwritesTeacherValue({action:'absent',attendance_status:null}),false)
  assert.equal(overwritesTeacherValue({action:'restore',attendance_status:'absent',absence_reason:AUTO_ABSENT_REASON}),false)
})
