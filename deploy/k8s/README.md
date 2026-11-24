# KP Provincial HMS: Kubernetes and Helm deployment

This deployment package follows the repository's current implementation and the infrastructure design baseline.

## What is deployed today

- \`web\`: the existing Next.js standalone application image.
- \`migrate\`: a one-shot Helm pre-install/pre-upgrade Job running \`prisma migrate deploy\`.
- PostgreSQL and Redis are external to the application chart.
- The Minikube-only data-services manifest supplies a single PostgreSQL 16 instance and Redis 7 for local development.

The architecture document also describes \`worker-outbox\` and \`worker-jobs\` deployable units. This repository does not yet expose runnable worker entrypoints, so this chart intentionally does not create fake worker Deployments. Add them when their commands and shutdown/health contracts exist.

## Image

The current GitHub Actions workflow builds and publishes:

\`ghcr.io/kp-hms-org/kp-provincial-hms:<branch-or-sha-tag>\`

Use the immutable \`sha-<short-sha>\` tag for staging and production. Do not deploy the floating \`develop\` or \`latest\` tag to production.

## 1. Minikube

Requirements: Docker, Minikube, kubectl and Helm 3.

From the repository root:

\`\`\`bash
minikube start --driver=docker --cpus=2 --memory=4096
minikube addons enable ingress
kubectl create namespace kp-hms

# Build the exact repository Dockerfile into Minikube's image store.
minikube image build -t kp-hms:local .

# Create a local database password.
export KP_HMS_LOCAL_DB_PASSWORD="$(openssl rand -hex 24)"
kubectl -n kp-hms create secret generic kp-hms-postgres \\
  --from-literal=password="$KP_HMS_LOCAL_DB_PASSWORD"

# Create the application runtime Secret from your local .env file.
# First copy .env.example to .env and set:
# DATABASE_URL=postgresql://kp:<same-password>@kp-hms-postgres:5432/kp_hms?schema=public
# REDIS_URL=redis://kp-hms-redis:6379
# SESSION_SECRET and the identity/MFA keys required by the app.
# Keep NODE_ENV=production in the Helm chart; provide real random local-only keys.
kubectl -n kp-hms create secret generic kp-hms-runtime \\\n  --from-env-file=<(sed -E 's/^([A-Z_][A-Z0-9_]*)=\"(.*)\"$/\\1=\\2/' .env)

kubectl apply -f deploy/k8s/minikube/data-services.yaml
kubectl -n kp-hms rollout status statefulset/kp-hms-postgres --timeout=180s
kubectl -n kp-hms rollout status deployment/kp-hms-redis --timeout=120s

helm upgrade --install kp-hms deploy/helm/kp-hms \\
  --namespace kp-hms \\
  -f deploy/helm/kp-hms/values-minikube.yaml \\
  --wait --timeout 10m

# Resolve the local host name.
echo "$(minikube ip) kp-hms.local" | sudo tee -a /etc/hosts
\`\`\`

Open \`http://kp-hms.local\`.

If you update application code, rebuild the image and restart the release:

\`\`\`bash
minikube image build -t kp-hms:local .
helm upgrade kp-hms deploy/helm/kp-hms -n kp-hms \\
  -f deploy/helm/kp-hms/values-minikube.yaml --wait --timeout 10m
\`\`\`

The Helm migration Job runs before install/upgrade. It requires the PostgreSQL service and runtime Secret to exist first.

## 2. AWS EKS

### Prerequisites outside this chart

1. An EKS cluster, private networking, worker capacity and kubectl context.
2. PostgreSQL managed by the approved data platform (for example, Amazon RDS for PostgreSQL) with HA, backups, encryption and private connectivity configured.
3. Redis managed by the approved platform (for example, Amazon ElastiCache) with private connectivity and authentication/TLS configured where supported.
4. An approved secret manager integration or pre-created Kubernetes Secret named \`kp-hms-runtime\`. It must contain the production \`DATABASE_URL\`, \`REDIS_URL\`, \`SESSION_SECRET\`, identity encryption/HMAC keys, MFA keys, cron/file signing keys and approved provider credentials required by \`.env.example\`.
5. The image available to EKS. If GHCR is private, create a namespace-scoped \`docker-registry\` pull Secret and add its name to \`imagePullSecrets\` in \`values-aws.yaml\`. Never commit a PAT or secret.
6. AWS Load Balancer Controller installed with the required IAM permissions/IRSA, plus an ACM certificate in the same AWS region as the ALB.

### Install

\`\`\`bash
kubectl create namespace kp-hms
# Provision kp-hms-runtime through your approved secret manager/External Secrets.
# Do not use a development .env file or synthetic placeholder keys in production.

# Edit values-aws.yaml:
# - ingress.host: approved HMS DNS name
# - alb.ingress.kubernetes.io/certificate-arn: ACM certificate ARN
# - image.tag: immutable sha-<short-sha> tag from the CI run
# - set imagePullSecrets if the GHCR package is private

helm upgrade --install kp-hms deploy/helm/kp-hms \\
  --namespace kp-hms \\
  -f deploy/helm/kp-hms/values-aws.yaml \\
  --set image.tag=sha-REPLACE_WITH_CI_SHORT_SHA \\
  --wait --timeout 15m

kubectl -n kp-hms get pods,svc,ingress,jobs
\`\`\`

The AWS profile defaults to an **internal** Application Load Balancer. Change to \`internet-facing\` only after the government network/security authority approves the exposure, WAF, DNS and access model.

The AWS Load Balancer Controller is a cluster add-on, not installed by this application chart. Follow the official [Amazon EKS installation guide](https://docs.aws.amazon.com/eks/latest/userguide/lbc-helm.html).

## Secrets and production requirements

- Never commit \`.env\`, Kubernetes Secret manifests with real data, database passwords, signing keys, provider tokens or GHCR credentials.
- The chart requires a pre-created Secret. Helm values contain only the Secret's name.
- Generate distinct cryptographically random values for \`SESSION_SECRET\`, staff/patient identity encryption and HMAC keys, MFA keys, \`CRON_SECRET\` and any file URL signing key.
- Configure real SMS/email providers before enabling those flows in production. Development/simulated providers deliberately refuse production sends.
- The current demo file signer/storage adapter is not production-ready. The production storage provider must be implemented and configured before patient record downloads are enabled.
- The current \`/api/health\` endpoint is process-only and does not test database readiness. Add a dependency-aware readiness endpoint before production acceptance; do not make liveness depend on PostgreSQL.
- Current app image is built with Node 22 and the current Compose/CI data services use PostgreSQL 16 and Redis 7. The architecture blueprint describes newer target baselines; version alignment and compatibility need an explicit engineering decision before production.
- The current Docker entrypoint runs Prisma migrations on startup. The Helm Deployment overrides it with \`node server.js\`; the separate migration Job runs migrations once per release to avoid concurrent pod migrations.

## Validation

Run these before merging/releasing:

\`\`\`bash
helm lint deploy/helm/kp-hms
helm template kp-hms deploy/helm/kp-hms -f deploy/helm/kp-hms/values-minikube.yaml
helm template kp-hms deploy/helm/kp-hms -f deploy/helm/kp-hms/values-aws.yaml
kubectl apply --dry-run=client -f deploy/k8s/minikube/data-services.yaml
\`\`\`

A successful Helm render is not proof of cluster readiness. Test the chart on a disposable Minikube cluster, then rehearse EKS ingress, secret injection, database failover, restore, migration, rollback and security controls in staging. This package is a deployment starter, not production/go-live approval.
