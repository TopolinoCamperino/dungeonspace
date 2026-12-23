#!/usr/bin/env bash
# Back up and migrate only when the linked database is behind this commit.
set -euo pipefail
plan=$(supabase db push --linked --dry-run 2>&1) || { echo "$plan"; exit 1; }
echo "$plan"
if grep -q 'Would push these migrations' <<<"$plan"; then
  bash "$(dirname "$0")/backup-db.sh"
  supabase db push --linked --yes
elif grep -q 'Remote database is up to date' <<<"$plan"; then
  echo "Nessuna migrazione, copia di sicurezza non necessaria"
else
  echo "::error::Stato delle migrazioni non riconosciuto"
  exit 1
fi
