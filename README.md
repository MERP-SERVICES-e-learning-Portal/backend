# High-End Automated & AI-Integrated LMS Backend

Enterprise, API-first E-Learning Portal backend engineered with a **strict relational PostgreSQL + `pgvector` architecture**, **event-driven smart automation (Transactional Outbox + Redis BullMQ)**, and a **dedicated Python FastAPI AI & RAG Intelligence Service**.

## Architecture

- **`services/core-api` (TypeScript + NestJS):** Hexagonal/Modular Monolith handling Auth/RBAC, Multi-Tenant Organizations, Courses/Modules/Lessons, Enrollments & Idempotent Progress, Assessments, Cryptographic Certificates, and the Transactional Outbox + BullMQ Workers.
- **`services/ai-service` (Python 3.12 + FastAPI):** RAG Course Copilot (`pgvector` hybrid search with timestamped citations), Automated Quiz/Rubric Generator, and AI Submission Grader.
- **`infra/docker` & `infra/k8s`:** Multi-stage non-root Dockerfiles, full `docker-compose.yml` local stack, and Kubernetes manifests with `HorizontalPodAutoscaler` (HPA), TLS Ingress, and health probes.

## Quickstart (Local Docker Stack)

```bash
cp .env.example .env
docker compose up --build -d
```

- **Core API Swagger Docs:** `http://localhost:3000/docs`
- **AI Service OpenAPI Docs:** `http://localhost:8000/docs`
- **MinIO Console (Local S3):** `http://localhost:9001`
- **Meilisearch:** `http://localhost:7700`

## Kubernetes Deployment

```bash
kubectl apply -f infra/k8s/namespace.yaml
kubectl apply -f infra/k8s/
```
