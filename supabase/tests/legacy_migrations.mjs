// The extension contract tests replay individual 1000xxx migrations, which
// were consolidated into the 2000001-2000005 baseline. They read the archived
// files: 1000189 and 1000190 from supabase/migrations/legacy/, the rest from
// the v2.0.0-alpha.12 tag (fetched once if the checkout does not have it).
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

const LEGACY_TAG = 'v2.0.0-alpha.12'
const repoRoot = fileURLToPath(new URL('../../', import.meta.url))
const git = args => execFileSync('git', ['-C', repoRoot, ...args], { encoding: 'utf8', shell: false, maxBuffer: 16 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] }) // NOSONAR: This test helper intentionally uses the caller's Git installation; arguments are passed without a shell.
let tagReady = false

/** A file as it was at the v2.0.0-alpha.12 tag, by repository path. */
export function readAtLegacyTag(path) {
  if (!tagReady) {
    try { git(['rev-parse', '--verify', '--quiet', `refs/tags/${LEGACY_TAG}`]) }
    catch { git(['fetch', '--depth=1', 'origin', 'tag', LEGACY_TAG, '--no-tags']) }
    tagReady = true
  }
  return git(['show', `${LEGACY_TAG}:${path}`])
}

export function readLegacyMigration(name) {
  const bridge = new URL(`../migrations/legacy/${name}`, import.meta.url)
  if (existsSync(bridge)) return readFileSync(bridge, 'utf8')
  return readAtLegacyTag(`supabase/migrations/${name}`)
}
