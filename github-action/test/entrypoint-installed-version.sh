#!/usr/bin/env bash
set -eu

entrypoint="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/entrypoint.sh"
temp_dir=$(mktemp -d)
trap 'rm -rf "$temp_dir"' EXIT

mkdir -p "$temp_dir/workspace"
export GITHUB_WORKSPACE="$temp_dir/workspace"
export NPM_LOG="$temp_dir/npm.log"
export MOCK_VERSION_FAIL=0

asyncapi() {
  if [[ "$1" == "--version" ]]; then
    [[ "$MOCK_VERSION_FAIL" == 0 ]] || return 1
    printf '@asyncapi/cli/6.3.1 linux-x64 node-v24\n'
  fi
}

git() { return 0; }

npm() {
  printf '%s\n' "$*" >> "$NPM_LOG"
  MOCK_VERSION_FAIL=0
}

export -f asyncapi git npm

touch "$GITHUB_WORKSPACE/spec.yaml"

# Matching version must not trigger installation.
bash "$entrypoint" 6.3.1 validate spec.yaml '' '' output '' ''

if [[ -e "$NPM_LOG" ]]; then
  echo 'An already-installed matching CLI version was reinstalled' >&2
  cat "$NPM_LOG" >&2
  exit 1
fi

# Different version must trigger installation.
bash "$entrypoint" 6.3.0 validate spec.yaml '' '' output '' ''

printf '%s\n' 'install -g @asyncapi/cli@6.3.0' > "$temp_dir/expected"
diff -u "$temp_dir/expected" "$NPM_LOG"

# Failed version detection must trigger installation.
rm "$NPM_LOG"
export MOCK_VERSION_FAIL=1

bash "$entrypoint" 6.3.1 validate spec.yaml '' '' output '' ''

printf '%s\n' 'install -g @asyncapi/cli@6.3.1' > "$temp_dir/expected"
diff -u "$temp_dir/expected" "$NPM_LOG"
