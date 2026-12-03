.PHONY: help dev-up dev-down dev-logs prod-up prod-down prod-build db-migrate db-seed db-push db-studio db-backup k8s-apply k8s-status k8s-delete push

COMPOSE_DEV  = docker compose -f docker-compose.yml -f docker-compose.dev.yml
COMPOSE_PROD = docker compose -f docker-compose.yml -f docker-compose.prod.yml

help: ## Show available DevOps, Docker, Database, K8s & Git commands
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

# --- Docker Development ---
dev-up: ## Start full local dev stack with hot reload (Postgres, Redis, Meilisearch, MinIO, APIs)
	$(COMPOSE_DEV) up --build -d

dev-down: ## Stop local dev stack
	$(COMPOSE_DEV) down

dev-logs: ## Tail logs from all dev containers
	$(COMPOSE_DEV) logs -f

# --- Docker Production ---
prod-build: ## Build hardened production Docker images
	$(COMPOSE_PROD) build

prod-up: ## Start hardened production stack
	$(COMPOSE_PROD) up -d --build

prod-down: ## Stop production stack
	$(COMPOSE_PROD) down

# --- Database (PostgreSQL + Prisma + pgvector) ---
db-push: ## Push Prisma schema directly to PostgreSQL (local dev)
	cd services/core-api && npx prisma db push

db-migrate: ## Run production Prisma migrations
	cd services/core-api && npx prisma migrate deploy

db-seed: ## Seed database with initial org, users, course, quiz & automation rule
	cd services/core-api && npm run prisma:seed

db-studio: ## Open Prisma Studio database GUI
	cd services/core-api && npx prisma studio

db-backup: ## Dump PostgreSQL database to backups/ directory
	@mkdir -p backups
	docker exec lms-postgres pg_dump -U $${POSTGRES_USER:-lms_admin} $${POSTGRES_DB:-lms_core} > backups/lms_$$(date +%Y%m%d_%H%M%S).sql
	@echo "Backup saved to backups/"

# --- Kubernetes ---
k8s-apply: ## Apply all Kubernetes manifests to cluster
	kubectl apply -f infra/k8s/namespace.yaml
	kubectl apply -f infra/k8s/configmap.yaml
	kubectl apply -f infra/k8s/redis.yaml
	kubectl apply -f infra/k8s/postgres.yaml
	kubectl apply -f infra/k8s/core-api.yaml
	kubectl apply -f infra/k8s/workers.yaml
	kubectl apply -f infra/k8s/ai-service.yaml
	kubectl apply -f infra/k8s/ingress.yaml

k8s-status: ## Check pods, services, and HPA status in lms-prod namespace
	kubectl get pods,svc,hpa -n lms-prod

k8s-delete: ## Tear down lms-prod Kubernetes resources
	kubectl delete namespace lms-prod

# --- Git Workflow ---
push: ## Stage, commit, and push current branch: make push msg="feat: your message"
	@test -n "$(msg)" || (echo 'Usage: make push msg="your commit message"' && exit 1)
	git add .
	git commit -m "$(msg)"
	git push origin HEAD
