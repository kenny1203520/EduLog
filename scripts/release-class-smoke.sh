#!/usr/bin/env bash
set -euo pipefail
export MSYS_NO_PATHCONV=1
api_image="${CLASS_SMOKE_API_IMAGE:-edulog-release-smoke:api}"
frontend_image="${CLASS_SMOKE_FRONTEND_IMAGE:-edulog-release-smoke:frontend}"
network="edulog-class-smoke-${RANDOM}-$$"
containers=()
cleanup() {
  for container in "${containers[@]}"; do docker rm -f "$container" >/dev/null 2>&1 || true; done
  docker network rm "$network" >/dev/null 2>&1 || true
}
trap cleanup EXIT
docker network create "$network" >/dev/null
run() {
  local name="$1"; shift
  containers+=("$network-$name")
  docker run -d --name "$network-$name" --network "$network" --network-alias "$name" "$@" >/dev/null
}
secret='edulog-local-release-class-smoke-signing-key'
run db -e POSTGRES_PASSWORD=postgres -v "$(pwd -W 2>/dev/null || pwd)/supabase:/edulog:ro" postgres:15
for attempt in {1..45}; do
  if docker exec "$network-db" pg_isready -U postgres -h 127.0.0.1 >/dev/null 2>&1; then break; fi
  if [[ "$attempt" == 45 ]]; then docker logs "$network-db"; exit 1; fi
  sleep 1
done
# -w: the test fixture piped below includes files relative to its directory.
sql() { docker exec -i -w /edulog/tests -e 'PGOPTIONS=-c client_min_messages=warning' "$network-db" psql -U postgres -v ON_ERROR_STOP=1 "$@"; }
sql < supabase/tests/postgres_bootstrap.sql
docker exec -e PGUSER=postgres -e PGPASSWORD=postgres -e PGHOST=127.0.0.1 -e PGDATABASE=postgres "$network-db" sh /edulog/migrate/migrate.sh >/dev/null
{
  sed 's/\r$//; /^SET LOCAL ROLE authenticated;/,$d' supabase/tests/scoped_teaching_access_integration.sql
  cat <<'SQL'
UPDATE public.class_session_teachers SET role_id = (SELECT id FROM public.roles WHERE code = 'assistant' AND domain = 'teaching' AND is_builtin)
WHERE teacher_id = '15800000-0000-4000-8000-0000000000f5';
UPDATE public.user_role_assignments SET role_id = (SELECT id FROM public.roles WHERE code = 'teaching_owner' AND domain = 'teaching' AND is_builtin)
WHERE user_id = '15800000-0000-4000-8000-000000000007';
INSERT INTO public.lessons(id,course_id,title,sequence) VALUES
 ('15800000-0000-4000-8000-0000000000a9','15800000-0000-4000-8000-0000000000d1','Smoke unit',1),
 ('15800000-0000-4000-8000-0000000000aa','15800000-0000-4000-8000-0000000000d1','Reference unit',2),
 ('15800000-0000-4000-8000-0000000000ac','15800000-0000-4000-8000-0000000000d2','Private source lesson',1);
INSERT INTO public.class_occurrences(id,class_session_id,occurrence_date,status,is_conducted) VALUES
 ('15800000-0000-4000-8000-000000000019','15800000-0000-4000-8000-0000000000e1',CURRENT_DATE-3,'completed',true);
INSERT INTO public.occurrence_reports(id,enrollment_id,class_occurrence_id,lesson_id,progress_letter,content,attendance_status)
VALUES ('15800000-0000-4000-8000-000000000025','15800000-0000-4000-8000-0000000000b1',
 '15800000-0000-4000-8000-000000000019','15800000-0000-4000-8000-0000000000aa','B','Legacy reference content','present');
INSERT INTO public.enrollments(id,student_id,course_id,classroom_id,class_session_id,status,start_date,lesson_number)
VALUES ('15800000-0000-4000-8000-0000000000b5','15800000-0000-4000-8000-0000000000a1','15800000-0000-4000-8000-0000000000d2',
 '15800000-0000-4000-8000-0000000000c2','15800000-0000-4000-8000-0000000000e2','regular',CURRENT_DATE-30,1);
INSERT INTO public.class_occurrences(id,class_session_id,occurrence_date,status,is_conducted,original_start_time,actual_start_time)
VALUES ('15800000-0000-4000-8000-00000000001a','15800000-0000-4000-8000-0000000000e2',CURRENT_DATE-2,'completed',true,'11:00','11:30');
INSERT INTO public.occurrence_reports(id,enrollment_id,class_occurrence_id,lesson_entries,content,attendance_status,class_notes)
VALUES ('15800000-0000-4000-8000-000000000026','15800000-0000-4000-8000-0000000000b5','15800000-0000-4000-8000-00000000001a',
 '[{"id":"15800000-0000-4000-8000-0000000000ab","enrollment_id":"15800000-0000-4000-8000-0000000000b1","course_id":"15800000-0000-4000-8000-0000000000d1","lesson_id":"15800000-0000-4000-8000-0000000000a9","is_completed":false,"progress_letter":"-D"},
   {"id":"15800000-0000-4000-8000-0000000000ad","enrollment_id":"15800000-0000-4000-8000-0000000000b5","course_id":"15800000-0000-4000-8000-0000000000d2","lesson_id":"15800000-0000-4000-8000-0000000000ac","is_completed":true,"progress_letter":"A-Z"}]',
 'Cross-course progress', 'present', 'private-source-history-note');
INSERT INTO public.class_occurrences(id,class_session_id,occurrence_date,status,is_conducted) VALUES
 ('15800000-0000-4000-8000-00000000001b','15800000-0000-4000-8000-0000000000e1',CURRENT_DATE-6,'completed',true),
 ('15800000-0000-4000-8000-00000000001c','15800000-0000-4000-8000-0000000000e1',CURRENT_DATE-5,'completed',true);
INSERT INTO public.occurrence_reports(id,enrollment_id,class_occurrence_id,attendance_status,class_notes_document)
VALUES ('15800000-0000-4000-8000-000000000027','15800000-0000-4000-8000-0000000000b1','15800000-0000-4000-8000-00000000001b','pending',
       '{"schemaVersion":1,"doc":{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"History notes only"}]}]}}'),
       ('15800000-0000-4000-8000-000000000028','15800000-0000-4000-8000-0000000000b1','15800000-0000-4000-8000-00000000001c','absent',NULL);
INSERT INTO public.students(id,name) VALUES ('15800000-0000-4000-8000-0000000000a3','Scope Student Three');
INSERT INTO public.enrollments(id,student_id,course_id,classroom_id,class_session_id,status,start_date,lesson_number)
VALUES ('15800000-0000-4000-8000-0000000000b3','15800000-0000-4000-8000-0000000000a3','15800000-0000-4000-8000-0000000000d1',
 '15800000-0000-4000-8000-0000000000c1','15800000-0000-4000-8000-0000000000e1','regular',CURRENT_DATE-30,1);
INSERT INTO public.students(id,name) VALUES ('15800000-0000-4000-8000-0000000000a4','Scope Makeup Student');
UPDATE public.class_sessions SET course_ids = array_append(course_ids, '15800000-0000-4000-8000-0000000000d1'::uuid)
WHERE id = '15800000-0000-4000-8000-0000000000e2';
INSERT INTO public.enrollments(id,student_id,course_id,classroom_id,class_session_id,status,start_date,lesson_number)
VALUES ('15800000-0000-4000-8000-0000000000b4','15800000-0000-4000-8000-0000000000a4','15800000-0000-4000-8000-0000000000d1',
 '15800000-0000-4000-8000-0000000000c2','15800000-0000-4000-8000-0000000000e2','regular',CURRENT_DATE-30,1);
INSERT INTO public.single_lesson_transfers(enrollment_id,source_occurrence_id,target_occurrence_id)
VALUES ('15800000-0000-4000-8000-0000000000b4','15800000-0000-4000-8000-000000000012','15800000-0000-4000-8000-000000000011');
COMMIT;
ALTER ROLE authenticator LOGIN PASSWORD 'postgres' NOINHERIT;
GRANT anon, authenticated, service_role TO authenticator;
SQL
} | sql >/dev/null
dates="$(sql -Atc 'select current_date-1, current_date+10')"
run rest -e PGRST_DB_URI=postgres://authenticator:postgres@db:5432/postgres \
  -e PGRST_DB_SCHEMAS=public -e PGRST_DB_ANON_ROLE=anon -e PGRST_JWT_SECRET="$secret" postgrest/postgrest:v14.18
# Stub only Auth /user; REST calls go to the real PostgREST and PostgreSQL.
run gateway -e SMOKE_SECRET="$secret" --entrypoint node "$api_image" -e '
const http=require("node:http"), crypto=require("node:crypto")
http.createServer(async (req,res)=>{
  const url=new URL(req.url,"http://gateway")
  if (url.pathname==="/auth/v1/user") {
    const token=req.headers.authorization?.split(" ")[1] || ""
    const [h,p,s]=token.split(".")
    if (!s || crypto.createHmac("sha256",process.env.SMOKE_SECRET).update(h+"."+p).digest("base64url")!==s) {res.writeHead(401).end();return}
    const {sub}=JSON.parse(Buffer.from(p,"base64url"))
    res.writeHead(200,{"content-type":"application/json"}).end(JSON.stringify({id:sub,email:"smoke@example.test",app_metadata:{},user_metadata:{},aud:"authenticated"}));return
  }
  if (!url.pathname.startsWith("/rest/v1/")) {res.writeHead(404).end();return}
  const headers={...req.headers}; delete headers.host
  const upstream=http.request("http://rest:3000"+url.pathname.slice(8)+url.search,{method:req.method,headers},response=>{res.writeHead(response.statusCode,response.headers);response.pipe(res)})
  upstream.on("error",()=>res.writeHead(502).end())
  req.pipe(upstream)
}).listen(8000)'
token() {
  SMOKE_SECRET="$secret" node -e '
    const c=require("node:crypto"); const b=o=>Buffer.from(JSON.stringify(o)).toString("base64url")
    const v=b({alg:"HS256",typ:"JWT"})+"."+b({role:process.argv[1],sub:process.argv[2],aud:"authenticated",exp:Math.floor(Date.now()/1000)+3600})
    console.log(v+"."+c.createHmac("sha256",process.env.SMOKE_SECRET).update(v).digest("base64url"))
  ' "$@"
}
run api -e SUPABASE_URL=http://gateway:8000 -e SUPABASE_ANON_KEY="$(token anon)" \
  -e SUPABASE_SERVICE_ROLE_KEY="$(token service_role)" -e SUPABASE_JWT_SECRET="$secret" \
  -e COOKIE_SECRET=release-smoke-cookie-secret-at-least-32-characters \
  -e EDULOG_WEB_BASE_URL=https://edulog.example.test -e API_ALLOWED_ORIGINS=https://edulog.example.test \
  -e COOKIE_SECURE=true -e RATE_LIMIT_STORE=supabase "$api_image"
run frontend "$frontend_image"
for attempt in {1..45}; do
  if docker exec "$network-frontend" wget -q -O /dev/null http://127.0.0.1:4173/api/healthz; then break; fi
  if [[ "$attempt" == 45 ]]; then docker logs "$network-api"; exit 1; fi
  sleep 1
done
export SMOKE_DATE="${dates%|*}" SMOKE_HOLIDAY="${dates#*|}"
for pair in 7:owner 2:teacher 5:assistant 4:outsider; do
  actor="15800000-0000-4000-8000-00000000000${pair%:*}"
  # The origin is confined to this private test network and uses synthetic credentials.
  docker exec -i -e SMOKE_DATE -e SMOKE_HOLIDAY -e ACTOR="${pair#*:}" -e TOKEN="$(token authenticated "$actor")" "$network-api" node --input-type=module - < scripts/release/class-smoke.mjs
done
sql >/dev/null <<'SQL'
BEGIN;
SELECT set_config('request.jwt.claim.role', 'service_role', true);
SELECT set_config('request.jwt.claim.sub', '15800000-0000-4000-8000-000000000001', true);
INSERT INTO public.class_session_teachers(class_session_id, teacher_id, role_id, effective_from)
SELECT '15800000-0000-4000-8000-0000000000e2', '15800000-0000-4000-8000-0000000000f2', id, CURRENT_DATE - 30
FROM public.roles WHERE code = 'teacher' AND domain = 'teaching' AND is_builtin;
COMMIT;
SQL
docker exec -i -e SMOKE_DATE -e ACTOR=makeup-teacher \
  -e TOKEN="$(token authenticated 15800000-0000-4000-8000-000000000002)" "$network-api" \
  node --input-type=module - < scripts/release/class-smoke.mjs
