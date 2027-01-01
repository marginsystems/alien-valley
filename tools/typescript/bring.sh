#!/bin/sh
set -e
branch=${1:?usage: sh tools/typescript/bring.sh <branch from before the move> [name of the new branch]}
name=${2:-$branch-ts}
root=$(git rev-parse --show-toplevel)
base=$(git merge-base origin/main "$branch")
if git cat-file -e "$base:tsconfig.json" 2>/dev/null; then echo "$branch already starts from TypeScript, merge it as usual"; exit 1; fi
old=$(mktemp -d)/old
trap 'git -C "$root" worktree remove --force "$old" 2>/dev/null || true' EXIT
git worktree add -q --detach "$old" "$base"
node "$root/tools/typescript/convert.ts" "$old"
git -C "$old" commit -q -m "Convert the merge base of $branch"
converted=$(git -C "$old" rev-parse HEAD)
git -C "$old" checkout -q --detach "$branch"
node "$root/tools/typescript/convert.ts" "$old"
tree=$(git -C "$old" write-tree)
work=$(git commit-tree "$tree" -p "$converted" -m "Bring $branch to TypeScript")
git worktree remove --force "$old"
trap - EXIT
git switch --no-track -c "$name" origin/main
git cherry-pick "$work"
