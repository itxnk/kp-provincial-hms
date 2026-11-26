# KP Provincial HMS

> New Claude session? Read `CLAUDE.md`, then `docs/PROGRESS.md`. Code layout and module development: `docs/ARCHITECTURE.md`.

KP Provincial HMS is a modular monolith built with Next.js, Prisma and PostgreSQL. Names and types must follow the Master Database ERD & Data Dictionary; do not invent field names.

## First run (local development)

```bash
cp .env.example .env
npm install
npm run db:up
# Create the test database once:
docker compose exec postgres psql -U kp -d kp_hms -c "CREATE DATABASE kp_hms_test;"
npx prisma validate
npx prisma generate
npx prisma migrate dev
npm run typecheck
npm test
npm run db:seed
npm run db:seed:hospitals
npx tsx scripts/seed-dev-staff.ts
npm run dev
```

If Prisma reports drift or offers to create an unexpected migration, stop and investigate rather than accepting it blindly. The dev staff seed requires a valid `SESSION_SECRET` (32+ characters) in `.env`.

## Schema change rules

1. Edit `prisma/schema.prisma`, then run `npx prisma migrate dev --name <module>_<change>`.
2. Put constraints Prisma cannot express (such as CHECK constraints or triggers) in a follow-up SQL migration.
3. Add tests for new constraints in `tests/`.
4. Never edit a migration that has already been merged; create a new migration.

## Kubernetes deployment with Helm

The repository contains one Helm chart for the HMS web application. It supports local Minikube and AWS EKS using different values files:

```text
deploy/
├── helm/kp-hms/
│   ├── Chart.yaml
│   ├── values.yaml
│   ├── values-minikube.yaml
│   ├── values-aws.yaml
│   └── templates/
│       ├── _helpers.tpl
│       ├── deployment.yaml
│       ├── service.yaml
│       ├── ingress.yaml
│       ├── migration-job.yaml
│       ├── serviceaccount.yaml
│       └── pdb.yaml
└── k8s/
    ├── README.md
    └── minikube/data-services.yaml

deploy-hms.sh
.github/workflows/helm-validation.yml
```

### What gets deployed

- HMS Next.js standalone web application (container port 3000, Kubernetes Service port 80).
- A Helm pre-install/pre-upgrade Job that runs `prisma migrate deploy` once per release.
- Minikube-only PostgreSQL 16 and Redis 7 from `deploy/k8s/minikube/data-services.yaml`.
- NGINX Ingress on Minikube; AWS EKS values configure an internal AWS Application Load Balancer.

The chart does not deploy PostgreSQL or Redis on EKS. Use approved managed services such as Amazon RDS for PostgreSQL and Amazon ElastiCache for Redis. The chart expects a pre-created Kubernetes Secret named `kp-hms-runtime`; never put secret values in Helm values or commit local environment files.

### Option A: one-command Minikube deployment

Requirements: Docker Engine, Minikube, kubectl, Helm 3, OpenSSL and sudo access to update `/etc/hosts`.

1. Start Docker and prepare the local environment file:

```bash
sudo systemctl start docker
cp .env.example .env.k8s
openssl rand -hex 24
```

2. Edit `.env.k8s`. Set `POSTGRES_PASSWORD` to the generated URL-safe password, and configure the database and Redis URLs exactly as follows (replace the password):

```dotenv
NODE_ENV=production
DATABASE_URL=postgresql://kp:<YOUR_PASSWORD>@kp-hms-postgres:5432/kp_hms?schema=public
REDIS_URL=redis://kp-hms-redis:6379
SESSION_SECRET=<a-unique-random-secret-at-least-32-characters>
```

Also fill every other required application key/provider setting from `.env.example` (identity encryption/HMAC keys, MFA keys and any feature-specific provider settings). Use local-only secrets; do not copy production credentials. The database password must use URL-safe characters because it is embedded in `DATABASE_URL`.

3. Run the deployment helper from the repository root:

```bash
chmod +x deploy-hms.sh
./deploy-hms.sh
```

The script automatically:
- Starts Minikube with the Docker driver (2 CPUs / 4 GiB RAM) if it is not already running.
- Builds `kp-hms:local` inside Minikube.
- Enables NGINX Ingress and creates the `kp-hms` namespace.
- Creates/updates the PostgreSQL and application runtime Secrets from `.env.k8s`.
- Applies PostgreSQL and Redis manifests and waits for them to become ready.
- Lints the Helm chart and installs/upgrades the `kp-hms` release.
- Adds `kp-hms.local` to `/etc/hosts` if it is not already present.

Open **http://kp-hms.local** after the script completes.

### Option B: manual Minikube deployment

Use this when you want to run each step yourself.

```bash
# Start cluster and ingress
minikube start --driver=docker --cpus=2 --memory=4096
minikube addons enable ingress
kubectl create namespace kp-hms

# Build image into Minikube's image store
minikube image build -t kp-hms:local .

# Prepare .env.k8s as described above, then create/update the runtime Secret.
# The helper script handles quote normalization and secret creation for you.
kubectl -n kp-hms create secret generic kp-hms-runtime \
  --from-env-file=.env.k8s --dry-run=client -o yaml | kubectl apply -f -

# Create the PostgreSQL password Secret from the same POSTGRES_PASSWORD
kubectl -n kp-hms create secret generic kp-hms-postgres \
  --from-literal=password='<YOUR_PASSWORD>' --dry-run=client -o yaml | kubectl apply -f -

# Deploy PostgreSQL and Redis, then wait for readiness
kubectl apply -f deploy/k8s/minikube/data-services.yaml
kubectl -n kp-hms rollout status statefulset/kp-hms-postgres --timeout=240s
kubectl -n kp-hms rollout status deployment/kp-hms-redis --timeout=180s

# Validate and install/upgrade HMS
helm lint deploy/helm/kp-hms -f deploy/helm/kp-hms/values-minikube.yaml
helm upgrade --install kp-hms deploy/helm/kp-hms \
  --namespace kp-hms \
  -f deploy/helm/kp-hms/values-minikube.yaml \
  --wait --timeout 10m

# Configure local DNS
echo "$(minikube ip) kp-hms.local" | sudo tee -a /etc/hosts
```

### Useful Helm and Kubernetes commands

Run from the repository root:

```bash
# Check release and rendered configuration
helm list -n kp-hms
helm status kp-hms -n kp-hms
helm get values kp-hms -n kp-hms
helm get manifest kp-hms -n kp-hms

# Inspect application and data services
kubectl get pods,svc,ingress,jobs,pvc -n kp-hms
kubectl describe pods -n kp-hms
kubectl logs deployment/kp-hms -n kp-hms
kubectl logs job/<migration-job-name> -n kp-hms

# After changing application code, rebuild and upgrade
minikube image build -t kp-hms:local .
helm upgrade kp-hms deploy/helm/kp-hms -n kp-hms \
  -f deploy/helm/kp-hms/values-minikube.yaml --wait --timeout 10m

# Check rollout / restart the web deployment
kubectl rollout status deployment/kp-hms -n kp-hms
kubectl rollout restart deployment/kp-hms -n kp-hms

# Roll back the Helm release to its previous revision
helm history kp-hms -n kp-hms
helm rollback kp-hms <REVISION> -n kp-hms

# Remove the Helm-managed application (does not remove the namespace/data services)
helm uninstall kp-hms -n kp-hms
```

To remove the entire local environment, inspect the namespace first. Deleting the namespace can also delete its persistent-volume claims and local database data:

```bash
kubectl get all,pvc -n kp-hms
kubectl delete namespace kp-hms
```

### AWS EKS deployment

EKS deployment requires infrastructure and security approval. Before installing the chart, the platform team must provision the EKS cluster/network, managed PostgreSQL and Redis endpoints, `kp-hms-runtime` Secret, GHCR image-pull access (if the package is private), AWS Load Balancer Controller, ACM certificate and approved DNS.

Select the EKS context, create the namespace, and install the chart with an immutable image tag published by CI:

```bash
aws eks update-kubeconfig --region <aws-region> --name <eks-cluster-name>
kubectl config current-context
kubectl create namespace kp-hms

helm upgrade --install kp-hms deploy/helm/kp-hms \
  --namespace kp-hms \
  -f deploy/helm/kp-hms/values-aws.yaml \
  --set image.tag=sha-<short-git-sha> \
  --wait --timeout 15m

kubectl -n kp-hms get pods,services,ingress,jobs
```

The AWS values default to an **internal** ALB. Do not change it to internet-facing or deploy production workloads until network exposure, identity, privacy, TLS, WAF, backups, monitoring and incident-response controls are approved. Never deploy the floating `develop` or `latest` image tag to production; use the immutable `sha-<short-sha>` tag.

### Validate the Helm chart locally

```bash
helm lint deploy/helm/kp-hms
helm template kp-hms deploy/helm/kp-hms -n kp-hms \
  -f deploy/helm/kp-hms/values-minikube.yaml
helm template kp-hms deploy/helm/kp-hms -n kp-hms \
  -f deploy/helm/kp-hms/values-aws.yaml \
  --set image.tag=sha-validation
kubectl apply --dry-run=client -f deploy/k8s/minikube/data-services.yaml
```

The `.github/workflows/helm-validation.yml` workflow runs Helm lint and renders both Minikube and AWS manifests for relevant pull requests and pushes to `develop` / `main`.

For detailed architecture notes, AWS prerequisites, secret requirements and deployment troubleshooting, see [deploy/k8s/README.md](deploy/k8s/README.md).

## CI/CD overview

The main `.github/workflows/ci-cd.yml` workflow runs Prisma validation/generation/migrations, type-checking and tests for pull requests and pushes to `develop` / `main`. Pull requests also build the Docker image without publishing it. Pushes to `develop` / `main` publish versioned images to GHCR. Helm validation is handled by the separate `.github/workflows/helm-validation.yml`.

Recommended flow:

```text
Feature branch -> Pull Request to develop -> CI tests + Docker build + Helm validation
             -> Review and merge -> GHCR image published -> Deploy selected immutable image
```

A feature-branch push does not publish a container image. A pull request validates the image without pushing it. After merge, a push to `develop` or `main` publishes the image.

## Important operational notes

- Minikube PostgreSQL and Redis are for local development only, not production high availability.
- The chart deploys the web application and migration Job only; runnable worker entrypoints were not confirmed.
- The current `/api/health` endpoint is process-level health and does not verify database readiness.
- The demo patient-file signer/storage adapter is not production-ready. Implement and approve a real storage provider before enabling medical-record downloads in production.
- Configure approved SMS/email providers before enabling production notifications.
- The chart is a deployment starter, not a production/go-live certification. Test on a disposable Minikube cluster and rehearse EKS migration, rollback, restore, failover and security controls in staging.

## Project status

See `docs/PROGRESS.md` for module status, completed work and the next task.
