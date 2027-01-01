#!/usr/bin/env bash
set -eu

entrypoint="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/entrypoint.sh"
temp_dir=$(mktemp -d)
trap 'rm -rf "$temp_dir"' EXIT

mkdir -p "$temp_dir/workspace"
export MOCK_ARGS="$temp_dir/args"
export GIT_ARGS="$temp_dir/git-args"

asyncapi() {
  if [[ "$1" == "--version" ]]; then
    printf '@asyncapi/cli/6.3.1 linux-x64 node-v24\n'
  else
    printf '%s\n' "$@" > "$MOCK_ARGS"
  fi
}

git() {
  printf '%s\n' "$@" > "$GIT_ARGS"
}

npm() {
  echo "Unexpected npm installation: $*" >&2
  return 98
}

export -f asyncapi git npm

cd "$temp_dir/workspace"
workdir=$(pwd)
touch spec.yaml

check_args() {
  local expected_workdir="$1"

  printf '%s\n' validate "$expected_workdir/spec.yaml" > "$temp_dir/expected"
  diff -u "$temp_dir/expected" "$MOCK_ARGS"

  printf '%s\n' config --global --add safe.directory "$expected_workdir" > "$temp_dir/expected"
  diff -u "$temp_dir/expected" "$GIT_ARGS"
}

# Unset workspace falls back to the current directory.
unset GITHUB_WORKSPACE
bash "$entrypoint" '' validate spec.yaml '' '' output '' ''
check_args "$workdir"

# Empty workspace falls back to the current directory.
GITHUB_WORKSPACE='' bash "$entrypoint" '' validate spec.yaml '' '' output '' ''
check_args "$workdir"

# Explicit workspace continues to take precedence.
explicit_workspace="$temp_dir/explicit-workspace"
mkdir -p "$explicit_workspace"
touch "$explicit_workspace/spec.yaml"

GITHUB_WORKSPACE="$explicit_workspace" bash "$entrypoint" '' validate spec.yaml '' '' output '' ''
check_args "$explicit_workspace"
