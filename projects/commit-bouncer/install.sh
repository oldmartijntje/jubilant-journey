#!/usr/bin/env bash
# Hire the Commit Bouncer for a repo:   ./install.sh /path/to/some/repo [--force]
# Copies bouncer.py into that repo's hooks folder as commit-msg. Touches nothing else.
set -euo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
target="${1:-}"
force="${2:-}"

if [[ -z "$target" ]]; then
  echo "usage: $0 /path/to/repo [--force]" >&2
  exit 2
fi
if ! top="$(git -C "$target" rev-parse --show-toplevel 2>/dev/null)"; then
  echo "The Bouncer looked at '$target' and saw no club there (not a git repo)." >&2
  exit 1
fi

# The museum has its own staff. The Bouncer is never hired for the museum's own front door.
museum="$(git -C "$HERE" rev-parse --show-toplevel 2>/dev/null || true)"
if [[ -n "$museum" && "$(cd "$top" && pwd -P)" == "$(cd "$museum" && pwd -P)" ]]; then
  echo "Refusing: that's the museum itself. The Bouncer only works private parties (demo repos)." >&2
  exit 3
fi

hooks="$(cd "$top" && git rev-parse --git-path hooks)"
[[ "$hooks" = /* ]] || hooks="$top/$hooks"
mkdir -p "$hooks"
dest="$hooks/commit-msg"

if [[ -e "$dest" ]] && ! grep -q "The Commit Bouncer" "$dest" && [[ "$force" != "--force" ]]; then
  echo "There's already someone on the door ($dest). Pass --force to replace them (they get a .before-bouncer backup)." >&2
  exit 4
fi
if [[ -e "$dest" ]] && ! grep -q "The Commit Bouncer" "$dest"; then
  cp "$dest" "$dest.before-bouncer"
fi

cp "$HERE/bouncer.py" "$dest"
chmod +x "$dest"
echo "The Commit Bouncer is now on the door at $top"
echo "  (hook: $dest; to let him go: rm \"$dest\")"
