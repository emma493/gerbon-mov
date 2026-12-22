#!/usr/bin/env bash
# Usage: bash test/smoke.sh https://gerbonmovies.site
BASE="${1:?give the site address}"; fail=0
check() { # name, expected status pattern, curl args...
  local name="$1" want="$2"; shift 2
  local got; got=$(curl -s -o /dev/null -w '%{http_code}' "$@")
  if [[ "$got" =~ ^($want)$ ]]; then echo "ok   $name ($got)"; else echo "FAIL $name: got $got, want $want"; fail=1; fi
}
check "health"            200         "$BASE/api/health"
check "feed"              200         "$BASE/api/feed"
for p in videos creators users online events stats kvlist/daily_analytics; do
  check "admin $p"        200         "$BASE/api/admin/$p"
done
for p in "" vidadmins vidadmins/creators vidadmins/videos vidadmins/upload vidadmins/users vidadmins/analytics; do
  check "page /$p"        200         "$BASE/$p"
done
check "secrets not served" 404        "$BASE/Turso/turso.txt"
check "cross-site blocked" 404        -X POST "$BASE/api/like" -H 'Origin: https://example.com' -d '{}'
exit $fail
