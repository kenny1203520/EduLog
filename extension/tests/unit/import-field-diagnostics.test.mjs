import test from 'node:test'
import assert from 'node:assert/strict'
import { JSDOM } from '../../../app/node_modules/jsdom/lib/api.js'

test('a rejected mapping read shows the server detail in the card instead of only promising diagnostics',async()=>{
 const dom=new JSDOM('<body></body>'),{document}=dom.window
 const { attachImportFields } = await import('../../workspace/import-field-mappings.js')
 const work={},record={source_id:'6478073',sourceFields:[]}
 const failure=Object.assign(new Error('送出的資料未通過驗證。'),{code:'VALIDATION_FAILED',fields:{'items.0.options_signature':['Invalid input']},requestId:'req-1'})
 attachImportFields(document.body,record,{work:()=>work,courseId:()=>'course',resolve:async()=>{throw failure},lessons:()=>[],capable:()=>true})
 document.querySelector('button').click()
 await new Promise(resolve=>setTimeout(resolve,0))
 const status=document.querySelector('[role=status]')
 assert.match(status.textContent,/讀取未完成/)
 const diagnosis=status.querySelector('details pre').textContent
 assert.match(diagnosis,/VALIDATION_FAILED/);assert.match(diagnosis,/items\.0\.options_signature：Invalid input/);assert.match(diagnosis,/req-1/)
 dom.window.close()
})
