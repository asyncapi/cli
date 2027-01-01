#!/usr/bin/env bash
set -eu

entrypoint="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/entrypoint.sh"
temp_dir=$(mktemp -d)
trap 'rm -rf "$temp_dir"' EXIT

mkdir -p "$temp_dir/workspace"
export GITHUB_WORKSPACE="$temp_dir/workspace"
export MOCK_ARGS="$temp_dir/args"

asyncapi() {
  if [[ "$1" == "--version" ]]; then
    printf '@asyncapi/cli/6.3.1 linux-x64 node-v24\n'
  else
    printf '%s\n' "$@" > "$MOCK_ARGS"
  fi
}

git() { return 0; }
npm() { echo "Unexpected npm installation: $*" >&2; return 98; }

export -f asyncapi git npm

touch "$GITHUB_WORKSPACE/spec.yaml"

# Empty output must omit the output flag.
bash "$entrypoint" '' convert spec.yaml '' '' '' '' ''

printf '%s\n' convert "$GITHUB_WORKSPACE/spec.yaml" > "$temp_dir/expected"
diff -u "$temp_dir/expected" "$MOCK_ARGS"

# Explicit output must preserve the output flag.
bash "$entrypoint" '' convert spec.yaml '' '' 'converted/result.yaml' '' ''

printf '%s\n' convert "$GITHUB_WORKSPACE/spec.yaml" -o "$GITHUB_WORKSPACE/converted/result.yaml" > "$temp_dir/expected"
diff -u "$temp_dir/expected" "$MOCK_ARGS"

# Preserve output directory creation.
[[ -d "$GITHUB_WORKSPACE/converted" ]]

# Generate command output handling must remain unchanged.
bash "$entrypoint" '' generate spec.yaml '' typescript 'generated' '' ''

printf '%s\n' generate models typescript "$GITHUB_WORKSPACE/spec.yaml" -o "$GITHUB_WORKSPACE/generated" > "$temp_dir/expected"
diff -u "$temp_dir/expected" "$MOCK_ARGS"
