import { assert } from 'https://deno.land/std@0.177.1/testing/asserts.ts'

const entrypoint = await Deno.readTextFile(new URL('../../app/nginx/docker-entrypoint.d/05-edulog-runtime.envsh', import.meta.url))
const nginxProxy = await Deno.readTextFile(new URL('../volumes/proxy/nginx/supabase-nginx.conf.tpl', import.meta.url))
const caddyProxy = await Deno.readTextFile(new URL('../volumes/proxy/caddy/Caddyfile', import.meta.url))
const indexHtml = await Deno.readTextFile(new URL('../../app/index.html', import.meta.url))
const appTypes = await Deno.readTextFile(new URL('../../app/src/env.d.ts', import.meta.url))

const siteConfigSource = await Deno.readTextFile(new URL('../../app/src/config/siteConfig.ts', import.meta.url))

/** Public operator settings the site pages show; the only values nginx may hand the browser at runtime. */
const PUBLIC_SITE_SETTINGS = ['siteUrl', 'operatorName', 'contactEmail', 'privacyPolicyUrl', 'termsUrl', 'legalEffectiveDate']

Deno.test('the browser runtime config carries only public site settings', () => {
  const generator = entrypoint.match(/\nruntime_config_js\(\) \{\n([\s\S]*?)\n\}\n/)?.[1]
  assert(generator, 'the entrypoint must build /runtime-config.js in runtime_config_js()')
  const fields = [...generator.matchAll(/"(\w+)=\$\{/g)].map(match => match[1])
  assert(fields.length > 0, 'runtime_config_js() must list its fields as "name=${...}" pairs')
  assert(JSON.stringify(fields) === JSON.stringify(PUBLIC_SITE_SETTINGS), `runtime config fields must be exactly ${PUBLIC_SITE_SETTINGS.join(', ')}; got ${fields.join(', ')}`)
  // Only the site URL argument and EDULOG_* operator settings may be read: never keys, secrets or API selection.
  const variables = [...generator.matchAll(/"\w+=\$\{(\w+)/g)].map(match => match[1])
  for (const name of variables) {
    assert(name === '1' || /^EDULOG_(OPERATOR_NAME|CONTACT_EMAIL|PRIVACY_POLICY_URL|TERMS_URL|LEGAL_EFFECTIVE_DATE)$/.test(name), `runtime config must not read ${name}`)
  }
  const configType = siteConfigSource.match(/export interface SiteConfig \{([\s\S]*?)\n\}/)?.[1] ?? ''
  const typed = [...configType.matchAll(/^[ \t]*(\w+)\?:/gm)].map(match => match[1])
  assert(JSON.stringify(typed) === JSON.stringify(PUBLIC_SITE_SETTINGS), 'SiteConfig must read the same public settings the entrypoint writes')
})

Deno.test('the browser bundle carries no API selection and no Supabase credentials', () => {
  for (const key of ['VITE_API_V1_MODE', 'VITE_LEGACY_API_BASE_URL', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'VITE_SUPABASE_FUNCTIONS_BASE_URL']) {
    if (entrypoint.includes(key) || appTypes.includes(key)) {
      throw new Error(`Browser runtime must not expose ${key}`)
    }
  }
})

Deno.test('bundled nginx proxies do not log single-use email confirmation tokens', () => {
  for (const [name, config] of [['EduLog app', entrypoint], ['Supabase nginx', nginxProxy]]) {
    const block = config.match(/location = \/api\/auth\/confirm \{([^}]*)\}/)?.[1]
    assert(block, `${name} must declare an exact auth confirmation location`)
    assert(block.includes('access_log off;'), `${name} must not log the token_hash query`)
    assert(block.includes('error_log /dev/null emerg;'), `${name} must not write token-bearing proxy errors to a log`)
  }
})

Deno.test('bundled Caddy runtime logs redact single-use email confirmation tokens', () => {
  assert(caddyProxy.startsWith('{\n'), 'Caddy must put runtime logging options first')
  const globalOptions = caddyProxy.split('\n}\n', 1)[0]
  assert(globalOptions.includes('log default'), 'Caddy must filter the default runtime logger')
  assert(globalOptions.includes('output stderr'), 'Caddy must retain its runtime log destination')
  assert(globalOptions.includes('request>uri query'), 'Caddy must filter request URI query parameters')
  for (const key of ['token_hash', 'code', 'state']) {
    assert(globalOptions.includes(`replace ${key} REDACTED`), `Caddy must redact the ${key} query value while retaining other request diagnostics`)
  }
})
