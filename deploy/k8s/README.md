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
kubectl -n kp-hms create secret generic kp-hms-runtime --from-env-file=<(sed -E 's/^([A-Z_][A-Z0-9_]*)="(.*)"$/\1=\2/' .env)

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


## 3. HMS monitoring (Prometheus + Grafana)

Monitoring is a separate Helm release in namespace `monitoring`, independent from the HMS app release in namespace `kp-hms`. The chart is at `deploy/helm/kp-hms-monitoring`. It includes:

- kube-prometheus-stack: Prometheus Operator, Prometheus, Grafana, kube-state-metrics and node-exporter.
- Prometheus Blackbox Exporter: performs HTTP checks against the HMS internal Service.
- HMS overview dashboard ConfigMap and Prometheus alert rules.

### Install / upgrade on Minikube

Deploy HMS first, then run from the repository root:

```bash
helm dependency update deploy/helm/kp-hms-monitoring

kubectl create namespace monitoring --dry-run=client -o yaml | kubectl apply -f -

# Generate a local Grafana password and store it in a Kubernetes Secret.
# Keep the printed password private; this is only a local development credential.
GRAFANA_PASSWORD="$(openssl rand -base64 24)"
printf 'Save Grafana admin password securely: %s\n' "$GRAFANA_PASSWORD"
kubectl -n monitoring create secret generic hms-grafana-admin \
  --from-literal=admin-user=admin \
  --from-literal=admin-password="$GRAFANA_PASSWORD" \
  --dry-run=client -o yaml | kubectl apply -f -
unset GRAFANA_PASSWORD

helm upgrade --install hms-monitoring deploy/helm/kp-hms-monitoring \
  --namespace monitoring \
  -f deploy/helm/kp-hms-monitoring/values-minikube.yaml \
  --wait --timeout 15m

kubectl get pods,svc -n monitoring
```

Monitoring adds memory and CPU use to the Minikube cluster. If Pods remain Pending or are repeatedly OOMKilled, check `kubectl describe pod -n monitoring` and `kubectl top nodes`; increase Minikube memory if the host has capacity (for example, 6 GiB).

### Access Grafana and Prometheus

```bash
# Grafana UI: http://localhost:3000
kubectl -n monitoring port-forward svc/hms-monitoring-grafana 3000:80

# Prometheus UI: http://localhost:9090
kubectl -n monitoring port-forward svc/hms-monitoring-kube-prometheus-prometheus 9090:9090
```

Sign in to Grafana as `admin` using the password saved when creating `hms-grafana-admin`. Open **Dashboards → KP HMS → KP HMS - Overview**.

### Dashboard data and metric meanings

| Panel | What it tells you |
|---|---|
| Available HMS replicas | Number of HMS Pods currently available to serve traffic |
| Desired HMS replicas | Replica count requested by the Deployment |
| HTTP health probe | Blackbox check of `/api/health`; 1 = successful HTTP response, 0 = failed |
| CPU usage by Pod | CPU cores consumed, averaged over the last 5 minutes |
| Memory working set | Current container memory working set, grouped by Pod |
| Container restarts | Number of restarts during the selected period (panel query uses the last hour) |

The dashboard is delivered as a ConfigMap labeled `grafana_dashboard: "1"`. Grafana's sidecar watches labeled ConfigMaps in the monitoring namespace and provisions the JSON automatically. The dashboard JSON in Git is the source of truth: edit `deploy/helm/kp-hms-monitoring/templates/dashboard-hms.yaml`, then run `helm upgrade`; the sidecar reloads it.

### Dashboard editing and provisioning

The Helm chart ships two dashboards:

- **KP HMS - Overview**: service availability, replica counts, HTTP probe status, CPU, memory and restart history.
- **KP HMS - SRE Troubleshooting**: probe duration, readiness by Pod, desired-versus-available replicas and recent restarts.

Grafana's dashboard sidecar watches ConfigMaps in the `monitoring` namespace with the label `grafana_dashboard: "1"`. It loads or updates the dashboards automatically; you do not need to import them manually after a Helm release.

To edit or add a dashboard:

1. Open Grafana and use **Edit** to explore a panel or test a PromQL query.
2. Copy the finalized query/panel JSON.
3. Edit the matching source template in `deploy/helm/kp-hms-monitoring/templates/dashboard-hms.yaml` or `dashboard-hms-sre.yaml`.
4. For a new dashboard, create a ConfigMap template with the dashboard label and a unique JSON `uid`.
5. Validate and upgrade the chart:

```bash
helm dependency update deploy/helm/kp-hms-monitoring
helm lint deploy/helm/kp-hms-monitoring -f deploy/helm/kp-hms-monitoring/values-minikube.yaml
helm template hms-monitoring deploy/helm/kp-hms-monitoring -n monitoring \
  -f deploy/helm/kp-hms-monitoring/values-minikube.yaml
helm upgrade hms-monitoring deploy/helm/kp-hms-monitoring -n monitoring \
  -f deploy/helm/kp-hms-monitoring/values-minikube.yaml --wait --timeout 15m
```

Keep panel IDs unique within each dashboard and keep its `uid` stable when editing so Grafana updates the same dashboard. Do not treat a manually edited live ConfigMap as the source of truth; the Helm templates in Git must contain the change.

### Prometheus targets and queries

Open Prometheus **Status → Targets** and check the `kp-hms-http-probe` job is UP. Try these queries in the Prometheus expression box:

```promql
# HMS available replicas
kube_deployment_status_replicas_available{namespace="kp-hms",deployment="kp-hms"}

# HMS HTTP probe success
probe_success{job="kp-hms-http-probe"}

# CPU by HMS Pod
sum(rate(container_cpu_usage_seconds_total{namespace="kp-hms",pod=~"kp-hms-.*",container!="",container!="POD"}[5m])) by (pod)

# Memory by HMS Pod
sum(container_memory_working_set_bytes{namespace="kp-hms",pod=~"kp-hms-.*",container!="",container!="POD"}) by (pod)

# Restarts in the last 15 minutes
sum(increase(kube_pod_container_status_restarts_total{namespace="kp-hms",pod=~"kp-hms-.*"}[15m])) by (pod)
```

PrometheusRule resources define:
- `KPHMSDeploymentUnavailable`: no available replicas for 5 minutes.
- `KPHMSHTTPProbeFailed`: HTTP probe fails for 2 minutes.
- `KPHMSContainerRestarts`: more than 3 restarts in 15 minutes.

These rules evaluate in Prometheus. To send notifications, configure an approved Alertmanager receiver and its secret separately. The chart intentionally contains no notification token or destination.

### EKS profile

Use `values-aws.yaml`:

```bash
helm upgrade --install hms-monitoring deploy/helm/kp-hms-monitoring \
  --namespace monitoring \
  -f deploy/helm/kp-hms-monitoring/values-aws.yaml \
  --wait --timeout 15m
```

The AWS profile enables persistent storage (Prometheus 30 GiB, Grafana 5 GiB) and 15-day Prometheus retention. Confirm the cluster's StorageClass and capacity first. Grafana remains ClusterIP; access it through a private approved route or `kubectl port-forward`. Do not expose the admin UI publicly without security approval.

### HMS metrics limitation and privacy

The current HMS `/api/health` route is a process-level health check. Blackbox probing confirms that the HTTP endpoint responds, but it does not prove PostgreSQL or Redis readiness. The current app also does not expose a native Prometheus `/metrics` endpoint, so request latency, route throughput and database query metrics are not included yet. Add approved app instrumentation and dependency-aware readiness separately.

Do not use patient names, CNICs, patient IDs, hospital patient identifiers or other protected health information as metric labels, dashboard variables or alert text.
