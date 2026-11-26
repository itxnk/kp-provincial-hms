#!/usr/bin/env bash
# Deploy KP Provincial HMS to a local Minikube cluster.
# Run from any directory: ./deploy-hms.sh
set -Eeuo pipefail

ROOT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

NAMESPACE="kp-hms"
IMAGE="kp-hms:local"
CHART="deploy/helm/kp-hms"
VALUES="deploy/helm/kp-hms/values-minikube.yaml"
DATA_SERVICES="deploy/k8s/minikube/data-services.yaml"
ENV_FILE=".env.k8s"

info() { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }
die()  { printf '\n\033[1;31mERROR: %s\033[0m\n' "$*" >&2; exit 1; }

for cmd in docker minikube kubectl helm; do
  command -v "$cmd" >/dev/null 2>&1 || die "Required command not found: $cmd"
done

[[ -f "$CHART/Chart.yaml" ]] || die "Helm chart not found: $CHART"
[[ -f "$VALUES" ]] || die "Minikube values file not found: $VALUES"
[[ -f "$DATA_SERVICES" ]] || die "Data services manifest not found: $DATA_SERVICES"
[[ -f "$ENV_FILE" ]] || die "Missing $ENV_FILE. Create it with: cp .env.example .env.k8s, then configure it."

# Read simple KEY=value entries without sourcing the file as shell code.
read_env() {
  local key="$1" line value
  line="$(grep -E "^[[:space:]]*${key}=" "$ENV_FILE" | tail -n 1 || true)"
  value="${line#*=}"
  value="${value%$'\r'}"
  if [[ "$value" == \"*\" ]]; then value="${value#\"}"; value="${value%\"}"; fi
  if [[ "$value" == \'*\' ]]; then value="${value#\'}"; value="${value%\'}"; fi
  printf '%s' "$value"
}

DB_PASSWORD="$(read_env POSTGRES_PASSWORD)"
DATABASE_URL="$(read_env DATABASE_URL)"
REDIS_URL="$(read_env REDIS_URL)"

[[ -n "$DB_PASSWORD" ]] || die "POSTGRES_PASSWORD must be set in $ENV_FILE."
[[ -n "$DATABASE_URL" ]] || die "DATABASE_URL must be set in $ENV_FILE."
[[ -n "$REDIS_URL" ]] || die "REDIS_URL must be set in $ENV_FILE."
[[ "$DATABASE_URL" == *"@kp-hms-postgres:5432/kp_hms"* ]] || die "DATABASE_URL must use host kp-hms-postgres and database kp_hms."
[[ "$REDIS_URL" == redis://kp-hms-redis:6379* ]] || die "REDIS_URL must point to redis://kp-hms-redis:6379."
[[ "$DB_PASSWORD" =~ ^[a-zA-Z0-9._~-]+$ ]] || die "Use a URL-safe POSTGRES_PASSWORD (letters, digits, dot, underscore, tilde, hyphen) so DATABASE_URL is valid."

info "Checking Docker daemon"
docker info >/dev/null 2>&1 || die "Docker is not running. Start it with: sudo systemctl start docker"

info "Starting Minikube if needed"
if ! minikube status --format='{{.Host}}' 2>/dev/null | grep -q '^Running$'; then
  minikube start --driver=docker --cpus=2 --memory=4096
fi
kubectl wait --for=condition=Ready node --all --timeout=120s

info "Building HMS image inside Minikube (this can take several minutes)"
minikube image build -t "$IMAGE" .

info "Enabling NGINX Ingress addon"
minikube addons enable ingress

info "Creating namespace"
kubectl create namespace "$NAMESPACE" --dry-run=client -o yaml | kubectl apply -f -

info "Creating/updating PostgreSQL Secret"
kubectl create secret generic kp-hms-postgres \
  --namespace "$NAMESPACE" \
  --from-literal="password=$DB_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f -

info "Preparing Kubernetes-compatible environment file"
TMP_ENV="$(mktemp)"
trap 'rm -f "$TMP_ENV"' EXIT
# Strip matching outer quotes from KEY="value" or KEY='value' lines.
sed -E \
  -e 's/^([A-Za-z_][A-Za-z0-9_]*)="(.*)"$/\1=\2/' \
  -e "s/^([A-Za-z_][A-Za-z0-9_]*)='(.*)'$/\1=\2/" \
  "$ENV_FILE" > "$TMP_ENV"

info "Creating/updating HMS runtime Secret"
kubectl create secret generic kp-hms-runtime \
  --namespace "$NAMESPACE" \
  --from-env-file="$TMP_ENV" \
  --dry-run=client -o yaml | kubectl apply -f -

info "Deploying PostgreSQL and Redis"
kubectl apply -f "$DATA_SERVICES"
kubectl rollout status statefulset/kp-hms-postgres -n "$NAMESPACE" --timeout=240s
kubectl rollout status deployment/kp-hms-redis -n "$NAMESPACE" --timeout=180s

info "Checking Helm chart"
helm lint "$CHART" -f "$VALUES"

info "Installing/upgrading HMS"
helm upgrade --install kp-hms "$CHART" \
  --namespace "$NAMESPACE" \
  -f "$VALUES" \
  --wait --timeout 10m

info "Kubernetes resources"
kubectl get pods,services,ingress,jobs -n "$NAMESPACE"

MINIKUBE_IP="$(minikube ip)"
if ! grep -qE '^[[:space:]]*[^#]*[[:space:]]kp-hms\.local([[:space:]]|$)' /etc/hosts; then
  printf '%s kp-hms.local\n' "$MINIKUBE_IP" | sudo tee -a /etc/hosts >/dev/null
fi

printf '\nDeployment command completed.\n'
printf 'Minikube IP: %s\n' "$MINIKUBE_IP"
printf 'URL: http://kp-hms.local\n'
printf '\nIf the site does not load, inspect: kubectl get pods -n %s\n' "$NAMESPACE"
printf 'Application logs: kubectl logs deployment/kp-hms -n %s\n' "$NAMESPACE"
printf 'Migration jobs: kubectl get jobs -n %s\n' "$NAMESPACE"
