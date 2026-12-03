# High-End Automated & AI-Integrated LMS Backend

Enterprise, API-first E-Learning Portal backend engineered with a **strict relational PostgreSQL + `pgvector` architecture**, **Zero-Trust Verification & Dual-Control Maker-Checker Governance**, **Zone-Based S3 Storage**, **event-driven smart automation (Transactional Outbox + Redis BullMQ)**, and a **dedicated Python FastAPI AI Intelligence Service**.

## Services

- **`services/core-api` (TypeScript + NestJS):** Modular Monolith handling Auth/RBAC, Email OTP & KYC Verification, Maker-Checker Governance (`Admin` -> `Super Admin`), Student/Admin/SuperAdmin Portals, Zone-Based S3 Storage, Courses/Modules/Lessons, Enrollments & Drip Unlocks, Assessments, Cryptographic Certificates, Analytics, SSE Events, and Transactional Outbox + BullMQ Workers.
- **`services/ai-service` (Python 3.12 + FastAPI):** RAG Course Copilot, Automated Quiz/Rubric Generator, AI Submission Grader, and Transcript Chunking.

## Quickstart (Local Docker Dev Stack)

```bash
cp .env.example .env
make dev-up
make db-push
make db-seed
```

- **Core API Swagger Docs:** `http://localhost:3000/docs`
- **AI Service OpenAPI Docs:** `http://localhost:8000/docs`
- **MinIO Console (Local S3):** `http://localhost:9001`
- **Meilisearch:** `http://localhost:7700`

*(Kubernetes manifests and cluster provisioning are managed in the separate infrastructure repository.)*
