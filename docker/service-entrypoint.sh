#!/bin/sh
set -eu
service="$1"
if [ "$service" != notifications ]; then
  node scripts/service.ts migrate "$service"
fi
if [ "$service" = auth ]; then
  node scripts/service.ts seed auth
fi
exec node scripts/service.ts start "$service"
