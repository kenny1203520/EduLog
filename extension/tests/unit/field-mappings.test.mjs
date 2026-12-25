import test from 'node:test'
import assert from 'node:assert/strict'
import { fieldChoicesForCourse, mappedReport } from '../../workspace/import-field-mappings.js'
const m=globalThis.edulogFieldMappings
const select=(key,value,options)=>({key,type:'select',label:key,value,options:options.map(([value,label])=>({value,label,disabled:false}))})
const attendance=()=>select('attendance_status','attended',[['attended','出席'],['away','不出席']])
test('shared semantic equivalence preserves Chinese meanings without overwriting',()=>{
 const f=attendance();assert.equal(m.canonical(f),'present');assert.equal(m.equal(f,{attendance_status:'present'}),true);assert.equal(m.display(f,{attendance_status:'present'}),'出席');assert.equal(m.suggest(f,{attendance_status:'absent'}),'away')
 f.value='';assert.equal(m.equal(f,{attendance_status:'present'}),false)
})
test('global attendance mappings apply across course contexts while lessons stay course-scoped',()=>{
 const field=attendance(),rule={field_key:'attendance_status',source_value:'attended',canonical_value:'present',options_signature:m.signature(field),valid:true}
 const record={data:{},sourceFields:[field],fieldRules:[rule]}
 assert.equal(mappedReport(record,'course-a').data.attendance_status,'present');assert.equal(mappedReport(record,'course-b').data.attendance_status,'present')
 const lesson={key:'lesson_id',type:'select',value:'source-lesson',options:[{value:'source-lesson',label:'Lesson 3',disabled:false}]},scoped={data:{},sourceFields:[lesson],fieldRules:[{field_key:'lesson_id',source_value:'source-lesson',canonical_value:'lesson-a',course_id:'course-a',options_signature:m.signature(lesson),valid:true}]}
 assert.equal(mappedReport(scoped,'course-a',[{id:'lesson-a',course_id:'course-a'}]).data.lesson_id,'lesson-a');assert.equal(mappedReport(scoped,'course-b',[{id:'lesson-a',course_id:'course-a'}]).data.lesson_id,undefined)
})
test('false, zero, empty and verified half stars remain distinct',()=>{
 const complete=select('is_completed','no',[['yes','已完成'],['no','未完成']]);assert.equal(m.canonical(complete),false);assert.equal(m.suggest(complete,{is_completed:false}),'no');assert.equal(m.display(complete,{is_completed:false}),'課程未完成')
 const rating={...select('class_participation','0',[['0','0 星'],['9','4.5 星']]),type:'radio'};assert.equal(m.canonical(rating),0);assert.equal(m.suggest(rating,{class_participation:4.5}),'9');assert.equal(m.suggest({...rating,type:'select'},{class_participation:4.5}),'');assert.equal(m.empty(false),false);assert.equal(m.empty(0),false)
})
test('lesson display includes the real sequence without changing the lesson identity',()=>{
 const m=globalThis.edulogFieldMappings,lesson={id:'lesson-3',course_id:'course-a',sequence:3,title:'跳躍吧！小鳥'}
 assert.equal(m.lessonLabel(lesson),'Lesson 3 · 跳躍吧！小鳥')
 assert.equal(m.lessonLabel({id:'lesson-x',title:'跳躍吧！小鳥'}),'序號未提供 · 跳躍吧！小鳥')
 assert.deepEqual(globalThis.edulogFieldMappingUI.choices({key:'lesson_id'}, {}, [lesson]),[['lesson-3','Lesson 3 · 跳躍吧！小鳥']])
})
test('multiple source options never imply one reverse mapping; stale revisions are not used',()=>{
 const f=select('attendance_status','first',[['first','選項一'],['second','選項二']]),rules=f.options.map(o=>({field_key:f.key,source_value:o.value,canonical_value:'present',options_signature:m.signature(f)}))
 assert.equal(m.canonical(f,rules),'present');assert.equal(m.suggest(f,{attendance_status:'present'},rules),'')
 assert.equal(m.canonical(f,rules.map(r=>({...r,valid:false}))),undefined);assert.equal(m.canonical({...f,options:[...f.options,{value:'new',label:'新選項'}]},rules),undefined)
})
test('import mapping preserves authoritative blanks, false and half stars but blocks unresolved options',()=>{
 const record={data:{content:'',is_completed:true,class_participation:5},sourceFields:[attendance(),select('is_completed','no',[['no','未完成']]),{...select('class_participation','9',[['9','4.5 星']]),type:'radio'}]}
 const result=mappedReport(record,'course');assert.deepEqual(result.needs,[]);assert.equal(result.data.content,'');assert.equal(result.data.is_completed,false);assert.equal(result.data.class_participation,4.5)
 record.sourceFields.push(select('absence_reason','custom',[['custom','未知原因']]));assert.equal(mappedReport(record,'course').needs.length,1)
 record.sourceFields.at(-1).disabled=true;assert.equal(mappedReport(record,'course').needs.length,0)
})
test('manual choices and remembered lessons are limited to the selected course, source value and option signature',()=>{
 const field=select('lesson_id','native1',[['native1','原站教材']]),lesson={id:'edulog1',course_id:'courseA',title:'其他教材'},record={data:{},sourceFields:[field],fieldChoices:{courseId:'courseA',fields:{lesson_id:{value:lesson.id,sourceValue:field.value,signature:m.signature(field)}}}}
 assert.equal(mappedReport(record,'courseA',[lesson]).data.lesson_id,lesson.id);assert.equal(mappedReport(record,'courseB',[lesson]).needs.length,1)
 field.value='changed';assert.equal(mappedReport(record,'courseA',[lesson]).needs.length,1)
})
test('missing course and field choices never count as a matching choice scope',()=>{
 const lesson=select('lesson_id','source-lesson',[['source-lesson','Lesson 1']])
 for(const fieldChoices of [undefined,{fields:{lesson_id:{value:'target-lesson'}}},{courseId:undefined,fields:{lesson_id:{value:'target-lesson'}}}]){
  const record={data:{},sourceFields:[lesson],...(fieldChoices===undefined?{}:{fieldChoices})}
  assert.doesNotThrow(()=>mappedReport(record,undefined))
  assert.ok(mappedReport(record,undefined).needs.length)
  assert.deepEqual(fieldChoicesForCourse(record,undefined),{})
 }
 assert.deepEqual(fieldChoicesForCourse({fieldChoices:{courseId:'course',fields:{lesson_id:{value:'lesson'}}}},'course'),{lesson_id:{value:'lesson'}})
})
test('progress must preserve both endpoints and native option limits',()=>{
 const record={data:{},sourceFields:[select('progress_start','a',[['a','A']]),select('progress_end','b',[['b','B']])]}
 assert.equal(mappedReport(record,'course').data.progress_letter,'A-B');record.sourceFields[1].options[0].label='未知章節';assert.ok(mappedReport(record,'course').needs.length)
})

test('learning status round-trips as a separate class note marker without inferring prose',()=>{
 const value=m.composeClassNotes('on_track','原有內部筆記')
 assert.match(value,/\[corp\.learning_status:on_track\]/)
 assert.deepEqual(m.splitClassNotes(value),{status:'on_track',rawStatus:'能跟上進度',notes:'原有內部筆記',marked:true,invalid:false})
 assert.equal(m.splitClassNotes('學生能跟上進度，這週完成 Lesson 1。').status,null)
 assert.equal(m.splitClassNotes('[corp.learning_status:on_track]\n其他文字\n[/corp.learning_status]').invalid,true)
 assert.equal(m.splitClassNotes(`${value}\n\n${value}`).invalid,true)
 assert.equal(m.composeClassNotes(null,'',''), '')
})

test('lesson stages auto-map only to one lesson with the same sequence in the confirmed course',()=>{
 const record={data:{},sourceLessonLabel:'Lesson 2',sourceFields:[{key:'lesson_id',label:'最新課程階段',type:'stage',value:'lesson:2',options:[{value:'lesson:2',label:'Lesson 2',disabled:false}]}]}
 const lessons=[{id:'a',course_id:'courseA',sequence:1},{id:'b',course_id:'courseA',sequence:2},{id:'other',course_id:'courseB',sequence:2}]
 assert.equal(mappedReport(record,'courseA',lessons).data.lesson_id,'b')
 assert.deepEqual(mappedReport(record,'courseA',lessons).needs,[])
 assert.equal(mappedReport(record,'courseB',lessons).data.lesson_id,'other')
 lessons.push({id:'duplicate',course_id:'courseA',sequence:2})
 assert.ok(mappedReport(record,'courseA',lessons).needs.some(reason=>reason.includes('多個教材候選')))
})

test('mappable only accepts select fields the server can store mappings for', () => {
  assert.equal(m.mappable(attendance()), true)
  assert.equal(m.mappable(select('learning_status', '', [['on_track', '跟得上']])), false)
  assert.equal(m.mappable({ ...attendance(), internal: true }), false)
  assert.equal(m.mappable({ key: 'content', type: 'text' }), false)
})
test('reverse fill matches the source lesson by number, independent of names and option changes',()=>{
 const field=select('lesson_id','',[['11','菁英_Python程式開發班 Lesson 11'],['12','菁英_Python程式開發班 Lesson 12'],['13','菁英_Python程式開發班 Lesson 13']])
 const report={lesson_id:'l12',lesson_name:'第 12 課：海底探險',lesson_sequence:12}
 assert.equal(m.suggest(field,report),'12')
 const renamed={...field,options:[...field.options,{value:'14',label:'新名稱 Lesson 14',disabled:false}].map(o=>({...o,label:o.label.replace('菁英_Python程式開發班','Python 班')}))}
 assert.equal(m.suggest(renamed,report),'12')
 // The server only stores option-list signatures: a JSON array of [value,label,disabled] triples.
 for(const f of [field,renamed,select('progress_start','A',[['A','A']])])assert.ok(JSON.parse(m.signature(f)).every(o=>Array.isArray(o)&&o.length===3&&typeof o[2]==='boolean'))
 // A parsed "Lesson N" stage maps by sequence, so it is never sent to mapping memory.
 assert.equal(m.mappable({key:'lesson_id',type:'stage',value:'lesson:6',options:[{value:'lesson:6',label:'Lesson 6',disabled:false}]}),false)
 assert.equal(m.mappable(field),true)
 assert.equal(m.suggest({...field,options:field.options.slice(0,1)},report),'')
 assert.equal(m.suggest(field,{...report,lesson_sequence:undefined,lesson_name:'x'}),'')
 assert.equal(m.equal({...field,value:'12'},report),true);assert.equal(m.equal({...field,value:'11'},report),false)
})
test('two lessons on one day each fill their own source lesson, and an ambiguous source stays blank',()=>{
 const field=select('lesson_id','',[['11','Python Lesson 11'],['12','Python Lesson 12']])
 const morning={lesson_id:'a',lesson_sequence:11},afternoon={lesson_id:'b',lesson_sequence:12}
 assert.equal(m.suggest(field,morning),'11');assert.equal(m.suggest(field,afternoon),'12')
 assert.equal(m.equal({...field,value:'12'},morning),false);assert.equal(m.equal({...field,value:'12'},afternoon),true)
 const duplicated={...field,options:[...field.options,{value:'99',label:'Copy Lesson 12',disabled:false}]}
 assert.equal(m.suggest(duplicated,afternoon),'');assert.equal(m.suggest(duplicated,morning),'11')
})

test('the staff note keeps its own marker and never leaks into the internal notes',()=>{
 const value=m.composeClassNotes('on_track','內部筆記','','漏填章節')
 assert.ok(value.endsWith('\n\n[corp.typing_error]\n漏填章節\n[/corp.typing_error]'),value)
 const parts=m.splitClassNotes(value)
 assert.deepEqual([parts.status,parts.notes,parts.staffNote,parts.invalid],['on_track','內部筆記','漏填章節',false])
 const only=m.splitClassNotes(m.composeClassNotes(null,'','','漏填章節'))
 assert.deepEqual([only.notes,only.staffNote,only.marked],['','漏填章節',false])
})
