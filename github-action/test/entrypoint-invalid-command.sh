#!/usr/bin/env bash
set -eu

entrypoint="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/entrypoint.sh"
temp_dir=$(mktemp -d)
trap 'rm -rf "$temp_dir"' EXIT
mkdir -p "$temp_dir/workspace"
export GITHUB_WORKSPACE="$temp_dir/workspace"

asyncapi() {
  if [[ "$1" == "--version" ]]; then
    printf '@asyncapi/cli/6.3.1 linux-x64 node-v24\n'
  fi
}
git() { return 0; }
npm() { echo "Unexpected npm installation: $*" >&2; return 98; }
export -f asyncapi git npm

status=0
output=$(bash "$entrypoint" '' not-a-command 'spec.yaml' '' '' output '' '' 2>&1) || status=$?

if [[ $status -ne 1 || "$output" != *"Invalid command:"* ]]; then
  printf 'Expected invalid command to fail with exit 1; got %s\n%s\n' "$status" "$output" >&2
  exit 1
fi

touch "$GITHUB_WORKSPACE/spec.yaml"
bash "$entrypoint" '' validate 'spec.yaml' '' '' output '' ''
bash "$entrypoint" '' custom 'spec.yaml' '' '' output '' 'validate spec.yaml'
