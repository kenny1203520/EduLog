import { z } from 'zod'
import { genericOperationsOf, resources, resourceSchemas } from '../routes/rest/resources.js'
import { enrollmentBodySchema, enrollmentCreateSchema, enrollmentHistoryInput, enrollmentHistoryOperations, enrollmentHistoryUpdateInput } from '../routes/rest/enrollmentRouter.js'
import { occurrenceBodySchema, occurrenceGenerationSchema } from '../routes/rest/occurrenceRouter.js'
import { reportCreateSchema, reportUpdateSchema, reportCollaborationSchema } from '../routes/rest/reportRouter.js'
import { sessionSchema } from '../routes/rest/sessionRouter.js'
import { suspensionCreateSchema, suspensionUpdateSchema } from '../routes/rest/suspensionRouter.js'
import { holidayCreateSchema, holidayUpdateSchema } from '../routes/rest/holidayRouter.js'
import { teacherAssignmentCreateSchema } from '../routes/rest/teacherAssignmentRouter.js'
import { conflictBody, transferBody, repairBody, cancelBody } from '../routes/rest/transferRouter.js'
import { permissionForResource } from '../auth/authorization.js'
import { installationBody, pairStartBody, pairClaimBody, pairApproveBody, connectionNameBody } from '../routes/extension/extensionIntegrationRouter.js'
import { importBatch, importJob, pendingPush, sourceMapping, jobStatus, catalogQuery, catalogResolve, memoryConfirmation, fieldMappingResolve, fieldMappingConfirm, classSyncStatusQuery } from '../routes/extension/extensionWorkspaceRouter.js'

const errorResponses = {
  '400': { $ref: '#/components/responses/BadRequest' },
  '401': { $ref: '#/components/responses/Unauthorized' },
  '403': { $ref: '#/components/responses/Forbidden' },
  '404': { $ref: '#/components/responses/NotFound' },
  '409': { $ref: '#/components/responses/Conflict' },
  '413': { $ref: '#/components/responses/PayloadTooLarge' },
  '422': { $ref: '#/components/responses/UnprocessableEntity' },
  '429': { $ref: '#/components/responses/RateLimited' },
  '500': { $ref: '#/components/responses/InternalError' },
}

function fieldSchema(field: string) {
  if (field === 'is_system') return { type: 'boolean', const: false, description: 'Compatibility input only; system roles cannot be created or modified' }
  if (field === 'source_origin') return { type: ['string', 'null'], enum: ['https://corp.orangeapple.co', null], description: 'Read-only origin of an imported source report' }
  if (field === 'source_admission_id' || field === 'source_report_id') return { type: ['string', 'null'], pattern: '^[0-9]+$', description: 'Read-only numeric identifier of the imported source report' }
  if (field.endsWith('_id') || field === 'id') return { type: 'string', format: 'uuid' }
  if (['course_ids', 'teacher_ids', 'classroom_ids', 'class_session_ids'].includes(field)) return { type: 'array', items: { type: 'string', format: 'uuid' } }
  if (['teacher_attendance', 'editor_settings', 'ai_settings', 'tutorial_state', 'content_document', 'notes_document', 'bio_document', 'contact_notes_document', 'class_notes_document', 'description_document', 'template_document', 'snapshot'].includes(field)) return { type: 'object' }
  if (field.endsWith('_date') || field.endsWith('_at') || field === 'birthday') return { type: 'string', format: field.endsWith('_at') ? 'date-time' : 'date' }
  if (['is_completed', 'active', 'enabled', 'is_hidden', 'is_conducted'].includes(field)) return { type: 'boolean' }
  if (['sequence', 'lesson_number', 'capacity', 'sort_order', 'version', 'day_of_week', 'day_of_month'].includes(field)) return { type: 'integer' }
  return { type: 'string' }
}

function runtimeSchema(def: typeof resources[keyof typeof resources], action: 'create' | 'update') {
  const schema = resourceSchemas[def.route]?.[action === 'create' ? 'createSchema' : 'updateSchema']
  if (!schema) return { type: 'object', properties: {}, additionalProperties: false }
  const document = z.toJSONSchema(schema) as Record<string, unknown>
  // OpenAPI 3.1 accepts the JSON Schema vocabulary but does not need the
  // dialect marker repeated on every request schema.
  delete document.$schema
  return document
}

function mutationSchema(def: typeof resources[keyof typeof resources], action: 'create' | 'update') {
  const document = runtimeSchema(def, action) as { properties?: Record<string, unknown>; additionalProperties?: unknown }
  const properties = { ...(document.properties ?? {}) }
  if (['students', 'student-contacts'].includes(def.route) && properties.email) {
    properties.email = {
      ...(properties.email as Record<string, unknown>),
      description: 'Valid email or null. Surrounding whitespace is trimmed; a blank string is normalized to null to clear the email. Omit the field on PATCH to preserve the current value.',
    }
  }
  if (properties.external_link && typeof properties.external_link === 'object') {
    properties.external_link = {
      ...(properties.external_link as Record<string, unknown>),
      description: 'Valid URI or null. An empty string is normalized to null to clear the link.',
    }
  }
  if (def.compatibilityFields?.includes('is_system')) {
    properties.is_system = { type: 'boolean', const: false, description: 'Compatibility input only; system roles cannot be created or modified' }
  }
  return { ...document, type: 'object', properties, additionalProperties: false }
}

function runtimeDocument(schema: z.ZodType) {
  const document = z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>
  delete document.$schema
  return document
}

export function buildOpenApi() {
  const paths: Record<string, unknown> = {
    '/api/auth/login': { post: { operationId: 'login', requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/LoginRequest' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/refresh': { post: { operationId: 'refresh', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/logout': { post: { operationId: 'logout', responses: { '204': { description: 'Session cleared' }, ...errorResponses } } },
    '/api/auth/csrf': { get: { operationId: 'csrfToken', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me': { get: { operationId: 'me', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/email': { post: { operationId: 'changeAccountEmail', security: [{ cookieAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/EmailChangeRequest' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/password': { post: { operationId: 'changeAccountPassword', security: [{ cookieAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/PasswordChangeRequest' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/capabilities': { get: { operationId: 'authCapabilities', summary: 'Available authentication methods and discovery status', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/provider-admin': { get: { operationId: 'listLoginProviders', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, post: { operationId: 'createLoginProviderDraft', security: [{ cookieAuth: [] }], responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/provider-admin/{identifier}': { parameters: [{ name: 'identifier', in: 'path', required: true, schema: { type: 'string' } }], get: { operationId: 'getLoginProvider', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, patch: { operationId: 'updateLoginProvider', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, delete: { operationId: 'deleteLoginProvider', security: [{ cookieAuth: [] }], responses: { '204': { description: 'Deleted' }, ...errorResponses } } },
    '/api/auth/provider-admin/{identifier}/usage': { parameters: [{ name: 'identifier', in: 'path', required: true, schema: { type: 'string' } }], get: { operationId: 'getLoginProviderUsage', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/session/otp': { post: { operationId: 'requestSignInOtp', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/session/otp/verify': { post: { operationId: 'verifySignInOtp', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/session/sso': { post: { operationId: 'startSamlSignIn', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/session/callback': { get: { operationId: 'completePasswordlessSignIn', responses: { '303': { description: 'Authentication continuation redirect' }, ...errorResponses } } },
    '/api/auth/sso/saml/metadata': { get: { operationId: 'readSamlMetadata', responses: { '200': { description: 'SAML metadata XML' }, ...errorResponses } } },
    '/api/auth/sso/saml/acs': { post: { operationId: 'processSamlAssertion', responses: { '303': { description: 'Authentication continuation redirect' }, ...errorResponses } } },
    '/api/auth/session/passkey/options': { post: { operationId: 'getPasskeyAuthenticationOptions', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/session/passkey/verify': { post: { operationId: 'verifyPasskeyAuthentication', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/factors': { get: { operationId: 'listMyMfaFactors', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, post: { operationId: 'enrollMfaFactor', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/factors/{id}': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], patch: { operationId: 'renameMfaFactor', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, delete: { operationId: 'removeMfaFactor', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/factors/{id}/challenge': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], post: { operationId: 'challengeMfaFactor', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/factors/{id}/verify': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], post: { operationId: 'verifyMfaFactor', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/recovery-codes': { get: { operationId: 'readRecoveryCodeStatus', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, post: { operationId: 'generateRecoveryCodes', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, delete: { operationId: 'removeRecoveryCodes', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/recovery-codes/regenerate': { post: { operationId: 'regenerateRecoveryCodes', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/recovery-codes/verify': { post: { operationId: 'verifyRecoveryCode', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/mfa/passkey/verify': { post: { operationId: 'verifyMfaWithPasskey', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/passkeys': { get: { operationId: 'listMyPasskeys', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/passkeys/{id}': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], patch: { operationId: 'renamePasskey', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, delete: { operationId: 'removePasskey', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/passkeys/registration/options': { post: { operationId: 'getPasskeyRegistrationOptions', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/passkeys/registration/verify': { post: { operationId: 'verifyPasskeyRegistration', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/outbound/clients': { get: { operationId: 'listOAuthApplications', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }, post: { operationId: 'registerOAuthApplication', security: [{ cookieAuth: [] }], responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/outbound/clients/{id}': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], delete: { operationId: 'removeOAuthApplication', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/outbound/authorizations/{id}': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], get: { operationId: 'getOAuthConsentDetails', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/outbound/authorizations/{id}/consent': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], post: { operationId: 'decideOAuthConsent', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/outbound/grants': { get: { operationId: 'listMyOAuthGrants', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/outbound/grants/{id}': { parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }], delete: { operationId: 'revokeMyOAuthGrant', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/providers': { get: { operationId: 'oauthProviders', summary: 'OAuth providers enabled in GoTrue', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/identities': { get: { operationId: 'listAccountIdentities', security: [{ cookieAuth: [] }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/identities/link': { post: { operationId: 'linkAccountIdentity', security: [{ cookieAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['provider'], properties: { provider: { type: 'string' } }, additionalProperties: false } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/me/identities/{id}/unlink': { post: { operationId: 'unlinkAccountIdentity', security: [{ cookieAuth: [] }], parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['current_password'], properties: { current_password: { type: 'string', format: 'password' } }, additionalProperties: false } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/auth/identities/callback': { get: { operationId: 'accountIdentityCallback', security: [{ cookieAuth: [] }], responses: { '303': { description: 'Return to account security' }, ...errorResponses } } },
    '/api/auth/oauth/{provider}': { get: { operationId: 'oauthStart', summary: 'Redirect to the provider (PKCE); unknown or disabled providers return to /login?error=oauth', parameters: [{ name: 'provider', in: 'path', required: true, schema: { type: 'string', pattern: '^[a-z][a-z0-9_]{1,40}$' } }], responses: { '303': { description: 'Redirect to GoTrue authorize' } } } },
    '/api/auth/bridge/callback': {
      get: { operationId: 'oauthBridgeCallbackGet', summary: 'Validate and forward a provider GET callback to GoTrue', security: [], parameters: [{ name: 'state', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'code', in: 'query', required: false, schema: { type: 'string' } }, { name: 'error', in: 'query', required: false, schema: { type: 'string' } }, { name: 'oauth_token', in: 'query', required: false, schema: { type: 'string' } }, { name: 'oauth_verifier', in: 'query', required: false, schema: { type: 'string' } }, { name: 'denied', in: 'query', required: false, schema: { type: 'string' } }], responses: { '303': { description: 'Redirect to the EduLog PKCE callback' }, ...errorResponses } },
      post: { operationId: 'oauthBridgeCallbackPost', summary: 'Validate and forward a provider form_post callback to GoTrue', security: [], requestBody: { required: true, content: { 'application/x-www-form-urlencoded': { schema: { type: 'object', additionalProperties: { type: 'string' } } } } }, responses: { '303': { description: 'Redirect to the EduLog PKCE callback' }, ...errorResponses } },
    },
    '/api/auth/oauth/callback': { get: { operationId: 'oauthCallback', summary: 'Exchange the PKCE code, set the session cookies and redirect into the app', parameters: [{ name: 'code', in: 'query', required: false, schema: { type: 'string' } }], responses: { '303': { description: 'Redirect to /dashboard, /account-pending or /login?error=oauth' } } } },
    '/api/auth/confirm': { get: { operationId: 'confirmEmailLink', summary: 'Consume an invite, recovery, email-change or sign-up link from an email', parameters: [{ name: 'token_hash', in: 'query', required: true, schema: { type: 'string' } }, { name: 'type', in: 'query', required: true, schema: { type: 'string', enum: ['invite', 'recovery', 'email_change', 'signup', 'email'] } }], responses: { '303': { description: 'Redirect into the app' } } } },
    '/api/auth/recover': { post: { operationId: 'requestPasswordRecovery', summary: 'Mail a password-reset link; always 204', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: { type: 'string', format: 'email' } } } } } }, responses: { '204': { description: 'Accepted' }, ...errorResponses } } },
    '/api/auth/set-password': { post: { operationId: 'setAccountPassword', summary: 'Set a password after an invite or reset link (needs the short-lived setup cookie)', security: [{ cookieAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, required: ['new_password', 'confirm_password'], properties: { new_password: { type: 'string', minLength: 8 }, confirm_password: { type: 'string', minLength: 8 } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
    '/api/users/search': { get: { operationId: 'users_search', security: [{ cookieAuth: [] }], 'x-permission': 'system.users.list', parameters: [{ name: 'query', in: 'query', required: true, schema: { type: 'string', minLength: 1, maxLength: 200 } }, { name: 'only_unlinked', in: 'query', required: false, schema: { type: 'boolean' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } },
  }
  const extensionId = { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }
  const extensionOrigin = { name: 'Origin', in: 'header', required: true, schema: { type: 'string', pattern: '^chrome-extension://[a-p]{32}$' } }
  const extensionResponse = { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses }
  const extensionBody = (schema: z.ZodType) => ({ required: true, content: { 'application/json': { schema: runtimeDocument(schema) } } })
  paths['/api/extension/pair-requests'] = { post: { operationId: 'extensionPairStart', parameters: [extensionOrigin], requestBody: extensionBody(pairStartBody), description: 'Installation metadata is optional for older clients; supply all five metadata fields together. A random installation UUID identifies a browser profile, not a physical device.', responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/extension/pair-requests/{id}/claim'] = { post: { operationId: 'extensionPairClaim', parameters: [extensionId, extensionOrigin], requestBody: extensionBody(pairClaimBody), description: 'Atomically claims an approved request and replaces prior authorizations for the same user, extension origin and known installation. Plaintext token is returned once.', responses: extensionResponse } }
  paths['/api/extension/pair-requests/{id}/approval'] = { get: { operationId: 'extensionPairApproval', security: [{ cookieAuth: [] }], parameters: [extensionId], description: 'Includes approval status and claimed token ID so the UI can wait for claim. Approved and claimed requests are restricted to their approving user.', responses: extensionResponse } }
  paths['/api/extension/pair-requests/{id}/approve'] = { post: { operationId: 'extensionPairApprove', security: [{ cookieAuth: [] }], parameters: [extensionId], description: 'Requires the six-digit confirmation code shown by the extension. A wrong code revokes the request; the extension must start a new one.', requestBody: extensionBody(pairApproveBody), responses: extensionResponse } }
  paths['/api/extension/tokens'] = { get: { operationId: 'extensionConnections', security: [{ cookieAuth: [] }], description: 'Current user active authorizations with installation label, browser/OS, connection ID and timestamps; no token hashes.', responses: extensionResponse } }
  paths['/api/extension/tokens/{id}'] = {
    patch: { operationId: 'extensionConnectionRename', security: [{ cookieAuth: [] }], parameters: [extensionId], requestBody: extensionBody(connectionNameBody), responses: extensionResponse },
    delete: { operationId: 'extensionConnectionRevoke', security: [{ cookieAuth: [] }], parameters: [extensionId], responses: extensionResponse },
  }
  paths['/api/extension/v1/me'] = { get: { operationId: 'extensionIdentity', security: [{ extensionToken: [] }], description: 'Returns user_id, token_id, connection metadata, settings_url, integration_limits and migration-aware capabilities. Adapter readiness is checked separately by the extension.', responses: extensionResponse } }
  paths['/api/extension/v1/installation'] = { patch: { operationId: 'extensionBindInstallation', security: [{ extensionToken: [] }], requestBody: extensionBody(installationBody), description: 'Adopts only the authenticated legacy token into this installation. Unknown legacy tokens from other browsers are preserved.', responses: extensionResponse } }
  const workspaceSecurity = [{ extensionToken: [] }]
  const workspaceOffset = { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 100000, default: 0 } }
  paths['/api/extension/v1/catalog'] = { get: { operationId: 'extensionCatalog', security: workspaceSecurity, parameters: Object.entries(catalogQuery.shape).map(([name, schema]) => ({name,in:'query',required:name==='resource',schema:z.toJSONSchema(schema)})), description:'Scoped, permission-filtered cursor pages of at most 50 candidates. Includes safe relationship context and optimistic target versions.', responses: extensionResponse } }
  paths['/api/extension/v1/catalog/resolve'] = { post: { operationId: 'extensionCatalogResolve', security: workspaceSecurity, requestBody: extensionBody(catalogResolve), description:'Resolve up to 50 references of each type. Canonical source_origin/source_kind/source_id/target_id, validity, revision, exact link identities and class-scoped confirmed rules. Cross-class label matches are suggestions.', responses: extensionResponse } }
  paths['/api/extension/v1/catalog/confirm'] = { post: { operationId: 'extensionMappingConfirm', security: workspaceSecurity, requestBody: extensionBody(memoryConfirmation), description:'Atomically confirm, edit or clear up to 50 explicit memories. Requires current target versions and expected memory revisions; no target creation or relationship mutation. Bound to the token user and instance.', responses: extensionResponse } }
  paths['/api/extension/v1/field-mappings/resolve'] = { post: { operationId: 'extensionFieldMappingsResolve', security: workspaceSecurity, requestBody: extensionBody(fieldMappingResolve), description:'Resolve up to 50 field references for the credential user and course scope. Stale option signatures are returned with valid=false for explicit revision-aware replacement or clearing. Separate from identity memories.', responses: extensionResponse } }
  paths['/api/extension/v1/field-mappings/confirm'] = { post: { operationId: 'extensionFieldMappingsConfirm', security: workspaceSecurity, requestBody: extensionBody(fieldMappingConfirm), description:'Atomically confirm, edit or clear up to 50 option semantics with expected_revision. Course/lesson authorization and canonical value validation run in the trusted RPC. No automatic inverse relation or identity merge.', responses: extensionResponse } }
  paths['/api/extension/v1/context'] = { get: { operationId: 'extensionWorkspaceContext', security: workspaceSecurity, parameters: [workspaceOffset], description: 'Permission-filtered destination catalogs, durable source links and creation permissions. Pages contain at most 100 rows per catalog. No contact or credential fields.', responses: extensionResponse } }
  paths['/api/extension/v1/reports'] = { get: { operationId: 'extensionWorkspaceReports', security: workspaceSecurity, parameters: [workspaceOffset, { name: 'id', in: 'query', schema: { type: 'string', format: 'uuid' } }], description: 'Readable reports with versions and reportMissingFlags completeness. is_completed describes lesson completion, not report completeness.', responses: extensionResponse } }
  paths['/api/extension/v1/source-links'] = { post: { operationId: 'extensionSourceMapping', security: workspaceSecurity, requestBody: extensionBody(sourceMapping), responses: extensionResponse } }
  paths['/api/extension/v1/imports'] = { post: { operationId: 'extensionImportJob', security: workspaceSecurity, requestBody: extensionBody(importJob), responses: extensionResponse } }
  paths['/api/extension/v1/imports/{id}'] = { patch: { operationId: 'extensionImportStatus', security: workspaceSecurity, parameters: [extensionId], requestBody: extensionBody(jobStatus), responses: extensionResponse } }
  for (const action of ['preview', 'apply']) paths[`/api/extension/v1/imports/{id}/${action}`] = { post: { operationId: `extensionImport${action === 'preview' ? 'Preview' : 'Apply'}`, security: workspaceSecurity, parameters: [extensionId], requestBody: extensionBody(importBatch), description: 'At most 50 rows. Default keep-target conflicts; overwrite lists require explicit user selection. Apply requires the exact previewed payload and current target versions. Batch identity is idempotent. No source payload is stored.', responses: extensionResponse } }
  paths['/api/extension/v1/work'] = { get: { operationId: 'extensionWorkspaceHistory', security: workspaceSecurity, description: 'Current-user job and pending push metadata; browser resume payload is held separately in trusted IndexedDB.', responses: extensionResponse } }
  paths['/api/extension/v1/class-sync-status'] = { post: { operationId: 'extensionClassSyncStatus', security: workspaceSecurity, requestBody: extensionBody(classSyncStatusQuery), description: 'Last completed import time per source class (up to 100 ids), for classrooms the credential user can read, including imports run by other users. Returns only the time and whether the caller ran it.', responses: extensionResponse } }
  paths['/api/extension/v1/report-pushes'] = { post: { operationId: 'extensionPendingPush', security: workspaceSecurity, requestBody: extensionBody(pendingPush), description: 'Idempotent pending_confirmation audit only. Does not update external_link/pushed_at or submit a source form. No confirmation endpoint exists until verified adapter success evidence is supported.', responses: extensionResponse } }
  for (const path of ['/api/extension/pair-requests/{id}/approval', '/api/extension/pair-requests/{id}/approve', '/api/extension/tokens', '/api/extension/tokens/{id}']) {
    for (const operation of Object.values(paths[path] as Record<string, Record<string, unknown>>)) operation['x-self-service'] = true
  }
  for (const def of Object.values(resources)) {
    const collection = `/api/${def.route}`
    const item = `${collection}/{id}`
    const operations = genericOperationsOf(def)
    const name = def.route.replaceAll('-', '_')
    const base = { security: [{ cookieAuth: [] }], ...(def.selfAuthorization ? { 'x-authorization-model': 'owner-identity' } : {}), responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }
    const collectionPath: Record<string, unknown> = {}
    const permission = (action: 'create' | 'read' | 'update' | 'delete' | 'list') => def.selfAuthorization ? undefined : permissionForResource(def, action)
    const filterableFields = def.filterable ?? []
    const queryParameters = [{ $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }, { name: 'sort', in: 'query', schema: { type: 'string', enum: def.sortable.flatMap((field) => [field, `-${field}`]), default: def.sortable[0] } }, { $ref: '#/components/parameters/Search' }, { $ref: '#/components/parameters/Filters' }, { $ref: '#/components/parameters/Or' }, ...(filterableFields.includes('status') ? [{ $ref: '#/components/parameters/Status' }] : []), ...['teaching_id', 'course_id', 'classroom_id', 'class_session_id', 'class_occurrence_id', 'lesson_id', 'student_id', 'teacher_id', 'instructor_id', 'user_id', 'enrollment_id', 'occurrence_report_id', 'entity_type', 'entity_id', 'entity_ids', 'template_type', 'scope_type', 'scope_entity_id'].filter((field) => filterableFields.includes(field)).map((field) => ({ $ref: `#/components/parameters/${field}` }))]
    if (operations.has('list')) collectionPath.get = { ...base, operationId: `${name}_list`, ...(permission('list') ? { 'x-permission': permission('list') } : {}), 'x-readable-fields': def.listFields ?? def.fields, 'x-sortable-fields': def.sortable, 'x-searchable-fields': def.searchable, parameters: queryParameters }
    if (operations.has('create')) collectionPath.post = { ...base, operationId: `${name}_create`, ...(permission('create') ? { 'x-permission': permission('create') } : {}), 'x-writable-fields': def.writable, 'x-compatibility-fields': def.compatibilityFields ?? [], 'x-request-schema-source': 'resource-registry', parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: mutationSchema(def, 'create') } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }
    if (Object.keys(collectionPath).length) paths[collection] = collectionPath
    const itemPath: Record<string, unknown> = {}
    if (operations.has('read')) itemPath.get = { ...base, operationId: `${name}_get`, ...(permission('read') ? { 'x-permission': permission('read') } : {}), 'x-readable-fields': def.itemFields ?? def.fields, parameters: [{ $ref: '#/components/parameters/ResourceId' }] }
    if (operations.has('update')) itemPath.patch = { ...base, operationId: `${name}_update`, ...(permission('update') ? { 'x-permission': permission('update') } : {}), 'x-writable-fields': def.writable, 'x-compatibility-fields': def.compatibilityFields ?? [], 'x-request-schema-source': 'resource-registry', parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: mutationSchema(def, 'update') } } } }
    if (operations.has('delete')) itemPath.delete = { ...base, operationId: `${name}_delete`, ...(permission('delete') ? { 'x-permission': permission('delete') } : {}), 'x-writable-fields': [], parameters: [{ $ref: '#/components/parameters/ResourceId' }, { $ref: '#/components/parameters/IdempotencyKey' }] }
    if (Object.keys(itemPath).length) paths[item] = itemPath
  }
  paths['/api/students/{id}/report-reference-history'] = {
    get: {
      operationId: 'student_report_reference_history', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list',
      parameters: [
        { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        ...['course_id', 'exclude_report_id', 'report_id'].map(name => ({ name, in: 'query', schema: { type: 'string', format: 'uuid' } })),
        { name: 'search', in: 'query', schema: { type: 'string', maxLength: 200 } },
        { name: 'sort', in: 'query', schema: { type: 'string', enum: ['occurrence_date', '-occurrence_date'], default: '-occurrence_date' } },
        { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
        { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 1000000, default: 0 } },
      ],
      responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
  }
  paths['/api/students/{id}/credentials'] = {
    get: {
      operationId: 'students_get_sensitive_credentials',
      summary: 'Read student credentials through the separately authorized sensitive-data route',
      security: [{ cookieAuth: [] }],
      'x-permission': 'teaching.student_credentials.read',
      'x-sensitive-data': true,
      parameters: [{ $ref: '#/components/parameters/ResourceId' }],
      responses: {
        '200': { description: 'Authorized student credentials; password values are restricted sensitive data', content: { 'application/json': { schema: { allOf: [{ $ref: '#/components/schemas/Envelope' }, { type: 'object', properties: { data: { $ref: '#/components/schemas/StudentCredentialSensitiveData' } } }] } } } },
        ...errorResponses,
      },
    },
  }
  const addSpecialized = (path: string, method: 'get' | 'post' | 'put' | 'patch' | 'delete', operationId: string, permission: string | undefined, status: string, params: unknown[] = [], requestBody?: unknown) => {
    const existing = (paths[path] as Record<string, unknown> | undefined) ?? {}
    paths[path] = { ...existing, [method]: { security: [{ cookieAuth: [] }], operationId, ...(permission ? { 'x-permission': permission, 'x-required-permissions': [permission] } : {}), parameters: params, ...(requestBody ? { requestBody } : {}), responses: { [status]: { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  }
  const idParam = { $ref: '#/components/parameters/ResourceId' }
  const pathParam = (name: string) => ({ name, in: 'path', required: true, schema: { type: 'string', format: 'uuid' } })
  const mutationParam = { $ref: '#/components/parameters/IdempotencyKey' }
  const refBody = (name: string) => ({ required: true, content: { 'application/json': { schema: { $ref: `#/components/schemas/${name}` } } } })
  const bodyFor = (route: string, action: 'create' | 'update') => {
    const resource = route.split('/')[1]
    if (resource === 'enrollments') return refBody(action === 'create' ? 'EnrollmentCreateMutation' : 'EnrollmentUpdateMutation')
    if (resource === 'reports') return refBody(action === 'create' ? 'ReportCreateMutation' : 'ReportUpdateMutation')
    if (resource === 'occurrences') return refBody('OccurrenceMutation')
    if (resource === 'student-suspensions') return refBody(action === 'create' ? 'SuspensionCreateMutation' : 'SuspensionUpdateMutation')
    if (resource === 'holidays') return refBody(action === 'create' ? 'HolidayCreateMutation' : 'HolidayUpdateMutation')
    return { required: true, content: { 'application/json': { schema: { type: 'object', properties: {}, additionalProperties: false } } } }
  }
  for (const [route, action, permission, status] of [
    ['/enrollments', 'create', 'teaching.enrollments.create', '201'],
    ['/enrollments/{id}', 'update', 'teaching.enrollments.update', '200'],
    ['/enrollments/{id}', 'delete', 'teaching.enrollments.delete', '200'],
    ['/reports', 'create', 'teaching.reports.create', '201'],
    ['/reports/{id}', 'update', 'teaching.reports.update', '200'],
    ['/reports/{id}', 'delete', 'teaching.reports.delete', '200'],
    ['/occurrences/{id}', 'update', 'teaching.occurrences.update', '200'],
    ['/occurrences/{id}', 'delete', 'teaching.occurrences.delete', '200'],
    ['/student-suspensions', 'create', 'teaching.students.update', '201'],
    ['/student-suspensions/{id}', 'update', 'teaching.students.update', '200'],
    ['/student-suspensions/{id}', 'delete', 'teaching.students.update', '200'],
    ['/holidays', 'create', 'teaching.holidays.create', '201'],
    ['/holidays/{id}', 'update', 'teaching.holidays.update', '200'],
    ['/holidays/{id}', 'delete', 'teaching.holidays.delete', '200'],
  ] as const) {
    const method = action === 'create' ? 'post' : action === 'update' ? 'patch' : 'delete'
    addSpecialized(`/api${route}`, method, `${route.slice(1).replaceAll('/', '_').replaceAll('{id}', 'id')}_${action}`, permission, status, action === 'create' ? [mutationParam] : [idParam, mutationParam], action === 'delete' ? undefined : bodyFor(route, action as 'create' | 'update'))
  }
  const occurrencePatch = (paths['/api/occurrences/{id}'] as { patch: { description?: string } }).patch
  occurrencePatch.description = 'General changes require teaching.occurrences.update. Submit teacher_attendance separately as a map of teacher-record UUIDs to booleans. The API merges those entries and verifies effective assignment and self or class-manager authority.'
  addSpecialized('/api/occurrences/{id}', 'get', 'occurrences_get', 'teaching.occurrences.read', '200', [idParam])
  addSpecialized('/api/students/{id}', 'delete', 'students_delete', 'teaching.students.delete', '200', [idParam, mutationParam])
  addSpecialized('/api/occurrences/generate', 'post', 'occurrences_generate', 'teaching.occurrences.create', '200', [mutationParam], refBody('OccurrenceGenerationMutation'))
  paths['/api/occurrences'] = {
    get: { operationId: 'occurrences_list_scoped', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.occurrences.list', parameters: [
      { $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' },
      { name: 'start', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'end', in: 'query', schema: { type: 'string', format: 'date' } },
      { name: 'date', in: 'query', schema: { type: 'string', format: 'date' } }, { name: 'class_session_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
      { name: 'session_ids', in: 'query', schema: { type: 'string' } }, { name: 'ids', in: 'query', schema: { type: 'string' } },
      { name: 'sort', in: 'query', schema: { type: 'string', enum: ['occurrence_date', '-occurrence_date', 'created_at', '-created_at'] } },
    ], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/occurrences/{id}/preferred'] = { get: { operationId: 'occurrence_preferred', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.occurrences.read', parameters: [pathParam('id'), { name: 'date', in: 'query', required: true, schema: { type: 'string', format: 'date' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/occurrences/{id}/navigation'] = { get: { operationId: 'occurrence_navigation', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.occurrences.read', parameters: [pathParam('id'), { name: 'date', in: 'query', required: true, schema: { type: 'string', format: 'date' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/occurrences/{occurrenceId}/reports'] = { post: { operationId: 'occurrence_reports_provision', security: [{ cookieAuth: [] }], 'x-permissions': ['teaching.reports.create', 'teaching.reports.list'], parameters: [pathParam('occurrenceId'), mutationParam], requestBody: { required: false, content: { 'application/json': { schema: { type: 'object', additionalProperties: false } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/occurrences/{id}/report-progress-gaps'] = { get: { operationId: 'occurrence_report_progress_gaps', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list', parameters: [pathParam('id'), { name: 'enrollment_ids', in: 'query', required: true, schema: { type: 'string', description: 'Comma-separated effective occurrence enrollment UUIDs, maximum 100' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/reports/reference'] = { get: {
    operationId: 'report_lesson_references', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list',
    parameters: [
      ...['lesson_id', 'exclude_report_id', 'classroom_id', 'class_session_id'].map(name => ({ name, in: 'query', required: name === 'lesson_id', schema: { type: 'string', format: 'uuid' } })),
      { name: 'search', in: 'query', schema: { type: 'string', maxLength: 200 } },
      { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 10 } },
      { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 100000, default: 0 } },
      { name: 'sort', in: 'query', schema: { type: 'string', enum: ['occurrence_date', '-occurrence_date'], default: '-occurrence_date' } },
    ],
    responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
  } }
  paths['/api/reports/progress-summary'] = { get: { operationId: 'reports_progress_summary', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list', parameters: [{ name: 'enrollment_ids', in: 'query', required: true, schema: { type: 'string', description: 'Comma-separated enrollment UUIDs, maximum 100' } }, { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 1000, default: 1000 } }, { name: 'sort', in: 'query', schema: { type: 'string', enum: ['created_at', '-created_at', 'updated_at', '-updated_at'], default: '-created_at' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/enrollments/{id}/report-progress-context'] = { get: { operationId: 'enrollment_report_progress_context', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list', parameters: [pathParam('id'), { name: 'occurrence_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'report_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/enrollments/{id}/linked-lesson-report-history'] = { get: { operationId: 'enrollment_linked_lesson_report_history', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list', description: 'Returns only the target enrollment lesson progress and shared report comment for reports anchored in another enrollment. Contact and class notes are excluded.', parameters: [pathParam('id'), { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 50 } }, { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, maximum: 1000000, default: 0 } }, { name: 'search', in: 'query', schema: { type: 'string', maxLength: 200 } }, { name: 'course_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { name: 'sort', in: 'query', schema: { type: 'string', enum: ['occurrence_date', '-occurrence_date'], default: '-occurrence_date' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/reports/{reportId}/versions/{versionId}/restore'] = { post: { operationId: 'report_version_restore', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.update', parameters: [pathParam('reportId'), pathParam('versionId'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['expected_version'], additionalProperties: false, properties: { expected_version: { type: 'integer', minimum: 1 } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/reports/{reportId}/correct-occurrence'] = { post: { operationId: 'report_correct_occurrence', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.update', description: 'Moves the existing report and its shared attendance, comments and lesson entries to an occurrence the same student attended. The current report version is required. An untouched system-empty target placeholder may be replaced; an edited or externally synchronized target returns 409.', parameters: [pathParam('reportId'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['target_class_occurrence_id', 'expected_version'], additionalProperties: false, properties: { target_class_occurrence_id: { type: 'string', format: 'uuid' }, target_enrollment_id: { type: 'string', format: 'uuid', description: 'Required only when the student has multiple eligible enrollments on the target occurrence and the source enrollment is not among them.' }, expected_version: { type: 'integer', minimum: 1 } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/reports/{reportId}/conflicts/resolve'] = { post: { operationId: 'report_conflict_resolve', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.update', parameters: [pathParam('reportId'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['expected_version', 'report'], additionalProperties: false, properties: { expected_version: { type: 'integer', minimum: 1 }, report: { $ref: '#/components/schemas/ReportUpdateMutation' } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/reports/{reportId}/lesson-entry-options'] = { get: { operationId: 'report_lesson_entry_options', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.update', parameters: [pathParam('reportId')], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/enrollments/{id}/progress'] = { get: { operationId: 'enrollment_progress_get', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.read', parameters: [pathParam('id')], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/enrollments/{id}/progress/recalculate'] = { post: { operationId: 'enrollment_progress_recalculate', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', parameters: [pathParam('id'), mutationParam], requestBody: { required: false, content: { 'application/json': { schema: { type: 'object', additionalProperties: false } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/enrollments/{id}/transfers/class'] = { post: { operationId: 'enrollment_transfer_class', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', parameters: [pathParam('id'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['target_class_session_id', 'transfer_date'], additionalProperties: false, properties: { target_class_session_id: { type: 'string', format: 'uuid' }, transfer_date: { type: 'string', format: 'date' }, note: { type: 'string', maxLength: 200, nullable: true } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/enrollments/{id}/class-timeline'] = { get: { operationId: 'enrollment_class_timeline', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.read', description: 'Class history segments, the class transfer log, active single-lesson transfers and each report with its placement (regular, makeup_in, retained_after_transfer, outside).', parameters: [pathParam('id')], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/class-sessions/{id}/roster-flags'] = { get: { operationId: 'class_session_roster_flags', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.read', description: 'Students who joined (makeup_in), left (makeup_out) or transferred into (transfer_in) the class on each date of a range of at most 120 days.', parameters: [pathParam('id'), { name: 'start', in: 'query', required: true, schema: { type: 'string', format: 'date' } }, { name: 'end', in: 'query', required: true, schema: { type: 'string', format: 'date' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/teachers/{id}/archive'] = { patch: { operationId: 'teachers_set_archived', summary: 'Archive or restore a teacher', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.teachers.update', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['archived'], additionalProperties: false, properties: { archived: { type: 'boolean' } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  paths['/api/teachers/bulk-delete'] = { post: { operationId: 'teachers_bulk_delete', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.teachers.delete', parameters: [mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['ids'], additionalProperties: false, properties: { ids: { type: 'array', minItems: 1, maxItems: 100, items: { type: 'string', format: 'uuid' } } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } } }
  const copyScopeEntity = { oneOf: [{ type: 'string', enum: ['user_default'] }, { type: 'string', format: 'uuid' }] }
  paths['/api/copy-templates/{templateType}/{scopeType}/{scopeEntityId}'] = { put: {
    operationId: 'copy_template_put_scoped',
    security: [{ cookieAuth: [] }],
    'x-authorization-model': 'owner-identity',
    description: "Saves the authenticated user's own template. A class-session attendance template additionally requires teaching.class_sessions.read in that class.",
    parameters: [
      { name: 'scopeEntityId', in: 'path', required: true, schema: copyScopeEntity },
      { name: 'templateType', in: 'path', required: true, schema: { type: 'string', enum: ['attendance_copy', 'course_copy'] } },
      { name: 'scopeType', in: 'path', required: true, schema: { type: 'string', enum: ['user_default', 'class_session'] } },
    ],
    requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, properties: {
      template_text: { type: 'string', nullable: true },
      template_document: { type: 'object', nullable: true },
      template_type: { type: 'string', description: 'Legacy field. If supplied, it must match the path.' },
      scope_type: { type: 'string', description: 'Legacy field. If supplied, it must match the path.' },
      scope_entity_id: { ...copyScopeEntity, description: 'Legacy field. If supplied, it must match the path.' },
    } } } } },
    responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
  } }

  addSpecialized('/api/reports/{id}/collaboration', 'get', 'report_collaboration_read', 'teaching.reports.read', '200', [idParam])
  addSpecialized('/api/reports/{id}/collaboration', 'post', 'report_collaboration_save', 'teaching.reports.update', '200', [idParam, mutationParam], refBody('ReportCollaborationMutation'))
  const teacherAssignmentDateParameter = { name: 'on_date', in: 'query', required: false, schema: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } }
  const teacherAssignmentRemoveParameters = [
    { name: 'teacher_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
    { name: 'effective_from', in: 'query', required: false, schema: { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2}$' } },
  ]
  for (const [method, operationId, permission, status] of [
    ['get', 'class_session_teachers_by_session_list', 'teaching.class_sessions.list', '200'],
    ['post', 'class_session_teachers_create', 'teaching.class_sessions.update', '201'],
    ['put', 'class_session_teachers_replace', 'teaching.class_sessions.update & teaching.roles.manage', '200'],
    ['delete', 'class_session_teachers_delete', 'teaching.class_sessions.update', '200'],
  ] as const) addSpecialized('/api/class-sessions/{sessionId}/teachers', method, operationId, permission, status, [pathParam('sessionId'), ...(method === 'get' ? [teacherAssignmentDateParameter] : method === 'delete' ? [...teacherAssignmentRemoveParameters, mutationParam] : [mutationParam])], method === 'post' || method === 'put' ? refBody('TeacherAssignmentMutation') : undefined)
  addSpecialized('/api/class-sessions/{sessionId}/teachers/{teacherId}', 'delete', 'class_session_teachers_delete_teacher', 'teaching.class_sessions.update', '200', [pathParam('sessionId'), pathParam('teacherId'), mutationParam])
  paths['/api/class-sessions'] = {
    get: { operationId: 'class_sessions_list', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.list', parameters: [{ $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }, { $ref: '#/components/parameters/Sort' }, { $ref: '#/components/parameters/Search' }, { $ref: '#/components/parameters/Filters' }, { $ref: '#/components/parameters/classroom_id' }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    post: { operationId: 'class_sessions_create_with_schedule', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.create', parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ClassSessionMutation' } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/class-sessions/{id}'] = {
    get: { operationId: 'class_sessions_get', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.read', parameters: [pathParam('id')], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    patch: { operationId: 'class_sessions_update_with_schedule', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.update', parameters: [pathParam('id'), { $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ClassSessionMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    delete: { operationId: 'class_sessions_delete', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.delete', parameters: [pathParam('id'), { $ref: '#/components/parameters/IdempotencyKey' }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/class-sessions/{id}/details'] = {
    get: { operationId: 'class_sessions_details', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.read', 'x-permissions': ['teaching.class_sessions.read', 'teaching.enrollments.list'], parameters: [pathParam('id')], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/class-sessions/{id}/enrollment-peak'] = {
    get: {
      operationId: 'class_sessions_enrollment_peak', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.read',
      'x-permissions': ['teaching.class_sessions.read', 'teaching.enrollments.list', 'teaching.occurrences.list', 'teaching.reports.list'],
      'x-response-fields': ['roster_count', 'occupied_count', 'absent_count', 'available_capacity', 'max_occupancy', 'max_roster', 'max_absent', 'capacity', 'occurrences'],
      parameters: [pathParam('id'), { name: 'start_date', in: 'query', required: true, schema: { type: 'string', format: 'date' } }, { name: 'end_date', in: 'query', required: true, schema: { type: 'string', format: 'date' } }],
      responses: {
        '200': { description: 'Roster and occupancy counts. Absence remains in the roster but is excluded from occupied capacity.', content: { 'application/json': { schema: { allOf: [{ $ref: '#/components/schemas/Envelope' }, { type: 'object', properties: { data: { $ref: '#/components/schemas/EnrollmentPeak' } } }] } } } },
        ...errorResponses,
      },
    },
  }
  paths['/api/occurrences/generate'] = {
    post: { operationId: 'occurrences_generate', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.occurrences.create', parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/OccurrenceGenerationMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollments/{id}/transfer-history'] = {
    get: { operationId: 'enrollment_transfer_history', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.read', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollments/{id}/effective-transfer-targets'] = {
    get: { operationId: 'enrollment_effective_transfer_targets', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.read', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollments/{id}/repair-transfer-report'] = {
    post: { operationId: 'enrollment_repair_transfer_report', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TransferRepairMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollment-transfers/single-lesson'] = {
    post: { operationId: 'enrollment_transfer_single_lesson', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SingleLessonTransferMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollment-transfers/conflicts/resolve'] = {
    post: { operationId: 'enrollment_transfer_conflict_resolve', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TransferConflictMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollment-transfers/cancel'] = {
    post: { operationId: 'enrollment_transfer_cancel', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TransferCancelMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/enrollments/{id}/start-date-impact'] = {
    get: { operationId: 'enrollment_start_date_impact', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.enrollments.update', description: 'Dry run of moving the enrollment start date: placeholder report dates created and removed, and reports with content that would fall before the new start.', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'start_date', in: 'query', required: true, schema: { type: 'string', format: 'date' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/class-sessions/{id}/report-completion'] = {
    get: { operationId: 'class_session_report_completion', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.reports.list', description: 'Per-lesson report totals and completed counts in a date range.', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'from', in: 'query', required: true, schema: { type: 'string', format: 'date' } }, { name: 'to', in: 'query', required: true, schema: { type: 'string', format: 'date' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/occurrences/{id}/lesson-transfers'] = {
    get: { operationId: 'occurrence_lesson_transfers', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.occurrences.read', description: 'Active single-lesson transfers into (direction=in) and out of (direction=out) the occurrence.', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/occurrences/{id}/roster'] = {
    get: { operationId: 'occurrence_roster', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.occurrences.read', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/class-sessions/{id}/occurrences/sync'] = {
    post: { operationId: 'class_session_occurrences_sync', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.class_sessions.update', parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, { $ref: '#/components/parameters/IdempotencyKey' }], requestBody: { content: { 'application/json': { schema: { type: 'object', additionalProperties: false, properties: { scope: { type: 'string', enum: ['future', 'all'], default: 'future' } } } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/holidays/check'] = {
    get: { operationId: 'holiday_check', security: [{ cookieAuth: [] }], 'x-permission': 'teaching.holidays.list', parameters: [{ name: 'date', in: 'query', required: true, schema: { type: 'string', format: 'date' } }, { name: 'classroom_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { name: 'class_session_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { name: 'teacher_id', in: 'query', schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  const pageBase = { security: [{ cookieAuth: [] }], 'x-page-api': true, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } }
  const pageResponse = (schema: string) => ({
    description: 'Page API response envelope',
    content: { 'application/json': { schema: {
      type: 'object', required: ['data', 'meta', 'request_id', 'trace_id'],
      properties: { data: { $ref: `#/components/schemas/${schema}` }, meta: { type: 'object' }, request_id: { type: 'string' }, trace_id: { type: 'string' } },
    } } },
  })
  paths['/api/pages/me/preferences'] = {
    get: {
      ...pageBase,
      operationId: 'page_me_preferences',
      summary: 'Read the signed-in user preferences read model',
      'x-permission': 'self.user_preferences.read',
    },
  }
  paths['/api/pages/enrollments/{enrollmentId}/reports'] = {
    get: {
      ...pageBase,
      operationId: 'page_enrollment_reports',
      summary: 'Read an enrollment and its visible reports for the enrollment page',
      'x-permission': 'teaching.reports.list',
      parameters: [
        { name: 'enrollmentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
        { $ref: '#/components/parameters/Limit' },
        { $ref: '#/components/parameters/Offset' },
        { name: 'sort', in: 'query', schema: { type: 'string', enum: ['occurrence_date', '-occurrence_date', 'updated_at', '-updated_at'], default: '-occurrence_date' } },
      ],
    },
  }
  paths['/api/pages/classrooms/overview'] = {
    get: {
      ...pageBase,
      operationId: 'page_classrooms_overview',
      summary: 'Read the classroom management page read model',
      'x-permission': 'teaching.classrooms.access',
      parameters: [
        { $ref: '#/components/parameters/Limit' },
        { $ref: '#/components/parameters/Offset' },
        { $ref: '#/components/parameters/Search' },
        { name: 'visibility', in: 'query', schema: { type: 'string', enum: ['all', 'visible', 'hidden'], default: 'visible' } },
      ],
      responses: { '200': pageResponse('PageClassroomsOverviewData'), ...errorResponses },
    },
  }
  paths['/api/pages/holidays/overview'] = {
    get: {
      ...pageBase,
      operationId: 'page_holidays_overview',
      summary: 'Read the holiday management page read model',
      'x-permission': 'teaching.holidays.access',
      parameters: [
        { name: 'expand', in: 'query', schema: { type: 'boolean', default: true } },
        { $ref: '#/components/parameters/Limit' },
        { $ref: '#/components/parameters/Offset' },
        { $ref: '#/components/parameters/Search' },
        { name: 'sort', in: 'query', schema: { type: 'string', enum: ['start_date', '-start_date', 'name', '-name'], default: '-start_date' } },
      ],
    },
  }
  paths['/api/pages/reports/incomplete'] = {
    get: {
      ...pageBase,
      operationId: 'page_incomplete_reports',
      summary: 'Read incomplete reports for the report workflow page',
      'x-permission': 'teaching.reports.access',
      parameters: [
        { name: 'days_back', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 3650, default: 90 } },
        { name: 'scope', in: 'query', schema: { type: 'string', enum: ['all', 'my_present', 'my_notifications'], default: 'all' } },
        { $ref: '#/components/parameters/Limit' },
        { $ref: '#/components/parameters/Offset' },
        { name: 'search', in: 'query', schema: { type: 'string', maxLength: 200, default: '' } },
        { name: 'sort', in: 'query', schema: { type: 'string', enum: ['date', '-date', 'updated_at', '-updated_at'], default: '-date' } },
      ],
      responses: { '200': pageResponse('IncompleteReportsPageData'), ...errorResponses },
    },
  }
  paths['/api/pages/dashboard'] = {
    get: {
      ...pageBase,
      operationId: 'page_dashboard',
      summary: 'Read the dashboard page read model',
      'x-permission': 'teaching.dashboard.access',
      parameters: [
        { name: 'start', in: 'query', required: false, schema: { type: 'string', format: 'date' } },
        { name: 'end', in: 'query', required: false, schema: { type: 'string', format: 'date' } },
      ],
    },
  }
  const pageListParameters = [
    { $ref: '#/components/parameters/Limit' },
    { $ref: '#/components/parameters/Offset' },
    { $ref: '#/components/parameters/Search' },
    { name: 'sort', in: 'query', schema: { type: 'string' } },
  ]
  paths['/api/pages/courses/overview'] = { get: {
    ...pageBase, operationId: 'page_courses_overview', summary: 'Read the course management page read model',
    'x-permission': 'teaching.courses.access', parameters: pageListParameters,
    responses: { '200': pageResponse('PageCoursesOverviewData'), ...errorResponses },
  } }
  paths['/api/pages/students/overview'] = { get: {
    ...pageBase, operationId: 'page_students_overview', summary: 'Read the student management page read model without contact or credential values',
    'x-permission': 'teaching.students.access', parameters: [
      ...pageListParameters.slice(0, 3),
      { name: 'sort', in: 'query', schema: { type: 'string', enum: ['name', '-name', 'created_at', '-created_at', 'updated_at', '-updated_at'], default: 'name' } },
    ],
    responses: { '200': pageResponse('PageStudentsOverviewData'), ...errorResponses },
  } }
  paths['/api/pages/students/{studentId}/profile'] = { get: {
    ...pageBase, operationId: 'page_student_profile', summary: 'Read one student profile and its required profile relations',
    'x-permission': 'teaching.students.read', parameters: [{ name: 'studentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
    responses: { '200': pageResponse('PageStudentProfileData'), ...errorResponses },
  } }
  paths['/api/pages/students/{studentId}/private-details'] = { get: {
    ...pageBase, operationId: 'page_student_private_details', summary: 'Read explicitly authorized student personal details',
    'x-permission': 'teaching.student_personal.read', parameters: [{ name: 'studentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
    responses: { '200': pageResponse('PageStudentPrivateDetailsData'), ...errorResponses },
  } }
  paths['/api/pages/students/{studentId}/reports'] = { get: {
    ...pageBase, operationId: 'page_student_reports', summary: 'Read a student and paginated enrollment history for the reports page',
    'x-permission': 'teaching.students.read', parameters: [
      { name: 'studentId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      { $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' },
      { name: 'sort', in: 'query', schema: { type: 'string', enum: ['start_date', '-start_date', 'created_at', '-created_at'], default: '-start_date' } },
    ], responses: { '200': pageResponse('PageStudentReportsData'), ...errorResponses },
  } }
  paths['/api/pages/teachers/overview'] = { get: {
    ...pageBase, operationId: 'page_teachers_overview', summary: 'Read the teacher management list without credential values or profile secrets',
    'x-permission': 'teaching.teachers.list', parameters: [...pageListParameters, { name: 'status', in: 'query', required: false, schema: { type: 'string', enum: ['active', 'archived', 'all'], default: 'active' } }],
    responses: { '200': pageResponse('PageTeachersOverviewData'), ...errorResponses },
  } }
  paths['/api/pages/teachers/{teacherId}/assignments'] = { get: {
    ...pageBase, operationId: 'page_teacher_assignments', summary: 'Read the class assignments of one teacher that the caller may see',
    'x-permission': 'teaching.teachers.read', parameters: [{ name: 'teacherId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
    responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
  } }
  paths['/api/pages/teachers/{teacherId}/private-details'] = { get: {
    ...pageBase, operationId: 'page_teacher_private_details', summary: 'Read explicitly authorized teacher personal details and credentials',
    'x-permission': 'teaching.teachers.read_sensitive', parameters: [{ name: 'teacherId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }],
    responses: { '200': pageResponse('PageTeacherPrivateDetailsData'), ...errorResponses },
  } }
  paths['/api/pages/class-sessions/{sessionId}/workspace'] = { get: {
    ...pageBase, operationId: 'page_class_session_workspace', summary: 'Read the class session workspace read model',
    'x-permission': 'teaching.class_sessions.read', parameters: [
      { name: 'sessionId', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } },
      { name: 'occurrence_date', in: 'query', required: false, description: 'Roster date. If omitted, the server uses the current calendar date.', schema: { type: 'string', format: 'date' } },
    ],
    responses: { '200': pageResponse('PageClassSessionWorkspaceData'), ...errorResponses },
  } }
  paths['/api/enrollment-history/{operation}'] = {
    post: {
      operationId: 'enrollment_history_access',
      summary: 'List enrollment history reports, find matching occurrences, or preview/apply a version-checked binding',
      description: 'Runs the enrollment_history_access RPC with the caller user JWT; the RPC enforces enrollment scope and permissions. bind-preview and bind-apply are idempotent by the body key.',
      security: [{ cookieAuth: [] }],
      'x-authorization-model': 'database-rls',
      parameters: [{ name: 'operation', in: 'path', required: true, schema: { type: 'string', enum: [...enrollmentHistoryOperations] } }, { $ref: '#/components/parameters/IdempotencyKey' }],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/EnrollmentHistoryInput' } } } },
      responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
  }
  paths['/api/enrollment-history/update'] = {
    post: {
      operationId: 'update_enrollment_history_report',
      summary: 'Edit an unscheduled report (a source report not bound to any occurrence)',
      description: 'Runs the update_enrollment_history_report RPC with the caller user JWT. The RPC requires report-update permission on the enrollment, rejects linked histories, and checks history_version.',
      security: [{ cookieAuth: [] }],
      'x-authorization-model': 'database-rls',
      parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/EnrollmentHistoryUpdateInput' } } } },
      responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
  }
  paths['/api/rbac/capability'] = {
    get: { operationId: 'rbac_capability', security: [{ cookieAuth: [] }], 'x-authorization-model': 'permission-probe', parameters: [
      { name: 'permission', in: 'query', required: true, schema: { type: 'string' } },
      { name: 'teaching_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
      { name: 'classroom_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
      { name: 'class_session_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
    ], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/pages/settings/overview'] = {
    get: {
      ...pageBase,
      operationId: 'page_settings_overview',
      summary: 'Read the settings navigation and capability summary for the signed-in user',
      'x-authorization-model': 'current-user-capabilities',
      parameters: [{ name: 'teaching_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } }],
      responses: { '200': pageResponse('SettingsOverviewData'), ...errorResponses },
    },
  }
  paths['/api/pages/me/capabilities'] = {
    get: {
      ...pageBase,
      operationId: 'page_my_teaching_capabilities',
      summary: 'Read which teaching permissions the signed-in user holds in any scope and at platform level',
      'x-authorization-model': 'current-user-capabilities',
      responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
  }
  paths['/api/rbac/capabilities'] = {
    get: {
      ...pageBase,
      operationId: 'rbac_capabilities',
      summary: 'Read effective RBAC management capabilities for the signed-in user',
      'x-authorization-model': 'current-user-capabilities',
      parameters: [{ name: 'teaching_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } }],
      responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
  }
  paths['/api/roles'] = {
    get: {
      ...pageBase,
      operationId: 'roles_list_by_domain',
      'x-permission': 'system.roles.read | teaching.roles.read',
      parameters: [
        { name: 'domain', in: 'query', required: false, schema: { type: 'string', enum: ['system', 'teaching'], default: 'teaching' } },
        { name: 'teaching_id', in: 'query', schema: { type: 'string', format: 'uuid' } },
        { $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }, { $ref: '#/components/parameters/Search' },
        { name: 'sort', in: 'query', schema: { type: 'string', enum: ['name', '-name', 'sort_order', '-sort_order', 'created_at', '-created_at'], default: 'sort_order' } },
      ],
      responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
    post: {
      ...pageBase,
      operationId: 'roles_create_by_domain',
      'x-permission': 'system.roles.manage | teaching.roles.manage',
      parameters: [{ $ref: '#/components/parameters/IdempotencyKey' }],
      requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RoleCreateMutation' } } } },
      responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses },
    },
  }
  paths['/api/roles/{id}'] = {
    get: { ...pageBase, operationId: 'role_get', 'x-permission': 'system.roles.read | teaching.roles.read', parameters: [idParam], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    patch: { ...pageBase, operationId: 'role_update', 'x-permission': 'system.roles.manage | teaching.roles.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RoleUpdateMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    delete: { ...pageBase, operationId: 'role_delete', 'x-permission': 'system.roles.manage | teaching.roles.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RoleDeleteMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/roles/permission-policies'] = {
    get: { ...pageBase, operationId: 'role_permission_policies_list', summary: 'Local policies of the given permissions across all roles and scopes, with the RBAC epoch', 'x-authorization-model': 'database-rls', parameters: [{ name: 'permission_key', in: 'query', required: true, style: 'form', explode: true, schema: { type: 'array', minItems: 1, maxItems: 10, items: { type: 'string', maxLength: 128 } } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/roles/{id}/permissions'] = {
    get: { ...pageBase, operationId: 'role_permissions_get', 'x-permission': 'system.roles.read | teaching.roles.read', parameters: [idParam, { name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['system', 'classroom', 'class_session'] } }, { name: 'scope_id', in: 'query', schema: { type: 'string', format: 'uuid' } }], responses: { '200': { description: 'Permission matrix rows', content: { 'application/json': { schema: { $ref: '#/components/schemas/RolePermissionMatrixEnvelope' } } } }, ...errorResponses } },
    put: { ...pageBase, operationId: 'role_permissions_replace', 'x-permission': 'system.roles.manage | teaching.roles.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RolePermissionSetMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    patch: { ...pageBase, operationId: 'role_permissions_patch', summary: 'Set or clear selected local policies of one role at one scope; other permissions keep their local effect', 'x-permission': 'system.roles.manage | teaching.roles.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/RolePermissionPatchMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/rbac/scoped-capability'] = {
    get: { ...pageBase, operationId: 'rbac_scoped_capability', summary: 'Check whether the current user can manage a role policy at a scope', 'x-authorization-model': 'permission-probe', parameters: [{ name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['system', 'classroom', 'class_session'] } }, { name: 'scope_id', in: 'query', description: 'Required for classroom and class_session; omit for platform-wide teaching policy', schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/system-role-assignments'] = {
    get: { ...pageBase, operationId: 'system_role_assignments_list', 'x-permission': 'system.role_assignments.read', parameters: [{ $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }, { name: 'user_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { name: 'role_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { name: 'sort', in: 'query', schema: { type: 'string', enum: ['created_at', '-created_at', 'effective_from', '-effective_from'], default: '-created_at' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    post: { ...pageBase, operationId: 'system_role_assignment_create', 'x-permission': 'system.role_assignments.manage', parameters: [mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/SystemRoleAssignmentMutation' } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/system-role-assignments/{id}'] = {
    delete: { ...pageBase, operationId: 'system_role_assignment_delete', 'x-permission': 'system.role_assignments.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AssignmentDeleteMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/classrooms/{classroomId}/role-assignments'] = {
    get: { ...pageBase, operationId: 'classroom_role_assignments_list', 'x-permission': 'teaching.roles.read | teaching.roles.manage', parameters: [pathParam('classroomId'), { $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    post: { ...pageBase, operationId: 'classroom_role_assignment_create', 'x-permission': 'teaching.roles.manage', parameters: [pathParam('classroomId'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ClassroomRoleAssignmentMutation' } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/classrooms/{classroomId}/role-assignments/{assignmentId}'] = {
    patch: { ...pageBase, operationId: 'classroom_role_assignment_update', 'x-permission': 'teaching.roles.manage', parameters: [pathParam('classroomId'), pathParam('assignmentId'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ClassroomRoleAssignmentMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    delete: { ...pageBase, operationId: 'classroom_role_assignment_delete', 'x-permission': 'teaching.roles.manage', parameters: [pathParam('classroomId'), pathParam('assignmentId'), mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AssignmentDeleteMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-assignments'] = {
    get: { ...pageBase, operationId: 'platform_teaching_role_assignments_list', 'x-permission': 'teaching.roles.read | teaching.roles.manage', parameters: [{ $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }, { name: 'user_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { name: 'role_id', in: 'query', schema: { type: 'string', format: 'uuid' } }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    post: { ...pageBase, operationId: 'platform_teaching_role_assignment_create', 'x-permission': 'teaching.roles.manage', parameters: [mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TeachingRoleAssignmentMutation' } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-assignments/{id}'] = {
    delete: { ...pageBase, operationId: 'platform_teaching_role_assignment_delete', 'x-permission': 'teaching.roles.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AssignmentDeleteMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-assignments/scoped'] = {
    get: { ...pageBase, operationId: 'scoped_teaching_role_assignments_list', 'x-permission': 'teaching.roles.read | teaching.roles.manage', parameters: [{ name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['classroom', 'class_session'] } }, { name: 'scope_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'user_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    post: { ...pageBase, operationId: 'scoped_teaching_role_assignment_create', 'x-permission': 'teaching.roles.manage', parameters: [mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/ScopedTeachingRoleAssignmentMutation' } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-assignments/scoped/{id}'] = {
    delete: { ...pageBase, operationId: 'scoped_teaching_role_assignment_delete', 'x-permission': 'teaching.roles.manage', parameters: [idParam, { name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['classroom', 'class_session'] } }, { name: 'scope_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AssignmentDeleteMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-assignments/effective'] = {
    get: { ...pageBase, operationId: 'teaching_role_assignments_effective_list', 'x-permission': 'teaching.roles.read | teaching.roles.manage', parameters: [
      { name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['system', 'classroom', 'class_session'] } },
      { name: 'scope_id', in: 'query', required: false, schema: { type: 'string', format: 'uuid', nullable: true } },
      { name: 'user_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } },
      { name: 'effective_date', in: 'query', required: false, schema: { type: 'string', format: 'date' } },
    ], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-exclusions'] = {
    get: { ...pageBase, operationId: 'teaching_role_exclusions_list', 'x-permission': 'teaching.roles.read | teaching.roles.manage', parameters: [{ name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['classroom', 'class_session'] } }, { name: 'scope_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }, { name: 'user_id', in: 'query', schema: { type: 'string', format: 'uuid' } }, { $ref: '#/components/parameters/Limit' }, { $ref: '#/components/parameters/Offset' }], responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    post: { ...pageBase, operationId: 'teaching_role_exclusion_create', 'x-permission': 'teaching.roles.manage', parameters: [mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/TeachingRoleExclusionMutation' } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/teaching-role-exclusions/{id}'] = {
    delete: { ...pageBase, operationId: 'teaching_role_exclusion_delete', 'x-permission': 'teaching.roles.manage', parameters: [idParam, { name: 'scope_type', in: 'query', required: true, schema: { type: 'string', enum: ['classroom', 'class_session'] } }, { name: 'scope_id', in: 'query', required: true, schema: { type: 'string', format: 'uuid' } }, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/AssignmentDeleteMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/users/{id}/status'] = {
    patch: { ...pageBase, operationId: 'user_status_update', 'x-permission': 'system.users.manage', parameters: [idParam, mutationParam], requestBody: { required: true, content: { 'application/json': { schema: { $ref: '#/components/schemas/UserStatusMutation' } } } }, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  const roleIdsBody = { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, properties: { role_ids: { type: 'array', maxItems: 20, items: { type: 'string', format: 'uuid' } } } } } } }
  paths['/api/accounts/pending'] = {
    get: { ...pageBase, operationId: 'pending_accounts_list', 'x-permission': 'system.users.manage', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/accounts/pending/count'] = {
    get: { ...pageBase, operationId: 'pending_accounts_count', 'x-permission': 'system.users.manage', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/accounts/{id}/approve'] = {
    post: { ...pageBase, operationId: 'account_approve', 'x-permission': 'system.users.manage + <domain>.role_assignments.manage per granted role', parameters: [idParam], requestBody: roleIdsBody, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/accounts/invite'] = {
    post: { ...pageBase, operationId: 'account_invite', 'x-permission': 'system.users.manage', requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', additionalProperties: false, required: ['email'], properties: { email: { type: 'string', format: 'email' } } } } } }, responses: { '201': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/settings/account-default-roles'] = {
    get: { ...pageBase, operationId: 'account_default_roles_get', 'x-permission': 'system.users.manage', responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
    put: { ...pageBase, operationId: 'account_default_roles_update', 'x-permission': 'system.users.manage + <domain>.role_assignments.manage per role', requestBody: roleIdsBody, responses: { '200': { $ref: '#/components/responses/Envelope' }, ...errorResponses } },
  }
  paths['/api/realtime'] = {
    get: {
      operationId: 'realtime_websocket',
      summary: 'Authenticated report collaboration and class-session invalidation WebSocket upgrade',
      description: 'Upgrade to a WebSocket after the HttpOnly session cookie and Origin allowlist are validated. Supply exactly one of room (report UUID, teaching.reports.read) or class_session (class-session UUID, teaching.class_sessions.read or teaching.class_sessions.list). The server injects the upstream JWT; it is never exposed to the browser. Class-session channels receive only database invalidation broadcasts and cannot publish application events. The proxy pings both connections every 25 seconds and treats a missing pong after 10 seconds as a retryable interruption. Clients should create a new connection and revalidate session and resource access after close code 1012; code 4403 means access is denied and should not be retried.',
      security: [{ cookieAuth: [] }],
      'x-websocket': true,
      'x-permission': 'teaching.reports.read | teaching.class_sessions.read | teaching.class_sessions.list',
      parameters: [
        { name: 'room', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
        { name: 'class_session', in: 'query', required: false, schema: { type: 'string', format: 'uuid' } },
      ],
      responses: {
        '101': { description: 'WebSocket protocol upgrade' },
        '400': { description: 'Invalid report room' },
        '401': { $ref: '#/components/responses/Unauthorized' },
        '403': { description: 'Origin is not allowed' },
        '503': { description: 'Realtime upstream is unavailable' },
      },
    },
  }
  const specializedSchemas = {
    RoleCreateMutation: {
      type: 'object', additionalProperties: false, required: ['domain', 'name', 'expected_epoch'],
      properties: {
        domain: { type: 'string', enum: ['system', 'teaching'] },
        code: { type: ['string', 'null'], pattern: '^[a-z][a-z0-9_]*$' }, name: { type: 'string', minLength: 1, maxLength: 120 },
        description: { type: ['string', 'null'], maxLength: 500 }, parent_role_id: { type: ['string', 'null'], format: 'uuid' }, expected_epoch: { type: 'integer', minimum: 1 }, is_system: { type: 'boolean', const: false, description: 'Deprecated compatibility field; must be false' },
      },
    },
    RoleUpdateMutation: {
      type: 'object', additionalProperties: false, required: ['name', 'expected_epoch'],
      properties: { code: { type: ['string', 'null'], pattern: '^[a-z][a-z0-9_]*$' }, name: { type: 'string', minLength: 1, maxLength: 120 }, description: { type: ['string', 'null'], maxLength: 500 }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    RoleDeleteMutation: {
      type: 'object', additionalProperties: false, required: ['expected_epoch'],
      properties: { expected_epoch: { type: 'integer', minimum: 1 } },
    },
    RolePermissionMatrixRow: {
      type: 'object', additionalProperties: false,
      required: ['permission_id', 'permission_key', 'resource', 'action', 'local_effect', 'inherited_effect', 'effective_effect', 'denied', 'epoch'],
      properties: {
        permission_id: { type: 'string', format: 'uuid' }, permission_key: { type: 'string' }, resource: { type: 'string' }, action: { type: 'string' },
        local_effect: { type: ['string', 'null'], enum: ['allow', 'deny', null] }, inherited_effect: { type: ['string', 'null'], enum: ['allow', 'deny', null] },
        inherited_from_role_id: { type: ['string', 'null'], format: 'uuid' }, effective_effect: { type: ['string', 'null'], enum: ['allow', 'deny', null] },
        denied: { type: 'boolean' }, epoch: { type: 'integer', minimum: 1 },
      },
    },
    RolePermissionMatrixEnvelope: {
      type: 'object', required: ['data', 'meta', 'request_id', 'trace_id'],
      properties: { data: { type: 'array', items: { $ref: '#/components/schemas/RolePermissionMatrixRow' } }, meta: { type: 'object', properties: { total: { type: 'integer' }, epoch: { type: 'integer' } } }, request_id: { type: 'string' }, trace_id: { type: 'string' } },
    },
    RolePermissionPatchMutation: {
      type: 'object', additionalProperties: false, required: ['scope_type', 'expected_epoch', 'changes'],
      properties: {
        scope_type: { type: 'string', enum: ['system', 'classroom', 'class_session'] }, scope_id: { type: ['string', 'null'], format: 'uuid' }, expected_epoch: { type: 'integer', minimum: 1 },
        changes: { type: 'array', minItems: 1, maxItems: 1000, items: { type: 'object', additionalProperties: false, required: ['permission_id', 'effect'], properties: { permission_id: { type: 'string', format: 'uuid' }, effect: { type: ['string', 'null'], enum: ['allow', 'deny', null] } } } },
      },
    },
    RolePermissionSetMutation: {
      type: 'object', additionalProperties: false, required: ['scope_type', 'expected_epoch', 'policies'],
      properties: {
        scope_type: { type: 'string', enum: ['system', 'classroom', 'class_session'] }, scope_id: { type: ['string', 'null'], format: 'uuid' }, expected_epoch: { type: 'integer', minimum: 1 },
        policies: { type: 'array', maxItems: 1000, items: { type: 'object', additionalProperties: false, required: ['permission_id', 'effect'], properties: { permission_id: { type: 'string', format: 'uuid' }, effect: { type: 'string', enum: ['allow', 'deny'] } } } },
      },
    },
    SystemRoleAssignmentMutation: {
      type: 'object', additionalProperties: false, required: ['user_id', 'role_id', 'expected_epoch'],
      properties: { user_id: { type: 'string', format: 'uuid' }, role_id: { type: 'string', format: 'uuid' }, effective_from: { type: 'string', format: 'date' }, effective_to: { type: ['string', 'null'], format: 'date' }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    TeachingRoleAssignmentMutation: {
      type: 'object', additionalProperties: false, required: ['user_id', 'role_id', 'expected_epoch'],
      properties: { user_id: { type: 'string', format: 'uuid' }, role_id: { type: 'string', format: 'uuid' }, effective_from: { type: 'string', format: 'date' }, effective_to: { type: ['string', 'null'], format: 'date' }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    ScopedTeachingRoleAssignmentMutation: {
      type: 'object', additionalProperties: false, required: ['scope_type', 'scope_id', 'user_id', 'role_id', 'effective_from', 'expected_epoch'],
      properties: { scope_type: { type: 'string', enum: ['classroom', 'class_session'] }, scope_id: { type: 'string', format: 'uuid' }, user_id: { type: 'string', format: 'uuid' }, role_id: { type: 'string', format: 'uuid' }, effective_from: { type: 'string', format: 'date' }, effective_to: { type: ['string', 'null'], format: 'date' }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    TeachingRoleExclusionMutation: {
      type: 'object', additionalProperties: false, required: ['user_id', 'role_id', 'effective_from', 'expected_epoch'],
      properties: { user_id: { type: 'string', format: 'uuid' }, role_id: { type: 'string', format: 'uuid' }, effective_from: { type: 'string', format: 'date' }, effective_to: { type: ['string', 'null'], format: 'date' }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    ClassroomRoleAssignmentMutation: {
      type: 'object', additionalProperties: false, required: ['user_id', 'role_id', 'effective_from', 'expected_epoch'],
      properties: { user_id: { type: 'string', format: 'uuid' }, role_id: { type: 'string', format: 'uuid' }, effective_from: { type: 'string', format: 'date' }, effective_to: { type: ['string', 'null'], format: 'date' }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    AssignmentDeleteMutation: {
      type: 'object', additionalProperties: false, required: ['expected_epoch'],
      properties: { expected_epoch: { type: 'integer', minimum: 1 } },
    },
    UserStatusMutation: {
      type: 'object', additionalProperties: false, required: ['status', 'expected_epoch'],
      properties: { status: { type: 'string', enum: ['active', 'disabled'] }, reason: { type: ['string', 'null'], minLength: 3, maxLength: 500 }, expected_epoch: { type: 'integer', minimum: 1 } },
    },
    EnrollmentCreateMutation: runtimeDocument(enrollmentCreateSchema),
    EnrollmentHistoryInput: runtimeDocument(enrollmentHistoryInput),
    EnrollmentHistoryUpdateInput: runtimeDocument(enrollmentHistoryUpdateInput),
    EnrollmentUpdateMutation: runtimeDocument(enrollmentBodySchema),
    ReportCreateMutation: runtimeDocument(reportCreateSchema),
    ReportUpdateMutation: runtimeDocument(reportUpdateSchema),
    OccurrenceMutation: runtimeDocument(occurrenceBodySchema),
    SuspensionCreateMutation: runtimeDocument(suspensionCreateSchema),
    SuspensionUpdateMutation: runtimeDocument(suspensionUpdateSchema),
    HolidayCreateMutation: runtimeDocument(holidayCreateSchema),
    HolidayUpdateMutation: runtimeDocument(holidayUpdateSchema),
    ReportCollaborationMutation: runtimeDocument(reportCollaborationSchema),
    TeacherAssignmentMutation: runtimeDocument(teacherAssignmentCreateSchema),
    TransferMutation: runtimeDocument(transferBody),
    // Zod's JSON Schema emitter represents nullable fields conservatively and
    // can omit them from `required`; the runtime validator still requires
    // source_version (it only permits null as its value). Preserve that
    // distinction explicitly in the public contract.
    TransferConflictMutation: {
      ...runtimeDocument(conflictBody),
      required: ['enrollment_id', 'source_occurrence_id', 'target_occurrence_id', 'source_report_id', 'source_version', 'target_report_id', 'target_version', 'field_sources'],
    },
    TransferRepairMutation: runtimeDocument(repairBody),
    TransferCancelMutation: runtimeDocument(cancelBody),
    EnrollmentPeak: {
      type: 'object', additionalProperties: false,
      required: ['max_occupancy', 'roster_count', 'occupied_count', 'absent_count', 'available_capacity', 'capacity', 'occurrences'],
      properties: {
        max_occupancy: { type: 'integer', minimum: 0 },
        max_roster: { type: 'integer', minimum: 0 },
        max_absent: { type: 'integer', minimum: 0 },
        roster_count: { type: 'integer', minimum: 0, description: 'Roster count for the selected occurrence; absent students remain included' },
        occupied_count: { type: 'integer', minimum: 0, description: 'Students not determined absent for the selected occurrence' },
        absent_count: { type: 'integer', minimum: 0 },
        available_capacity: { type: 'integer', minimum: 0 },
        capacity: { type: 'integer', minimum: 0 },
        occurrences: { type: 'array', items: { type: 'object' } },
      },
    },
  }
  const pageResponseSchemas = {
    SettingsOverviewData: {
      type: 'object', required: ['preferences', 'capabilities', 'tabs', 'sections'], additionalProperties: false,
      properties: { preferences: { type: ['object', 'null'] }, capabilities: { type: 'object' }, tabs: { type: 'object', properties: { personal: { type: 'boolean' }, system: { type: 'boolean' } } }, sections: { type: 'object' } },
    },
    PageClassroomsOverviewData: {
      type: 'object',
      required: ['classrooms', 'count', 'hiddenClassroomIds', 'hiddenSessionIds', 'classSessions', 'sessionCount', 'classroomTotal', 'visibleClassroomCount', 'hiddenClassroomCount', 'sessionTotal', 'visibleSessionCount', 'hiddenSessionCount'],
      properties: {
        classrooms: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, color: { type: ['string', 'null'] }, external_link: { type: ['string', 'null'] }, teaching_id: { type: ['string', 'null'], format: 'uuid' }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' } } } },
        count: { type: 'integer', minimum: 0 },
        classroomTotal: { type: 'integer', minimum: 0 },
        visibleClassroomCount: { type: 'integer', minimum: 0 },
        hiddenClassroomCount: { type: 'integer', minimum: 0 },
        hiddenClassroomIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        hiddenSessionIds: { type: 'array', items: { type: 'string', format: 'uuid' } },
        classSessions: { type: 'array', items: { type: 'object' } },
        sessionCount: { type: 'integer', minimum: 0 },
        sessionTotal: { type: 'integer', minimum: 0 },
        visibleSessionCount: { type: 'integer', minimum: 0 },
        hiddenSessionCount: { type: 'integer', minimum: 0 },
      },
    },
    PageCoursesOverviewData: { type: 'array', items: { type: 'object', required: ['id', 'subject', 'stage'], properties: { id: { type: 'string', format: 'uuid' }, subject: { type: 'string' }, stage: { type: 'string' }, display_name: { type: ['string', 'null'] }, description: { type: ['string', 'null'] }, description_document: { type: ['object', 'null'] }, lessons: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, course_id: { type: 'string', format: 'uuid' }, title: { type: 'string' }, sequence: { type: 'integer' } } } } } } },
    StudentSchoolSummary: { type: 'object', description: 'Without teaching.student_schools.read only grade is returned.', additionalProperties: false, properties: { name: { type: 'string' }, status: { type: 'string', enum: ['enrolled'] }, grade: { type: ['string', 'null'] }, class: { type: ['string', 'null'] } } },
    PageStudentsOverviewData: { type: 'array', items: { type: 'object', required: ['id', 'name'], properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, notes: { type: ['string', 'null'] }, notes_document: { type: ['object', 'null'] }, external_link: { type: ['string', 'null'] }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' }, current_school: { anyOf: [{ $ref: '#/components/schemas/StudentSchoolSummary' }, { type: 'null' }] } } } },
    PageStudentProfileData: { type: 'object', required: ['id', 'name', 'enrollments', 'capabilities'], properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, notes: { type: ['string', 'null'] }, notes_document: { type: ['object', 'null'] }, external_link: { type: ['string', 'null'] }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' }, current_school: { anyOf: [{ $ref: '#/components/schemas/StudentSchoolSummary' }, { type: 'null' }] }, enrollments: { type: 'array', items: { type: 'object' } }, capabilities: { type: 'object', required: ['schools', 'personal', 'contacts', 'credentials'], additionalProperties: false, properties: { schools: { $ref: '#/components/schemas/StudentSectionCapability' }, personal: { $ref: '#/components/schemas/StudentSectionCapability' }, contacts: { $ref: '#/components/schemas/StudentSectionCapability' }, credentials: { $ref: '#/components/schemas/StudentSectionCapability' } } } } },
    StudentSectionCapability: { type: 'object', required: ['read', 'update'], additionalProperties: false, properties: { read: { type: 'boolean' }, update: { type: 'boolean' } } },
    StudentSensitiveProfile: { type: 'object', required: ['id'], additionalProperties: false, properties: { id: { type: 'string', format: 'uuid' }, gov_id: { type: ['string', 'null'] }, email: { type: ['string', 'null'], format: 'email' }, phone: { type: ['string', 'null'] }, residence_address: { type: ['string', 'null'] }, mailing_address: { type: ['string', 'null'] }, birthday: { type: ['string', 'null'], format: 'date' } } },
    StudentContactSensitiveData: { type: 'object', required: ['id', 'name'], additionalProperties: false, properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, relation: { type: ['string', 'null'] }, phone: { type: ['string', 'null'] }, email: { type: ['string', 'null'], format: 'email' }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' } } },
    StudentSchoolSensitiveData: { type: 'object', required: ['id', 'student_id', 'name'], additionalProperties: false, properties: { id: { type: 'string', format: 'uuid' }, student_id: { type: 'string', format: 'uuid' }, name: { type: 'string' }, status: { type: ['string', 'null'] }, grade: { type: ['string', 'null'] }, class: { type: ['string', 'null'] }, school_student_id: { type: ['string', 'null'] }, start_date: { type: ['string', 'null'] }, end_date: { type: ['string', 'null'] }, time_zone: { type: ['string', 'null'] }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' } } },
    PageStudentPrivateDetailsData: { type: 'object', required: ['student'], properties: { student: { $ref: '#/components/schemas/StudentSensitiveProfile' } } },
    StudentCredentialSensitiveData: { type: 'array', items: { type: 'object', required: ['id', 'student_id', 'platform'], properties: { id: { type: 'string', format: 'uuid' }, student_id: { type: 'string', format: 'uuid' }, platform: { type: 'string' }, username: { type: ['string', 'null'] }, password: { type: ['string', 'null'], writeOnly: false }, url: { type: ['string', 'null'] }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' } } } },
    PageStudentReportsData: { type: 'object', required: ['student', 'enrollments'], properties: { student: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, name: { type: 'string' } } }, enrollments: { type: 'array', items: { type: 'object' } } } },
    IncompleteReportPageItem: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'reportId', 'enrollmentId', 'occurrenceId', 'sessionId', 'studentName', 'className', 'classroomName', 'date', 'content', 'lessonId', 'missingContent', 'missingLesson', 'missingProgress', 'missingParticipation', 'missingBehavior', 'isIncomplete', 'isMissing'],
      properties: {
        id: { type: 'string', format: 'uuid' }, reportId: { type: 'string', format: 'uuid' },
        enrollmentId: { type: 'string', format: 'uuid' }, occurrenceId: { type: 'string', format: 'uuid' },
        sessionId: { type: 'string', format: 'uuid' }, classroomId: { type: ['string', 'null'], format: 'uuid' },
        studentName: { type: 'string' }, courseId: { type: ['string', 'null'], format: 'uuid' },
        className: { type: 'string' }, classroomName: { type: 'string' }, date: { type: 'string', format: 'date' },
        timeZone: { type: ['string', 'null'] }, startTime: { type: ['string', 'null'] }, endTime: { type: ['string', 'null'] },
        content: { type: 'string' }, contentDocument: { type: ['object', 'null'] }, lessonId: { type: ['string', 'null'], format: 'uuid' },
        missingContent: { type: 'boolean' }, missingLesson: { type: 'boolean' }, missingProgress: { type: 'boolean' },
        missingParticipation: { type: 'boolean' }, missingBehavior: { type: 'boolean' }, isIncomplete: { type: 'boolean', const: true }, isMissing: { type: 'boolean', const: false },
        isCompleted: { type: ['boolean', 'null'] }, progressLetter: { type: ['string', 'null'] }, attendanceStatus: { type: 'string' },
        absenceReason: { type: ['string', 'null'] }, classParticipation: { type: ['number', 'null'] }, classroomBehavior: { type: ['number', 'null'] },
        contactNotes: { type: ['string', 'null'] }, classNotes: { type: ['string', 'null'] }, externalLink: { type: ['string', 'null'] },
        version: { type: ['integer', 'null'] }, updatedAt: { type: ['string', 'null'], format: 'date-time' },
      },
    },
    IncompleteReportsPageData: { type: 'array', items: { $ref: '#/components/schemas/IncompleteReportPageItem' } },
    PageTeachersOverviewData: { type: 'object', required: ['teachers', 'statistics'], properties: { teachers: { type: 'array', items: { type: 'object', required: ['id', 'name'], properties: { id: { type: 'string', format: 'uuid' }, user_id: { type: ['string', 'null'], format: 'uuid' }, name: { type: 'string' }, bio: { type: ['string', 'null'] }, bio_document: { type: ['object', 'null'] }, created_at: { type: 'string', format: 'date-time' }, updated_at: { type: ['string', 'null'], format: 'date-time' } } } }, statistics: { type: 'object', required: ['totalTeachers', 'linkedAccounts', 'unlinkedAccounts', 'completeProfiles'], properties: { totalTeachers: { type: 'integer' }, linkedAccounts: { type: 'integer' }, unlinkedAccounts: { type: 'integer' }, completeProfiles: { type: 'integer' } } } } },
    PageTeacherPrivateDetailsData: { type: 'object', required: ['teacher', 'credentials'], properties: { teacher: { type: 'object' }, credentials: { type: 'array', items: { type: 'object' } } } },
    PageClassSessionWorkspaceData: { type: 'object', required: ['session', 'enrollments', 'teachers'], properties: { session: { type: 'object', description: 'Session details including roster_date and current_enrollments' }, enrollments: { type: 'array', items: { type: 'object' }, description: 'Enrollments active on the requested roster date' }, teachers: { type: 'array', items: { type: 'object', properties: { id: { type: 'string', format: 'uuid' }, user_id: { type: ['string', 'null'], format: 'uuid' }, name: { type: 'string' } } } } } },
  }
  return {
    openapi: '3.1.0', info: { title: 'EduLog API', version: '1.0.0' }, servers: [{ url: '/' }], paths,
    components: {
      securitySchemes: { cookieAuth: { type: 'apiKey', in: 'cookie', name: 'edulog_access' }, bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, extensionToken: { type: 'http', scheme: 'bearer', bearerFormat: '64-character hex integration token' } },
      parameters: { ResourceId: { name: 'id', in: 'path', required: true, schema: { type: 'string', format: 'uuid' } }, Filters: { name: 'filters', in: 'query', description: 'JSON array of allowlisted field filters', schema: { type: 'string', maxLength: 8000 } }, Or: { name: 'or', in: 'query', description: 'Allowlisted PostgREST OR expression', schema: { type: 'string', maxLength: 2000 } }, Limit: { name: 'limit', in: 'query', schema: { type: 'integer', minimum: 1, maximum: 100, default: 25 } }, Offset: { name: 'offset', in: 'query', schema: { type: 'integer', minimum: 0, default: 0 } }, Sort: { name: 'sort', in: 'query', schema: { type: 'string' } }, Search: { name: 'search', in: 'query', schema: { type: 'string' } }, Status: { name: 'status', in: 'query', schema: { type: 'string' } }, ...Object.fromEntries(['teaching_id', 'course_id', 'classroom_id', 'class_session_id', 'class_occurrence_id', 'lesson_id', 'student_id', 'teacher_id', 'instructor_id', 'user_id', 'enrollment_id', 'occurrence_report_id', 'entity_type', 'entity_id', 'entity_ids', 'template_type', 'scope_type', 'scope_entity_id'].map((field) => [field, { name: field, in: 'query', schema: field === 'scope_entity_id' ? copyScopeEntity : { type: 'string', ...(field.endsWith('_id') ? { format: 'uuid' } : {}), ...(field === 'entity_ids' ? { description: 'Comma-separated UUIDs' } : {}) } }])), IdempotencyKey: { name: 'Idempotency-Key', in: 'header', required: true, schema: { type: 'string', minLength: 8, maxLength: 255 } } },
      schemas: { ...specializedSchemas, ...pageResponseSchemas, Envelope: { type: 'object', required: ['data', 'meta', 'request_id', 'trace_id'], properties: { data: {}, meta: { type: 'object' }, request_id: { type: 'string' }, trace_id: { type: 'string' } } }, Error: { type: 'object', required: ['error'], properties: { error: { type: 'object', required: ['code', 'message', 'request_id', 'trace_id'], properties: { code: { type: 'string' }, message: { type: 'string' }, request_id: { type: 'string' }, trace_id: { type: 'string' }, fields: { type: 'object' }, details: { type: 'object', properties: { reason: { type: 'string' } } } } } } }, OccurrenceGenerationMutation: runtimeDocument(occurrenceGenerationSchema), ClassSessionMutation: runtimeDocument(sessionSchema), LoginRequest: { type: 'object', required: ['email', 'password'], additionalProperties: false, properties: { email: { type: 'string', format: 'email' }, password: { type: 'string', minLength: 1 } } }, EmailChangeRequest: { type: 'object', required: ['current_password', 'email'], additionalProperties: false, properties: { current_password: { type: 'string', minLength: 1 }, email: { type: 'string', format: 'email', maxLength: 320 } } }, PasswordChangeRequest: { type: 'object', required: ['current_password', 'new_password', 'confirm_password'], additionalProperties: false, properties: { current_password: { type: 'string', minLength: 1 }, new_password: { type: 'string', minLength: 8 }, confirm_password: { type: 'string', minLength: 8 } } }, SingleLessonTransferMutation: runtimeDocument(transferBody) },
      responses: {
        Envelope: { description: 'EduLog API response envelope', content: { 'application/json': { schema: { $ref: '#/components/schemas/Envelope' } } } },
        ...Object.fromEntries(Object.entries({ BadRequest: 'Invalid request', Unauthorized: 'Authentication required', Forbidden: 'Permission denied', NotFound: 'Resource not found', Conflict: 'Resource conflict', PayloadTooLarge: 'Payload too large', UnprocessableEntity: 'Validation failed', RateLimited: 'Rate limit exceeded', InternalError: 'Unexpected error' }).map(([name, description]) => [name, { description, content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } }]))
      }
    }
  }
}
