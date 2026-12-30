import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { genericOperationsOf, resources } from './resources.js'

const source = join(import.meta.dirname, '../..')
const integrationTest = join(source, '../../supabase/tests/api_insert_returning_integration.sql')

/** Tables written with the caller's own rights, where the read policy also applies to the new row. */
function tablesInsertedAsUser() {
  const tables = new Set<string>()
  for (const definition of Object.values(resources)) {
    if (genericOperationsOf(definition).has('create')) tables.add(definition.table)
  }
  // These two are created by an RPC in resourceRouter; the SQL test calls the classroom one.
  tables.delete('classrooms')
  tables.delete('teachers')
  for (const file of readdirSync(source, { recursive: true, encoding: 'utf8' })) {
    if (!file.endsWith('.ts') || file.endsWith('.test.ts')) continue
    for (const match of readFileSync(join(source, file), 'utf8').matchAll(/req\.db!?\s*\.from\('(\w+)'\)\s*\.(?:insert|upsert)\(/g)) tables.add(match[1]!)
  }
  return tables
}

describe('inserts made as the signed-in user', () => {
  it('has a database test for every table', () => {
    const covered = new Set([...readFileSync(integrationTest, 'utf8').split('-- ---- Checks')[1]!.matchAll(/INSERT INTO public\.(\w+)/g)].map((match) => match[1]!))
    const tables = tablesInsertedAsUser()
    expect(tables).toContain('occurrence_reports')
    expect(tables).toContain('class_session_teachers')
    expect([...tables].filter((table) => !covered.has(table))).toEqual([])
  })
})
