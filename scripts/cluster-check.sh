#!/usr/bin/env bash
# Server-side validation of manifests against a real (throwaway) Kubernetes API server.
#
# Requires: docker, kind (https://kind.sigs.k8s.io) and kubectl on PATH.
#
#   scripts/cluster-check.sh                 # generate samples with the test suite and check them
#   scripts/cluster-check.sh my.yaml ...     # check your own files
#   KEEP_CLUSTER=1 scripts/cluster-check.sh  # keep the cluster for the next run (faster)
#   ALL=1 scripts/cluster-check.sh           # samples for every built-in kind, not just the common ones
#
# Every file is applied with `kubectl apply --dry-run=server --validate=strict`: nothing is created,
# but the API server runs full validation, defaulting and admission on it.
set -euo pipefail

CLUSTER=${CLUSTER:-k8s-wizard-check}
ROOT=$(cd "$(dirname "$0")/.." && pwd)

for tool in docker kind kubectl; do
  command -v "$tool" >/dev/null || { echo "error: '$tool' is not installed or not on PATH" >&2; exit 2; }
done

files=("$@")
if [ ${#files[@]} -eq 0 ]; then
  samples=$(mktemp -d)
  echo "==> Generating sample manifests into $samples"
  (cd "$ROOT" && K8S_WIZARD_SAMPLES_DIR="$samples" K8S_WIZARD_SAMPLES_ALL="${ALL:-}" npx vitest run tests/automated/all-resources.test.ts -t "sample manifests" >/dev/null)
  files=("$samples"/*.yaml)
fi

created=0
if ! kind get clusters 2>/dev/null | grep -qx "$CLUSTER"; then
  echo "==> Creating kind cluster '$CLUSTER' (takes ~1 minute)"
  kind create cluster --name "$CLUSTER" --wait 120s >/dev/null
  created=1
fi
cleanup() {
  if [ "$created" = 1 ] && [ -z "${KEEP_CLUSTER:-}" ]; then
    echo "==> Deleting kind cluster '$CLUSTER'"
    kind delete cluster --name "$CLUSTER" >/dev/null
  fi
}
trap cleanup EXIT

CTX="kind-$CLUSTER"
echo "==> Server version: $(kubectl --context "$CTX" version -o json | sed -n 's/.*"gitVersion": "\(.*\)".*/\1/p' | tail -1)"

failed=0
skipped=0
for f in "${files[@]}"; do
  if out=$(kubectl --context "$CTX" apply --dry-run=server --validate=strict -f "$f" 2>&1); then
    echo "  ok    $(basename "$f")"
  elif grep -q 'no matches for kind' <<<"$out"; then
    # Alpha/beta APIs are disabled by default; this is a property of the cluster, not of the file.
    skipped=$((skipped + 1))
    echo "  skip  $(basename "$f")  (API not enabled in this cluster: $(grep -o 'in version "[^"]*"' <<<"$out" | head -1))"
  else
    failed=$((failed + 1))
    echo "  FAIL  $(basename "$f")"
    echo "$out" | sed 's/^/          /'
  fi
done

echo
if [ "$failed" -gt 0 ]; then
  echo "$failed file(s) rejected by the API server ($skipped skipped: API not enabled)."
  echo "Note: fields newer than the cluster's Kubernetes version are rejected as unknown;"
  echo "      pin the schema to your cluster with: k8s-wizard fetch-schema -k <version>"
  exit 1
fi
echo "All $(( ${#files[@]} - skipped )) checked file(s) accepted by the API server ($skipped skipped: API not enabled)."

