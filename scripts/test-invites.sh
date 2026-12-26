#!/usr/bin/env bash
# Disposable Supabase instance on the CI runner only.
set -euo pipefail
export PGHOST=127.0.0.1 PGPORT=54322 PGUSER=postgres PGDATABASE=postgres PGPASSWORD=postgres
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/access.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/pending_invites.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/table.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/owner.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/compendium.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/sessions.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/journal.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/sheets.sql
for suite in create_campaign default_compendium board scenes compendium_pages origins spells characters; do
  psql -X -v ON_ERROR_STOP=1 -f "supabase/tests/$suite.sql"
done
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/pieces.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/chat.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/combat.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/maps.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/plans.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/published.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/fog.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/sources.sql
psql -X -v ON_ERROR_STOP=1 -f supabase/tests/resources.sql
token=$(psql -XqAt -v ON_ERROR_STOP=1 <<'SQL'
insert into auth.users(id,email,email_confirmed_at) values
('20000000-0000-0000-0000-000000000001','owner@example.test',now()),
('20000000-0000-0000-0000-000000000002','race@example.test',now());
select ds_private.bootstrap('20000000-0000-0000-0000-000000000001','Race') as cid \gset
set role authenticated;
set request.jwt.claim.sub = '20000000-0000-0000-0000-000000000001';
select code from public.invite_member(:'cid','race@example.test');
SQL
)
token=${token%$'\r'}
redeem() {
  psql -XqAt -v ON_ERROR_STOP=1 -v token="$token" <<'SQL'
begin;
set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-0000-0000-000000000002';
select public.redeem_invite(:'token');
select pg_sleep(0.5);
commit;
SQL
}
dir=$(mktemp -d)
redeem >"$dir/a" 2>&1 & first=$!
redeem >"$dir/b" 2>&1 & second=$!
wins=0
if wait "$first"; then wins=$((wins+1)); fi
if wait "$second"; then wins=$((wins+1)); fi
test "$wins" = 1
grep -q 'Invito non valido' "$dir/a" "$dir/b"
test "$(psql -XqAt -c 'select count(*) from public.memberships' | tr -d '\r')" = 1
echo 'Un solo riscatto riuscito'
