# KP Provincial HMS

> New Claude session? Read `CLAUDE.md`, then `docs/PROGRESS.md`. Code layout and how to add a module: `docs/ARCHITECTURE.md`.

Modular monolith (Next.js + Prisma + PostgreSQL). Built module by module; the schema grows with each module.
Names and types come from the Master Database ERD & Data Dictionary v0.1. Do not invent field names.

## First run
```bash
cp .env.example .env
npm install
npm run db:up            # Postgres 16 + Redis (Docker)
# create the test database once:
docker compose exec postgres psql -U kp -d kp_hms -c "CREATE DATABASE kp_hms_test;"
npx prisma validate
npx prisma generate
npx prisma migrate dev   # applies prisma/migrations. It must report the database in sync. If it offers to create a new migration (drift), stop and report it; do not accept it blindly
npm run typecheck
npm test
npm run db:seed             # roles and permissions
npm run db:seed:hospitals   # 3 synthetic dev hospitals
npx tsx scripts/seed-dev-staff.ts   # dev staff login (needs SESSION_SECRET, 32+ chars, in .env)
npm run dev
```

## Rules for schema changes
1. Edit `prisma/schema.prisma`, then `npx prisma migrate dev --name <module>_<change>`.
2. Things Prisma cannot express (CHECK constraints, triggers) go in a follow-up migration SQL file.
3. Every new constraint gets a test in `tests/`. Tests rebuild the test DB from empty on each run.
4. Never edit a migration that has been merged; add a new one.

## Status
See `docs/PROGRESS.md` (module status, done log, next task).


---

# Kubernetes Deployment (Minikube + AWS EKS)

This repository includes a Helm chart that deploys the same KP Provincial HMS application to two Kubernetes environments:

- **Minikube:** local development and integration testing on a developer laptop.
- **Amazon EKS:** cloud Kubernetes deployment for staging/production, subject to infrastructure and security approval.

Both environments use the same Helm templates. Environment-specific settings are supplied through separate values files.

## How the two environments work

### Minikube

The local development environment runs on your laptop:

```text
Your Laptop
    |
 Minikube
    |
    +--- HMS Web Pods
    |
    +--- PostgreSQL 16
    |
    +--- Redis 7
    |
    +--- Ingress NGINX
```

The Minikube startup command documented below allocates **2 CPUs and 4 GB RAM** to keep resource usage reasonable on a developer laptop.

### AWS EKS

The cloud deployment flow uses GitHub Actions to publish the application image to GHCR, then runs the application on Amazon EKS:

```text
                 GitHub
                    |
               GitHub Actions
                    |
               Docker Image
                    |
                   GHCR
                    |
                    v
                AWS EKS
                    |
              HMS Web Pods
                    |
             Application Service
                    |
              AWS Load Balancer
                    |
             +------+------+
             |             |
          Amazon RDS   ElastiCache
          PostgreSQL     Redis
```

## Deployment package layout

\`\`\`text
deploy/
├── helm/
│   └── kp-hms/
│       ├── Chart.yaml
│       ├── values.yaml                 # Shared defaults
│       ├── values-minikube.yaml        # Local Minikube overrides
│       ├── values-aws.yaml             # AWS EKS overrides
│       └── templates/
│           ├── _helpers.tpl
│           ├── deployment.yaml         # Next.js web application
│           ├── service.yaml            # ClusterIP service
│           ├── ingress.yaml            # Optional ingress
│           ├── migration-job.yaml      # Prisma migrate deploy hook
│           ├── serviceaccount.yaml
│           └── pdb.yaml                # Pod disruption budget
└── k8s/
    ├── README.md                       # Full deployment runbook
    └── minikube/
        └── data-services.yaml          # Local PostgreSQL + Redis only

.github/workflows/
├── ci-cd.yml                           # Tests and Docker image publishing
└── helm-validation.yml                 # Helm lint and template rendering
\`\`\`

## Architecture: local Minikube

Minikube runs a single-node Kubernetes cluster on the developer's machine. The local profile runs PostgreSQL and Redis inside the cluster for development; this is not a production database topology.

\`\`\`text
Developer Laptop
└── Minikube Kubernetes Cluster
    ├── Ingress NGINX
    │   └── kp-hms.local
    ├── HMS Service (ClusterIP)
    │   └── HMS Deployment
    │       └── Next.js standalone container (port 3000)
    ├── PostgreSQL 16 StatefulSet
    │   └── PersistentVolumeClaim (local development data)
    └── Redis 7 Deployment
\`\`\`

### Minikube prerequisites

Install Docker, Minikube, kubectl and Helm 3. Start Minikube and enable its ingress controller:

\`\`\`bash
minikube start --driver=docker --cpus=2 --memory=4096
minikube addons enable ingress
kubectl create namespace kp-hms
\`\`\`

Build the repository's Docker image directly into Minikube's image store:

\`\`\`bash
minikube image build -t kp-hms:local .
\`\`\`

Create the local database password and its Kubernetes Secret:

\`\`\`bash
export KP_HMS_LOCAL_DB_PASSWORD="$(openssl rand -hex 24)"

kubectl -n kp-hms create secret generic kp-hms-postgres \\
  --from-literal=password="$KP_HMS_LOCAL_DB_PASSWORD"
\`\`\`

Create a local Kubernetes environment file (do not commit it). It must contain the application's runtime settings. At minimum, set the following connection values and a unique session secret:

```bash
cp .env.example .env.k8s
# Edit .env.k8s: set POSTGRES_PASSWORD to $KP_HMS_LOCAL_DB_PASSWORD,
# update DATABASE_URL and REDIS_URL as shown below, and fill required keys.
```

\`\`\`dotenv
NODE_ENV=production
DATABASE_URL=postgresql://kp:REPLACE_WITH_LOCAL_PASSWORD@kp-hms-postgres:5432/kp_hms?schema=public
REDIS_URL=redis://kp-hms-redis:6379
SESSION_SECRET=REPLACE_WITH_A_RANDOM_SECRET_OF_AT_LEAST_32_CHARACTERS
\`\`\`

Replace the database password with the value in \`KP_HMS_LOCAL_DB_PASSWORD\`. Add the other keys required by the application as described in \`.env.example\` (identity encryption/HMAC keys, MFA keys, cron/file signing configuration and any provider settings needed by the feature being tested). Do not use production secrets in a local cluster.

Create the runtime Secret. The command below removes optional double quotes from dotenv values before passing them to Kubernetes:

\`\`\`bash
kubectl -n kp-hms create secret generic kp-hms-runtime \\
  --from-env-file=<(sed -E 's/^([A-Z_][A-Z0-9_]*)="(.*)"$/\\1=\\2/' .env.k8s)
\`\`\`

Apply the local PostgreSQL and Redis services, then install the chart:

\`\`\`bash
kubectl apply -f deploy/k8s/minikube/data-services.yaml

kubectl -n kp-hms rollout status statefulset/kp-hms-postgres --timeout=180s
kubectl -n kp-hms rollout status deployment/kp-hms-redis --timeout=120s

helm upgrade --install kp-hms deploy/helm/kp-hms \\
  --namespace kp-hms \\
  -f deploy/helm/kp-hms/values-minikube.yaml \\
  --wait --timeout 10m
\`\`\`

Add the local hostname and open the application:

\`\`\`bash
echo "$(minikube ip) kp-hms.local" | sudo tee -a /etc/hosts
\`\`\`

Open \`http://kp-hms.local\`.

For subsequent code changes, rebuild the image and upgrade the release:

\`\`\`bash
minikube image build -t kp-hms:local .
helm upgrade kp-hms deploy/helm/kp-hms -n kp-hms \\
  -f deploy/helm/kp-hms/values-minikube.yaml --wait --timeout 10m
\`\`\`

## Architecture: AWS EKS

For AWS, the application chart deploys the HMS web workload into EKS. PostgreSQL and Redis are expected to be managed services outside the Kubernetes cluster rather than single-instance database Pods.

\`\`\`text
GitHub Repository
       |
       v
GitHub Actions CI
  - Prisma validation
  - Typecheck
  - Tests / coverage
       |
       v
Docker build and push
       |
       v
GitHub Container Registry (GHCR)
       |
       v
Amazon EKS Cluster
  ├── AWS Load Balancer Controller (cluster add-on)
  ├── Application Load Balancer (internal by default)
  │    └── HMS Ingress
  ├── HMS Service (ClusterIP)
  │    └── HMS Deployment (2+ replicas)
  └── Helm migration Job
       |
       +---------------------> Amazon RDS for PostgreSQL
       |
       +---------------------> Amazon ElastiCache for Redis
\`\`\`

### AWS components and responsibilities

| Component | Responsibility |
|---|---|
| Amazon EKS | Managed Kubernetes control plane |
| EKS worker nodes / compute | Run HMS application Pods |
| Amazon ECR or GHCR | Store versioned application images; this repository's CI currently publishes to GHCR |
| AWS Load Balancer Controller | Creates and manages the ALB for Kubernetes Ingress |
| Application Load Balancer | Routes approved HTTPS traffic to the HMS service |
| Amazon RDS for PostgreSQL | Managed relational database, backups and high availability |
| Amazon ElastiCache for Redis | Managed Redis endpoint for shared rate limits and cache |
| AWS Secrets Manager / External Secrets | Recommended secret custody and injection |
| ACM | TLS certificate for the approved HMS domain |

### AWS prerequisites

Before installing the Helm chart, the infrastructure team must provision and approve:

1. An EKS cluster, private networking, node capacity and an appropriate Kubernetes context.
2. A PostgreSQL database (for example Amazon RDS) with backups, encryption, monitoring and private network access.
3. A Redis service (for example Amazon ElastiCache) with the required authentication/TLS configuration and private network access.
4. The production Kubernetes Secret named \`kp-hms-runtime\`, preferably synchronized from an approved secrets manager. It must contain every production-required application setting from \`.env.example\`.
5. Access for EKS to pull the GHCR image. If the GHCR package is private, create a namespace-scoped image pull Secret and list it under \`imagePullSecrets\` in \`values-aws.yaml\`.
6. AWS Load Balancer Controller installed with its required IAM permissions (prefer IRSA or EKS Pod Identity).
7. An ACM certificate in the same AWS region as the ALB and an approved DNS record.

### Deploy to EKS

First select the correct AWS/EKS context and create the namespace:

\`\`\`bash
aws eks update-kubeconfig --region <aws-region> --name <eks-cluster-name>
kubectl config current-context
kubectl create namespace kp-hms
\`\`\`

Provision \`kp-hms-runtime\` using the approved secret-management process. Do not commit a Secret manifest or paste production credentials into Helm values.

Update \`deploy/helm/kp-hms/values-aws.yaml\` for the approved hostname, ACM certificate ARN, image pull Secret (if required), and immutable image tag. The CI workflow publishes \`sha-<short-sha>\` image tags to:

\`\`\`text
ghcr.io/kp-hms-org/kp-provincial-hms
\`\`\`

Install or upgrade:

\`\`\`bash
helm upgrade --install kp-hms deploy/helm/kp-hms \\
  --namespace kp-hms \\
  -f deploy/helm/kp-hms/values-aws.yaml \\
  --set image.tag=sha-<short-sha> \\
  --wait --timeout 15m

kubectl -n kp-hms get pods,services,ingress,jobs
\`\`\`

The AWS values file defaults to an **internal** ALB. Do not expose a public internet-facing endpoint until the organization approves the network, DNS, WAF, identity, privacy and security requirements.

## How CI/CD fits together

The existing \`.github/workflows/ci-cd.yml\` runs CI for pull requests and pushes to \`develop\` and \`main\`. It validates Prisma, generates the client, applies migrations to the CI database, runs TypeScript checks and tests, and builds/pushes the Docker image on pushes to those two branches.

The added \`.github/workflows/helm-validation.yml\` lints the Helm chart and renders manifests with both Minikube and AWS values on matching pull requests and pushes to \`develop\` or \`main\`.

Recommended contribution/release flow:

\`\`\`text
Feature branch (for example nk)
       |
       v
Pull Request to develop
       |
       v
CI tests + Helm lint/render
       |
       v
Review and merge
       |
       v
develop push -> Docker image tagged sha-<short-sha> and develop
       |
       v
Deploy selected immutable image to Minikube / staging EKS
       |
       v
Production approval
       |
       v
Deploy the same tested image to production EKS
\`\`\`

A push to a personal feature branch does not currently publish a container image; the PR targeting \`develop\` runs CI and Helm validation. After merge, the CI workflow publishes the image.

## Important application and production notes

- The chart runs the Next.js standalone server on port 3000.
- The chart uses a dedicated Helm pre-install/pre-upgrade Job to run \`prisma migrate deploy\` once. The web Deployment starts \`node server.js\` directly to avoid running migrations concurrently in each replica.
- The chart expects a pre-created Secret named \`kp-hms-runtime\`. Secret values are not stored in this repository or in Helm values.
- Minikube PostgreSQL and Redis are for local development only. They are not a production high-availability database/cache design.
- The current \`/api/health\` endpoint is process-level health only; add a database-aware readiness endpoint before production acceptance.
- The repository documents worker/outbox responsibilities, but runnable worker entrypoints were not confirmed in the current code. This chart deploys the web application and migration Job only.
- The demo patient-file signer/storage adapter is not production-ready. Implement and approve a real storage provider before enabling medical-record downloads in production.
- Configure real SMS and email providers before enabling production patient/staff notification flows. Development senders refuse to send in production.
- Confirm the app's required production environment variables and key custody/rotation plan with the application/security owners before go-live.
- The current chart is a deployment starter. It has not been certified by a live Minikube or EKS installation in this repository change.

## Validate locally

Run these commands before opening or reviewing a deployment pull request:

\`\`\`bash
helm lint deploy/helm/kp-hms

helm template kp-hms deploy/helm/kp-hms \\
  --namespace kp-hms \\
  -f deploy/helm/kp-hms/values-minikube.yaml

helm template kp-hms deploy/helm/kp-hms \\
  --namespace kp-hms \\
  -f deploy/helm/kp-hms/values-aws.yaml \\
  --set image.tag=sha-validation

kubectl apply --dry-run=client -f deploy/k8s/minikube/data-services.yaml
\`\`\`

For the detailed operational runbook, troubleshooting notes and full commands, see [deploy/k8s/README.md](deploy/k8s/README.md).

### One-command Minikube deployment

A helper script is available at the repository root to build the local HMS image and deploy the Minikube stack (PostgreSQL, Redis, Helm application, and migration Job):

```bash
cp .env.example .env.k8s
# Edit .env.k8s and configure POSTGRES_PASSWORD, DATABASE_URL, REDIS_URL,
# and all required application secrets before continuing.
bash deploy-hms.sh
```

The script requires Docker, Minikube, kubectl, Helm, and sudo access to add the local hostname to `/etc/hosts`. It expects `DATABASE_URL` to use `kp-hms-postgres:5432/kp_hms` and `REDIS_URL` to use `redis://kp-hms-redis:6379`. Use a URL-safe database password and make sure it matches the password embedded in `DATABASE_URL`. This is a local development helper, not a production deployment script. If PostgreSQL already initialized its persistent volume with a different password, reconcile that database password before rerunning the script.
