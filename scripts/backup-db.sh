#!/usr/bin/env bash
# Encrypted copy of the linked database in the private R2 bucket, before migrations.
# The site worker serves only the hashes of its build, never backups/.
set -euo pipefail
: "${SUPABASE_DB_PASSWORD:?}" "${WRANGLER_JS:?}" "${GITHUB_RUN_ID:?}" "${GITHUB_RUN_ATTEMPT:?}"
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
supabase db dump --linked -f "$scratch/schema.sql" >/dev/null
supabase db dump --linked --data-only --use-copy -f "$scratch/data.sql" >/dev/null
grep -q 'CREATE TABLE' "$scratch/schema.sql"
grep -q '^COPY "public"."campaigns"' "$scratch/data.sql"
tar -C "$scratch" -czf "$scratch/plain.tgz" schema.sql data.sql
cipher=(openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -pass env:SUPABASE_DB_PASSWORD)
"${cipher[@]}" -salt -in "$scratch/plain.tgz" -out "$scratch/backup.enc"
key="dungeonspace-preview/backups/$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT.tgz.enc"
object() { (cd "$scratch" && node "$WRANGLER_JS" r2 object "$1" "$key" --remote --file "$2" >/dev/null); }
object put backup.enc
object get copy.enc
# Read back from R2 and decrypt, so that a damaged copy stops the release.
"${cipher[@]}" -d -in "$scratch/copy.enc" | cmp - "$scratch/plain.tgz"
echo "Copia cifrata verificata: $key ($(stat -c %s "$scratch/backup.enc") byte)"
