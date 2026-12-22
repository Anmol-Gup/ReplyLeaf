#!/usr/bin/env bash
# Publishes the replyleaf/ folder to the ReplyLeaf GitHub repo (remote "replyleaf") as one new commit on top of the
# remote's current main. Run it from anywhere inside the myprojects repo AFTER committing your changes there.
#
# Why this exists: this folder used to be called wa-ai-assistant/, so `git subtree split` no longer lines up with the
# remote's history. Building the commit from the folder's tree on top of the remote head always fast-forwards,
# never rewrites the remote, and never needs a force push.
#
#   scripts/push-to-remote.sh --dry-run   show what would be pushed, change nothing
#   scripts/push-to-remote.sh             push (commit message = the subject of your latest local commit)
set -euo pipefail

REMOTE=replyleaf
BRANCH=main
DRY=0; [ "${1:-}" = "--dry-run" ] && DRY=1

cd "$(git rev-parse --show-toplevel)"
git rev-parse --verify -q "HEAD:replyleaf" >/dev/null || { echo "No replyleaf/ folder is committed at HEAD. Commit first."; exit 1; }

if [ -n "$(git status --porcelain --untracked-files=no -- replyleaf)" ]; then
  echo "Warning: replyleaf/ has uncommitted changes to tracked files. They will NOT be pushed:"
  git status --short --untracked-files=no -- replyleaf | head
fi

for attempt in 1 2 3; do
  GIT_SSH_COMMAND="ssh -o ConnectTimeout=15 -o BatchMode=yes" git fetch -q "$REMOTE" "$BRANCH" && break
  [ "$attempt" = 3 ] && { echo "Could not reach GitHub after 3 tries (SSH). Try again in a minute."; exit 1; }
  echo "Fetch attempt $attempt failed, retrying..."; sleep 4
done
PARENT=$(git rev-parse FETCH_HEAD)
TREE=$(git rev-parse "HEAD:replyleaf")

if [ "$TREE" = "$(git rev-parse "$PARENT^{tree}")" ]; then
  echo "Remote already has exactly this content. Nothing to push."; exit 0
fi

echo "Files that would change on $REMOTE/$BRANCH:"
git diff --stat --no-renames "$PARENT^{tree}" "$TREE" | tail -25
[ "$DRY" = 1 ] && { echo "(dry run: nothing pushed)"; exit 0; }

MSG=$(git log -1 --format=%s HEAD)
NEW=$(git commit-tree "$TREE" -p "$PARENT" -m "$MSG")
for attempt in 1 2; do
  if GIT_SSH_COMMAND="ssh -o ConnectTimeout=15 -o BatchMode=yes" timeout 90 git push "$REMOTE" "$NEW:refs/heads/$BRANCH"; then
    echo "Pushed $NEW to $REMOTE/$BRANCH"; exit 0
  fi
  echo "Push attempt $attempt failed."; sleep 3
done
echo "Push failed twice. Check your SSH access to GitHub and run again."; exit 1
