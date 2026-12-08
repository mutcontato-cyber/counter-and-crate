#!/bin/sh
set -eu
umask 077
mkdir -p /var/backups/mutpdv-fiscal
file="/var/backups/mutpdv-fiscal/fiscal-$(date -u +%Y%m%d-%H%M%S).sqlite"
sqlite3 /var/lib/mutpdv-fiscal/fiscal.sqlite ".backup '$file'"
chmod 600 "$file"
# Backups contain encrypted records only. Preserve the encryption key separately.
