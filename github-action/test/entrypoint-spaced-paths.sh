#!/usr/bin/env bash
set -eu

entrypoint="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/entrypoint.sh"
temp_dir=$(mktemp -d)
trap 'rm -rf "$temp_dir"' EXIT

export GITHUB_WORKSPACE="$temp_dir/work space"
export MOCK_ARGS="$temp_dir/args"

mkdir -p "$GITHUB_WORKSPACE"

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

touch "$GITHUB_WORKSPACE/my spec.yaml"

spec="$GITHUB_WORKSPACE/my spec.yaml"
output="$GITHUB_WORKSPACE/generated docs"

check_args() {
  printf '%s\n' "$@" > "$temp_dir/expected"
  diff -u "$temp_dir/expected" "$MOCK_ARGS"
}

bash "$entrypoint" '' validate 'my spec.yaml' '' '' 'generated docs' '--ruleset "my rules.yaml"' ''
check_args validate "$spec" --ruleset 'my rules.yaml'

bash "$entrypoint" '' optimize 'my spec.yaml' '' '' 'generated docs' '--no-tty' ''
check_args optimize "$spec" --no-tty

bash "$entrypoint" '' generate 'my spec.yaml' '' typescript 'generated docs' '' ''
check_args generate models typescript "$spec" -o "$output"

bash "$entrypoint" '' generate 'my spec.yaml' 'templates/my template' '' 'generated docs' '' ''
check_args generate fromTemplate "$spec" 'templates/my template' -o "$output"

bash "$entrypoint" '' convert 'my spec.yaml' '' '' 'generated docs' '' ''
check_args convert "$spec" -o "$output"

# Verify developer mode with spaces in the executable path.
mkdir "$GITHUB_WORKSPACE/bin"

cat > "$GITHUB_WORKSPACE/bin/run" <<'MOCK'
#!/usr/bin/env bash
if [[ "$1" == "--version" ]]; then
  printf '@asyncapi/cli/6.3.1 linux-x64 node-v24\n'
else
  printf '%s\n' "$@" > "$MOCK_ARGS"
fi
MOCK

chmod +x "$GITHUB_WORKSPACE/bin/run"

bash "$entrypoint" '' validate 'my spec.yaml' '' '' 'generated docs' '' ''
check_args validate "$spec"
