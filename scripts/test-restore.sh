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
start=$SECONDS
# A separate copy of the raster, independent of the database snapshot.
sql postgres "select encode(original,'hex') from ds_private.maps order by id" | xxd -r -p > "$scratch/asset.png"
test -s "$scratch/asset.png"
run pg_dump -U postgres -Fc --no-owner --no-acl -n public -n ds_private -d postgres > "$scratch/snapshot"
run createdb -U postgres check_restore
# Restore application data into a clean database without any Auth users or provider secrets.
sql check_restore 'create schema ds_private'
tables=(public.campaigns public.profiles public.memberships ds_private.invites ds_private.messages ds_private.catalog ds_private.campaign_sources ds_private.maps ds_private.table_events ds_private.sessions ds_private.sheets ds_private.journal ds_private.combat ds_private.pieces ds_private.plans ds_private.published ds_private.views)
for table in "${tables[@]}"; do
  run pg_restore -U postgres --no-owner --no-acl --section=pre-data --section=data --exit-on-error -t "${table#*.}" -n "${table%.*}" -d check_restore < "$scratch/snapshot"
  check="select coalesce(jsonb_agg(to_jsonb(t) order by to_jsonb(t)::text),'[]')::text from $table t"
  source_hash=$(sql postgres "$check" | sha256sum)
  restored_hash=$(sql check_restore "$check" | sha256sum)
  test "$source_hash" = "$restored_hash"
done
sql check_restore "select encode(original,'hex') from ds_private.maps order by id" | xxd -r -p | cmp - "$scratch/asset.png"
echo "Verifica ripristino dati e asset sintetici in $((SECONDS-start)) s"
