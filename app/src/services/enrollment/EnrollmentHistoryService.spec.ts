import { describe, expect, it, vi } from 'vitest'
const post=vi.hoisted(()=>vi.fn())
vi.mock('../api/ApiV1Client',()=>({apiV1Client:{post}}))
import { EnrollmentHistoryService as service } from './EnrollmentHistoryService'
describe('permission-scoped history service',()=>{
 it('uses the named history route and carries the selected enrollment and cursor',async()=>{post.mockResolvedValue({data:{items:[],next_cursor:null}});await service.list({enrollment_id:'enrollment'},'date|id');expect(post).toHaveBeenLastCalledWith('/enrollment-history/list',{enrollment_id:'enrollment',cursor:'date|id',limit:50,unlinked_only:true})})
 it('reads every page of unscheduled reports',async()=>{post.mockResolvedValueOnce({data:{items:[{id:'a'}],next_cursor:'c1'}}).mockResolvedValueOnce({data:{items:[{id:'b'}],next_cursor:null}});const items=await service.listAll({enrollment_id:'enrollment'});expect(items.map(item=>item.id)).toEqual(['a','b']);expect(post).toHaveBeenLastCalledWith('/enrollment-history/list',{enrollment_id:'enrollment',cursor:'c1',limit:50,unlinked_only:true})})
 it('saves edits with the version the teacher saw',async()=>{post.mockResolvedValue({data:{id:'history',version:4}});await service.update({id:'history',version:3} as any,{content:'x'});expect(post).toHaveBeenLastCalledWith('/enrollment-history/update',{history_id:'history',history_version:3,fields:{content:'x'}})})
 it('surfaces authorization failures rather than presenting an empty history',async()=>{post.mockRejectedValue(new Error('PERMISSION_DENIED'));await expect(service.candidates('history')).rejects.toThrow('PERMISSION_DENIED')})
})
