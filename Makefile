.PHONY: help dev-up dev-down dev-clean dev-logs prod-up prod-down prod-build db-migrate db-seed db-push db-studio db-backup push

COMPOSE_DEV  = docker compose -f docker-compose.yml -f docker-compose.dev.yml
COMPOSE_PROD = docker compose -f docker-compose.yml -f docker-compose.prod.yml

help: ## Show available Docker, Database & Git commands
	@grep -E '^[a-zA-Z0-9_-]+:.*?## .*$$' $(MAKEFILE_LIST) | awk 'BEGIN {FS = ":.*?## "}; {printf "  \033[36m%-16s\033[0m %s\n", $$1, $$2}'

# --- Docker Development ---
dev-up: ## Start full local dev stack with hot reload (Postgres, Redis, Meilisearch, MinIO, APIs)
	$(COMPOSE_DEV) up --build -d

dev-down: ## Stop local dev stack and remove orphaned containers
	$(COMPOSE_DEV) down --remove-orphans

dev-clean: ## Full cleanup: stop dev stack, remove orphans, volumes, and network
	$(COMPOSE_DEV) down -v --remove-orphans
	docker network rm backend_default 2>/dev/null || true

dev-logs: ## Tail logs from all dev containers
	$(COMPOSE_DEV) logs -f

# --- Docker Production ---
prod-build: ## Build hardened production Docker images
	$(COMPOSE_PROD) build

prod-up: ## Start hardened production stack
	$(COMPOSE_PROD) up -d --build

prod-down: ## Stop production stack and remove orphaned containers
	$(COMPOSE_PROD) down --remove-orphans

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

# --- Git Workflow ---
push: ## Stage, commit, and push current branch: make push msg="feat: your message"
	@test -n "$(msg)" || (echo 'Usage: make push msg="your commit message"' && exit 1)
	git add .
	git commit -m "$(msg)"
	git push origin HEAD
