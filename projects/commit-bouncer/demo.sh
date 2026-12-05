#!/usr/bin/env bash
# A night at the club: makes a throwaway repo in the system temp dir, hires the Bouncer,
# and sends a queue of commit messages to the door.   ./demo.sh  [--keep]
set -uo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
club="$(mktemp -d "${TMPDIR:-/tmp}/commit-bouncer-club.XXXXXX")"
[[ "${1:-}" == "--keep" ]] || trap 'rm -rf "$club"' EXIT

git init -q -b main "$club"
git -C "$club" config user.name "A Hopeful Guest"
git -C "$club" config user.email "guest@example.invalid"
git -C "$club" config commit.gpgsign false
"$HERE/install.sh" "$club" >/dev/null
echo "Tonight's club: $club"
echo "The Commit Bouncer is on the door. The queue forms..."
echo

queue=(
  "fix stuff"
  "wip"
  "Add the cloakroom"
  "tiny"
  "lol it works now"
  "MAKE THE MUSIC LOUDER"
  "add a dance floor to the basement"
  "Teach the bartender to make a decent negroni, garnish with orange peel, stir not shake"
  "Fix the coat hooks, please"
  "Tidy the velvet rope."
  "Polish the chandelier!!!"
  "Hang the portrait of the founder"
)
for msg in "${queue[@]}"; do
  echo "> git commit -m \"$msg\""
  git -C "$club" commit -q --allow-empty -m "$msg" || true
  echo
  sleep "${BOUNCER_DEMO_PAUSE:-0}"
done

echo "Who got in tonight:"
git -C "$club" log --format='  - %s' --reverse
echo
echo "Tally: $(tr '\n' ' ' < "$club/.git/commit-bouncer.tally")"
[[ "${1:-}" == "--keep" ]] && echo "(club kept at $club)"
exit 0
