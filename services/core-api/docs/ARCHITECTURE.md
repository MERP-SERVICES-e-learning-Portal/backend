# Enterprise Automated & AI-Integrated LMS — Senior Engineering Documentation

> **Audience:** Backend, AI, DevOps, and Platform Engineers  
> **Scope:** API-First Backend, Relational + Vector Data Layer, Event-Driven Automation, Zero-Trust Verification, Dual-Control Governance, S3 Storage Architecture, Docker, and Kubernetes.

---

## 1. Executive Architecture Overview

This platform is engineered as an **Event-Driven Modular Monolith** (`services/core-api` in **TypeScript / NestJS**) paired with a dedicated **AI & Media Intelligence Microservice** (`services/ai-service` in **Python 3.12 / FastAPI**).

### Core Technology Stack
| Component | Technology | Responsibility |
| :--- | :--- | :--- |
| **Core API & Workers** | TypeScript, NestJS 10, Prisma 5 | Domain logic, RBAC, Maker-Checker governance, Outbox poller, BullMQ workers |
| **AI Intelligence Service** | Python 3.12, FastAPI, HTTPX | RAG Course Copilot, automated quiz generation, AI rubric grading, transcript chunking |
| **Primary Database** | PostgreSQL 16 + `pgvector` | Strict relational ACID integrity + `vector(1536)` embeddings |
| **Cache, Queues & Pub/Sub** | Redis 7 + BullMQ | Job queues + DLQ, sliding-window rate limiting, JWT JTI revocation, hashed OTPs, SSE Pub/Sub |
| **Object Storage** | AWS S3 / MinIO (`@aws-sdk/client-s3`) | Zone-isolated private storage with presigned PUT/GET URLs |
| **Full-Text Search** | Meilisearch v1.11 | Fast course & catalog search |
| **Containers & Orchestration** | Docker (multi-stage) + Kubernetes | Local dev/prod Compose parity + K8s HPA autoscaling & TLS Ingress |

### System Topology

```mermaid
flowchart TD
    Clients["Web / Mobile / Admin Portals"] --> Ingress["K8s Ingress (TLS + Rate Limiting)"]
    Ingress --> CoreAPI["Core LMS API Pods (NestJS)"]
    Ingress --> AIService["AI Service Pods (FastAPI)"]
    Ingress --> SSE["SSE Stream (/api/v1/events/stream)"]

    CoreAPI --> PG[("PostgreSQL 16 + pgvector")]
    CoreAPI --> Redis[("Redis 7 (Cache, Queues, OTP, Pub/Sub)")]
    CoreAPI --> S3[("S3 / MinIO (4 Private Zones)")]

    CoreAPI -- "Transactional Outbox" --> Outbox["Outbox Poller -> BullMQ"]
    Outbox --> MediaW["Media Worker (HLS + VTT)"]
    Outbox --> CertW["Certificate Worker (SHA-256 PDF)"]
    Outbox --> AutoW["Automation & AI Bridge Worker"]
    Outbox --> DLQ["Dead-Letter Queue (DLQ)"]

    AutoW --> AIService
    Redis -- "Pub/Sub" --> SSE
```

---

## 2. Zero-Trust Security, Verification & Maker-Checker Governance

### 2.1 Multi-Stage User Verification (`UNVERIFIED` → `VERIFIED`)
Users are **not trusted by default**:
1. **Email OTP Verification:** `POST /api/v1/verification/email/request` generates a 6-digit OTP, stores its **SHA-256 hash** in Redis (`otp:email:{userId}`, 10-minute TTL, max 5 attempts), and emits `verification.email_otp_requested` via the Outbox.
2. **Identity / KYC Submission:** `POST /api/v1/verification/identity/presign` issues a presigned PUT URL to the `kyc-private/` S3 zone; `POST /api/v1/verification/identity/submit` creates a `UserVerification` (`PENDING_REVIEW`).
3. **Fail-Fast Production Secrets:** `src/main.ts` aborts startup in `NODE_ENV=production` if `JWT_ACCESS_SECRET` or `JWT_REFRESH_SECRET` is missing, under 32 characters, or a placeholder.
4. **Token Rotation & Revocation:** `POST /api/v1/auth/refresh` rotates refresh tokens and revokes the previous `jti` in Redis.

### 2.2 Dual-Control Maker-Checker Workflow (`Admin` → `Super Admin`)
Sensitive student-facing actions created by an `ORG_ADMIN` (**Maker**) cannot reach students until vetted and approved by a different `SUPER_ADMIN` (**Checker**):

```mermaid
sequenceDiagram
    actor Admin as ORG_ADMIN (Maker)
    participant API as Core API (GovernanceService)
    participant DB as PostgreSQL (ApprovalRequest)
    actor Super as SUPER_ADMIN (Checker)

    Admin->>API: POST /api/v1/admin/courses/:id/request-publish
    API->>DB: Insert ApprovalRequest (PENDING) + OutboxEvent + AuditLog
    API-->>Admin: 201 Created (Pending Super Admin Vetting)

    Super->>API: GET /api/v1/super-admin/approvals/pending
    Super->>API: POST /api/v1/super-admin/approvals/:id/decide (APPROVE)
    API->>API: Enforce makerId !== checkerId (Four-Eyes Check)
    API->>DB: Atomic TX: Mark APPROVED + Publish Course + Write AuditLog
    API-->>Super: 200 OK (Action Executed)
```

---

## 3. Zone-Based S3 Storage Architecture

All buckets are **private by default** (no public ACLs). Every object is tracked in the `StorageObject` table (`zone`, `bucket`, `objectKey`, `mimeType`, `sizeBytes`, `scanStatus`):

| Zone (`StorageZone`) | S3 Key Prefix | Access Pattern |
| :--- | :--- | :--- |
| `KYC_PRIVATE` | `kyc-private/{orgId}/{userId}/{uuid}-{file}` | Presigned PUT by user; 120s presigned GET for Admin/SuperAdmin review only |
| `RAW_MEDIA` | `raw-media/{orgId}/{userId}/{uuid}-{file}` | Presigned PUT by Instructor; consumed by Media Worker |
| `HLS_PROTECTED` | `hls-protected/{orgId}/...` | Adaptive `.m3u8` + `.vtt` served to enrolled learners |
| `CERTIFICATES` | `certificates/{orgId}/{hash}.pdf` | Immutable generated PDFs linked to `Certificate.verificationHash` |

---

## 4. Relational & Vector Database Model (`PostgreSQL 16 + pgvector`)

Defined in `services/core-api/prisma/schema.prisma` and initialized via `services/core-api/prisma/init.sql`:
- **Tenancy & Identity:** `Organization`, `User`, `UserVerification`, `AuditLog`
- **Governance & Storage:** `ApprovalRequest`, `StorageObject`
- **Curriculum & Media:** `Course`, `Module` (supports `unlockAfter` drip days), `Lesson`, `MediaAsset`, `TranscriptChunk` (`vector(1536)`)
- **Learning & Outcomes:** `Enrollment`, `LessonProgress`, `Assessment`, `Question`, `Submission`, `Grade`, `Certificate`
- **Eventing & Automation:** `AutomationRule`, `OutboxEvent` (`PENDING` → `PUBLISHED` / `FAILED`)

---

## 5. Complete API Reference

Swagger / OpenAPI 3.1 UI is served at **`/docs`** (Core API) and **`/docs`** (AI Service on port `8000`).

### Core API (`/api/v1`)
| Domain | Method & Path | Role(s) | Purpose |
| :--- | :--- | :--- | :--- |
| **Health** | `GET /health/live`, `GET /health/ready` | Public | K8s liveness & Postgres/Redis readiness probes |
| **Auth** | `POST /auth/register`, `login`, `refresh`, `logout`, `GET /auth/me` | Public / Auth | Rate-limited auth, JWT + refresh rotation, Redis JTI revocation |
| **Verification** | `GET /verification/status`, `POST /verification/email/request`, `email/confirm`, `identity/presign`, `identity/submit` | Auth | Email OTP + private S3 KYC submission |
| **Student** | `GET /student/dashboard` | Student+ | Learner dashboard, verification flag, enrollments, certificates |
| **Courses** | `GET /courses`, `search?q=`, `:courseId`, `POST /courses`, `:courseId/modules`, `modules/:id/lessons`, `lessons/:id/media/presign`, `lessons/:id/media`, `GET /courses/lessons/:id/playback` | Auth / Instructor+ | Multi-tenant curriculum & media pipeline |
| **Enrollments** | `GET /enrollments/my`, `:enrollmentId`, `POST /enrollments/courses/:courseId`, `:enrollmentId/lessons/:lessonId/heartbeat` | Auth | Idempotent watch-time progress, drip unlock calculation, auto-completion |
| **Assessments** | `POST /assessments/lessons/:lessonId`, `GET /assessments/:id`, `:id/submissions`, `POST /assessments/:id/enrollments/:eid/submit` | Instructor+ / Student | Auto-graded quizzes + Outbox-queued AI rubric grading |
| **Certificates** | `GET /certificates/verify/:hash` | Public | Cryptographic SHA-256 certificate verification |
| **Admin (Maker)** | `GET /admin/verifications/pending`, `POST /admin/verifications/:id/request-approve`, `courses/:id/request-publish`, `users/:id/request-suspend` | `ORG_ADMIN`, `SUPER_ADMIN` | Submits vetted actions into Super Admin approval queue |
| **Super Admin (Checker)** | `GET /super-admin/approvals/pending`, `POST /super-admin/approvals/:id/decide`, `GET /super-admin/audit-logs` | `SUPER_ADMIN` | Four-eyes approval execution & org-wide audit trail |
| **Automation & Ops** | `POST /automation/courses/:id/rules`, `GET /automation/courses/:id/rules`, `PATCH /automation/rules/:id/toggle`, `GET /automation/dlq` | Instructor+ / Admin+ | Configurable automation rules & BullMQ DLQ inspection |
| **Analytics & SSE** | `GET /analytics/courses/:courseId`, `GET /events/stream` | Instructor+ / Auth | Course KPIs & real-time Redis Pub/Sub SSE stream |

### AI Intelligence Service (`:8000/ai`)
- `POST /ai/ingest/transcript`: Chunks timestamped lecture transcripts for `pgvector` indexing.
- `POST /ai/tutor/ask`: RAG Course Copilot returning grounded answers with timestamp citations.
- `POST /ai/generate/assessment`: Auto-generates MCQs and explanations from lecture transcripts.
- `POST /ai/grade/submission`: Evaluates open-ended submissions against instructor rubrics.

---

## 6. DevOps, Docker, Kubernetes & CI/CD Runbook

### Quick Commands (`Makefile`)
```bash
make help        # List all DevOps, Docker, DB, K8s & Git commands
make dev-up      # Start local dev stack with hot reload (Postgres, Redis, Meilisearch, MinIO, APIs)
make prod-up     # Start hardened production Compose stack (resource limits, no-new-privileges)
make db-push     # Push Prisma schema to PostgreSQL
make db-seed     # Seed merp-services org, instructor, student, course, quiz & automation rule
make db-backup   # Create timestamped pg_dump in backups/
make k8s-apply   # Deploy namespace, ConfigMap, Postgres, Redis, APIs, Workers, HPA & Ingress
make push msg="feat: your message"
```

### CI/CD Pipelines (`.github/workflows/`)
- **`ci.yml`** (on push/PR to `develop` & `main`): Validates Prisma schema, builds NestJS (`npm run build`), syntax-checks Python AI service (`python -m compileall app`), and verifies production Docker builds.
- **`cd.yml`** (on push to `main` or `v*` tags): Publishes `lms-core-api` and `lms-ai-service` images to `ghcr.io` and rolls out Kubernetes deployments when `KUBE_CONFIG_DATA` is configured.
