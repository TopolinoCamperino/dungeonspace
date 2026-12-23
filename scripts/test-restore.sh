#!/usr/bin/env bash
# Synthetic CI stack only. Do not connect to a linked project.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
test "${DS_CI_PROJECT:?}" = "dungeonspace-ci-${GITHUB_RUN_ID:?}-${GITHUB_RUN_ATTEMPT:?}"
db="supabase_db_$DS_CI_PROJECT"
run() { docker exec -i "$db" "$@"; }
sql() { run psql -XqAt -U postgres -d "$1" -v ON_ERROR_STOP=1 -c "$2"; }
test "$(sql postgres "select count(*) from public.campaigns where name='Access test'")" = 1
scratch=$(mktemp -d)
trap 'rm -f "$scratch/asset.png" "$scratch/snapshot"; rmdir "$scratch"' EXIT
start=$SECONDS
# A separate copy of the raster, independent of the database snapshot.
sql postgres "select encode(original,'hex') from ds_private.maps order by id" | xxd -r -p > "$scratch/asset.png"
test -s "$scratch/asset.png"
run pg_dump -U postgres -Fc --no-owner --no-acl -n public -n ds_private -d postgres > "$scratch/snapshot"
run createdb -U postgres check_restore
# Stream only synthetic users and identities into the isolated database.
# No Auth sessions, provider configuration or credential files on the runner.
sql check_restore 'create schema ds_private; create schema auth'
run pg_dump -U postgres --no-owner --no-acl --section=pre-data --section=data -t auth.users -t auth.identities -d postgres |
  run psql -Xq -U postgres -d check_restore -v ON_ERROR_STOP=1 >/dev/null
tables=(public.campaigns public.profiles public.memberships ds_private.invites ds_private.messages ds_private.catalog ds_private.campaign_sources ds_private.maps ds_private.table_events ds_private.sessions ds_private.sheets ds_private.journal ds_private.combat ds_private.pieces ds_private.plans ds_private.published ds_private.views)
for table in "${tables[@]}"; do
  run pg_restore -U postgres --no-owner --no-acl --section=pre-data --section=data --exit-on-error -t "${table#*.}" -n "${table%.*}" -d check_restore < "$scratch/snapshot"
done
for table in "${tables[@]}" auth.users auth.identities; do
  check="select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]')::text from $table t"
  source_hash=$(sql postgres "$check" | sha256sum)
  restored_hash=$(sql check_restore "$check" | sha256sum)
  test "$source_hash" = "$restored_hash"
done
sql check_restore "select encode(original,'hex') from ds_private.maps order by id" | xxd -r -p | cmp - "$scratch/asset.png"
test "$(sql check_restore "select count(distinct u.id) from auth.users u join auth.identities i on i.user_id=u.id and i.provider='email' join public.profiles p on p.id=u.id join public.campaigns c on c.name='Access test' where u.email_confirmed_at is not null and (u.id=c.owner_id or exists(select from public.memberships m where m.user_id=u.id and m.campaign_id=c.id))")" = 3
echo "Verifica ripristino identità, dati e asset sintetici in $((SECONDS-start)) s"
