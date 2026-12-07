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

## Monitoring with Prometheus and Grafana

A separate Helm chart installs monitoring without coupling its lifecycle to the HMS application chart:

```text
deploy/helm/kp-hms-monitoring/
├── Chart.yaml                 # pinned upstream Helm dependencies
├── values.yaml                # common Prometheus/Grafana/blackbox settings
├── values-minikube.yaml       # low-resource local profile
├── values-aws.yaml            # persistent EKS profile
└── templates/
    ├── dashboard-hms.yaml     # HMS service overview dashboard
    ├── dashboard-hms-sre.yaml # SRE troubleshooting dashboard
    └── prometheus-rules.yaml  # HMS availability/restart alerts
```

The chart uses the upstream `kube-prometheus-stack` chart (Prometheus Operator, Prometheus, Grafana, kube-state-metrics and node-exporter) plus Prometheus Blackbox Exporter. Dependency versions are pinned in `Chart.yaml`.

### Install on Minikube

Run after HMS is deployed in namespace `kp-hms`. Monitoring should be installed in namespace `monitoring`.

```bash
# If the laptop/cluster is resource constrained, allocate about 6 GiB to Minikube
# (only if your host has enough available memory).
# minikube stop
# minikube start --driver=docker --cpus=2 --memory=6144

helm dependency update deploy/helm/kp-hms-monitoring

kubectl create namespace monitoring --dry-run=client -o yaml | kubectl apply -f -

# Create the Grafana admin credential Secret once; save the password securely.
GRAFANA_PASSWORD="$(openssl rand -base64 24)"
printf 'Save this Grafana admin password securely: %s\n' "$GRAFANA_PASSWORD"
kubectl -n monitoring create secret generic hms-grafana-admin \
  --from-literal=admin-user=admin \
  --from-literal=admin-password="$GRAFANA_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f -
unset GRAFANA_PASSWORD

helm upgrade --install hms-monitoring deploy/helm/kp-hms-monitoring \
  --namespace monitoring \
  -f deploy/helm/kp-hms-monitoring/values-minikube.yaml \
  --wait --timeout 15m

kubectl get pods -n monitoring
```

### Open Grafana and Prometheus

Use port-forwarding for local/private access; the chart does not create a public Grafana Ingress.

```bash
# Grafana: open http://localhost:3000 and sign in with admin + the saved password
kubectl -n monitoring port-forward svc/hms-monitoring-grafana 3000:80

# Prometheus UI: open http://localhost:9090
kubectl -n monitoring port-forward svc/hms-monitoring-kube-prometheus-prometheus 9090:9090
```

In Grafana, open **Dashboards → KP HMS**. Two dashboards are provisioned from labeled ConfigMaps and automatically loaded by Grafana's dashboard sidecar:

- **KP HMS - Overview**: available/desired replicas, HTTP probe status, HMS pod CPU, memory working set and restarts.
- **KP HMS - SRE Troubleshooting**: HTTP probe duration, per-Pod readiness, desired versus available replicas and recent restarts.

### What Prometheus collects

- Kubernetes deployment/pod state from kube-state-metrics.
- Node and container resource metrics from node-exporter and kubelet/cAdvisor.
- HMS HTTP availability from Blackbox Exporter, probing the internal service URL `http://kp-hms.kp-hms.svc.cluster.local/api/health`.
- Alert rules for no available HMS replicas, failing HTTP probes and repeated container restarts.

The current HMS `/api/health` endpoint is process-level. This setup does not claim database readiness or application request/route metrics. Add application instrumentation and a dependency-aware readiness endpoint in HMS before relying on those signals for production SLOs.

### Dashboard and alert methods

- **Edit an existing dashboard:** change the JSON embedded in `deploy/helm/kp-hms-monitoring/templates/dashboard-hms.yaml` (Overview) or `dashboard-hms-sre.yaml` (SRE Troubleshooting). Keep panel IDs unique within a dashboard and preserve its `uid` so Grafana updates the existing dashboard.
- **Add a new dashboard:** create another ConfigMap template under `deploy/helm/kp-hms-monitoring/templates/`; add label `grafana_dashboard: "1"`, use a unique dashboard `uid`, and put the dashboard JSON under `data`. The Grafana sidecar discovers labeled ConfigMaps in the `monitoring` namespace.
- **Explore then save:** use Grafana's panel editor to test a PromQL query, then copy the final query/panel JSON into the Helm template and commit it. The Git-managed Helm template is the source of truth; don't rely on editing the generated live ConfigMap.
- **Validate:** run `helm dependency update deploy/helm/kp-hms-monitoring`, `helm lint deploy/helm/kp-hms-monitoring -f deploy/helm/kp-hms-monitoring/values-minikube.yaml`, and render with `helm template` before upgrading.
- **View probe targets:** in Prometheus open **Status → Targets** and find `kp-hms-http-probe`; `probe_success=1` means HTTP succeeded, `0` means it failed.
- **View alerts:** in Prometheus open **Alerts** or **Rules**. The chart includes `KPHMSDeploymentUnavailable`, `KPHMSHTTPProbeFailed` and `KPHMSContainerRestarts`.
- **Notifications:** alert rules evaluate in Prometheus, but email/Slack/PagerDuty delivery requires an approved Alertmanager receiver and credentials; none are hard-coded in this chart.
- **Upgrade after changing values or dashboards:**

```bash
helm upgrade hms-monitoring deploy/helm/kp-hms-monitoring \
  -n monitoring -f deploy/helm/kp-hms-monitoring/values-minikube.yaml \
  --wait --timeout 15m
```

For EKS, use `values-aws.yaml` to enable Prometheus/Grafana persistent volumes and longer retention. Confirm a suitable StorageClass, private access policy, backup/retention plan and approved Grafana access before installing. Do not expose Grafana publicly by default.

**Privacy:** never put patient names, CNICs, hospital patient identifiers or other protected health information into metric labels, dashboard variables, alert annotations or monitoring logs. Keep monitoring focused on service and infrastructure signals.
# kp-provincial-hms
