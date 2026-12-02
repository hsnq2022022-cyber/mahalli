#!/usr/bin/env bash
# Restore drill: decrypt a stored backup with the OFFLINE private key and prove it restores (docs/BACKUP.md).
#   AGE_IDENTITY=/path/to/key.txt ops/backup/restore_drill.sh <dir> <stamp> <admin-url-of-scratch-server>
# Checks the sha256 of the encrypted files against the manifest first (tampering / corruption), then decrypts into
# a private temp directory, restores into a fresh scratch database and compares counts and fingerprints.
set -euo pipefail
umask 077
DIR=${1:?backup directory}; STAMP=${2:?stamp}; ADMIN=${3:?scratch server url}
: "${AGE_IDENTITY:?AGE_IDENTITY (private key file) is required}"
HERE=$(cd "$(dirname "$0")" && pwd)
MAN="$DIR/$STAMP-manifest.json"
WORK=$(mktemp -d); trap 'rm -rf "$WORK"' EXIT
for part in public auth; do
  f="$DIR/$STAMP-$part.dump.age"
  want=$(jq -r ".files.$part.sha256" "$MAN"); got=$(sha256sum "$f" | cut -d' ' -f1)
  [ "$want" = "$got" ] || { echo "{\"ok\":false,\"error\":\"$part archive checksum mismatch (corrupted or altered)\"}"; exit 1; }
  age -d -i "$AGE_IDENTITY" -o "$WORK/$part.dump" "$f" 2>/dev/null || { echo "{\"ok\":false,\"error\":\"cannot decrypt $part archive\"}"; exit 1; }
done
"$HERE/restore_check.sh" "$WORK/public.dump" "$WORK/auth.dump" "$MAN" "$ADMIN"
