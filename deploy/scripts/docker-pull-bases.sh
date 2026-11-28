#!/usr/bin/env sh
# Pre-pull images when bootstrap times out on Docker Hub metadata.
# Usage: bash deploy/scripts/docker-pull-bases.sh
set -eu
export DOCKER_CLIENT_TIMEOUT="${DOCKER_CLIENT_TIMEOUT:-600}"

pull() {
  img="$1"
  n=0
  while [ "$n" -lt 8 ]; do
    n=$((n + 1))
    echo "==> $img ($n/8)"
    docker pull "$img" && return 0
    sleep 20
  done
  return 1
}

pull quay.io/keycloak/keycloak:20.0.5
pull postgres:15-alpine
pull redis:7-alpine
pull nginx:1.27-alpine
pull python:3.12-slim
pull node:20-alpine
pull golang:1.22-alpine
pull alpine:3.20
echo "Done."
