import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import { ApiError, mapDatabaseError } from '../../http/errors.js'
import { setAuditContext } from '../../http/context.js'
import { envelope, wrap } from './domainAccess.js'

const candidates = z.array(z.object({
  id: z.string(),
  name: z.string(),
  enrollments: z.array(z.object({
    id: z.string(),
    status: z.string().nullable(),
    course_id: z.string().nullable(),
    course_name: z.string().nullable(),
    class_session_id: z.string().nullable(),
    class_session_name: z.string().nullable(),
    classroom_name: z.string().nullable(),
    koding_admission_id: z.string().nullable(),
  })),
  koding_accounts: z.array(z.object({ id: z.string(), username: z.string() })),
}))

// The RPC lists only students whose credentials the caller may read, so a
// caller without any such grant gets an empty list rather than 403.
async function comparisonCandidates(req: Request, res: Response) {
  if (!req.db || !req.user) throw new ApiError(401, 'AUTH_REQUIRED', 'Authentication is required')
  setAuditContext(req, { domain: 'teaching', resource: 'student-credentials', action: 'list', permission: 'teaching.student_credentials.read' })
  const result = await req.db.rpc('koding_comparison_candidates')
  if (result.error) throw mapDatabaseError(result.error)
  // Unknown keys are stripped, so only the fields above ever leave the API.
  const parsed = candidates.safeParse(result.data ?? [])
  if (!parsed.success) throw new ApiError(500, 'INTERNAL_ERROR', 'An unexpected error occurred')
  return res.json(envelope(req, parsed.data, { total: parsed.data.length }))
}

export function createKodingRouter() {
  const router = Router()
  router.get('/koding/comparison-candidates', wrap(comparisonCandidates))
  return router
}
