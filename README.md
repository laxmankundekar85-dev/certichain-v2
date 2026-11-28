# CertiChain V2

> **Blockchain-Based Multi-Institution Academic Certificate Verification and Management System**

[![NestJS](https://img.shields.io/badge/NestJS-10.x-red?logo=nestjs)](https://nestjs.com)
[![React](https://img.shields.io/badge/React-18.x-blue?logo=react)](https://react.dev)
[![Solidity](https://img.shields.io/badge/Solidity-0.8.24-grey?logo=solidity)](https://soliditylang.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue?logo=postgresql)](https://postgresql.org)
[![Ethereum](https://img.shields.io/badge/Ethereum-Sepolia-purple?logo=ethereum)](https://ethereum.org)

---

## Problem Statement

Fake academic certificates are a serious problem. Companies waste days manually verifying credentials with universities. CertiChain V2 makes verification instant, tamper-proof, and trustless using Ethereum smart contracts.

## How It Works

1. An approved institution issues a certificate → backend generates a PDF.
2. Backend computes the **SHA-256 hash** of the PDF and submits it to a Solidity smart contract.
3. The hash is stored immutably on Ethereum with the certificate ID and issuer information.
4. A QR code pointing to the verification URL is generated.
5. Anyone can verify a certificate by scanning the QR, entering the ID, or uploading the PDF.
6. If the PDF was modified even by one character, the hash won't match → **tamper detected**.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 · TypeScript · Vite · Tailwind CSS · shadcn/ui · Framer Motion |
| Backend | NestJS · TypeScript · REST API · Swagger |
| Database | PostgreSQL 16 · Prisma ORM |
| Blockchain | Solidity 0.8.24 · Hardhat · OpenZeppelin · Ethers.js |
| Auth | JWT · Argon2id · Passport.js |
| Jobs | BullMQ · Redis |
| Storage | Local (dev) · AWS S3 (prod) |

---

## Quick Start

### Prerequisites
- Node.js ≥ 20
- Docker Desktop
- Git

### 1. Clone & Install
```bash
git clone https://github.com/your-org/certichain-v2.git
cd certichain-v2
npm install
```

### 2. Configure Environment
```bash
cp .env.example .env
# Edit .env — the defaults work for local development as-is
```

### 3. Start Infrastructure (PostgreSQL + Redis)
```bash
docker-compose up -d postgres redis
```

### 4. Run Database Migration & Seed
```bash
npm run db:migrate
npm run db:seed
```

### 5. Start Hardhat Local Blockchain (new terminal)
```bash
cd blockchain
npx hardhat node
```

### 6. Deploy Smart Contract (new terminal)
```bash
cd blockchain
npx hardhat run scripts/deploy.ts --network localhost
# Copy the printed CONTRACT_ADDRESS into your .env
```

### 7. Start All Services
```bash
npm run dev
```

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend API | http://localhost:3000/api |
| Swagger Docs | http://localhost:3000/api/docs |
| Health Check | http://localhost:3000/api/health |

### 8. Demo Credentials

| Role | Email | Password |
|---|---|---|
| Super Admin | superadmin@certichain.dev | SuperAdmin@123 |
| Institution Admin | admin@demo-college.edu | InstAdmin@123 |
| Student | student@demo-college.edu | Student@123 |

---

## Project Structure

```
certichain-v2/
├── apps/
│   ├── frontend/          # React + Vite + TypeScript
│   └── backend/           # NestJS + Prisma
├── blockchain/            # Solidity + Hardhat
├── packages/
│   └── shared-types/      # Shared TypeScript types
├── docs/                  # Architecture docs + project report
├── docker-compose.yml     # PostgreSQL + Redis
└── .env.example           # Environment variable template
```

---

## Running Tests

```bash
# Smart contract tests
cd blockchain && npx hardhat test

# Backend unit tests
cd apps/backend && npm test

# Backend test coverage
cd apps/backend && npm run test:cov
```

---

## Sepolia Testnet Deployment

```bash
# 1. Get test ETH from https://sepoliafaucet.com/
# 2. Configure .env:
#    BLOCKCHAIN_RPC_URL=https://sepolia.infura.io/v3/YOUR_PROJECT_ID
#    BLOCKCHAIN_NETWORK=sepolia
#    CHAIN_ID=11155111
#    ISSUER_PRIVATE_KEY=0x<your-test-wallet-private-key>

# 3. Deploy
cd blockchain
npx hardhat run scripts/deploy-sepolia.ts --network sepolia

# 4. Update CONTRACT_ADDRESS in .env
```

---

## CertiChain V3 — Phase 2: Advanced Credential Engine

Phase 2 upgrades the certificate module into a reusable Credential Management Engine while keeping all V2 `/api/*` endpoints and the deployed V2 Sepolia contract (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`) intact:

- **12+ Credential Types (`/api/v3/credential-types`)**: 12 built-in system types (`DEGREE`, `DIPLOMA`, `COURSE_COMPLETION`, `TRAINING`, `INTERNSHIP`, `ACHIEVEMENT`, `PROFESSIONAL_CERTIFICATION`, `ACADEMIC_TRANSCRIPT`, `PARTICIPATION`, `RESEARCH_PROJECT`, `SKILL_CREDENTIAL`, `CUSTOM`) plus institution-scoped custom types.
- **Versioned Credential Template Builder (`/api/v3/templates`)**: Portrait/landscape layouts, custom primary/accent colors, logo & signature uploads, dynamic fields, PDF preview, and immutable published versions (editing a published/used template automatically forks a new draft version).
- **Credential Schema Engine (`/api/v3/schemas`)**: Zod-validated dynamic schemas supporting 9 field types (`text`, `number`, `date`, `email`, `url`, `boolean`, `select`, `multiselect`, `textarea`) with versioned immutability and no executable code.
- **Extended Credential Lifecycle (`/api/v3/credentials`)**: Enforced state transitions across `PENDING`, `ISSUED`, `ACTIVE`, `SUSPENDED`, `REINSTATED`, `REVOKED`, `EXPIRED`, `SUPERSEDED`, and `FAILED`, with expiry checks, superseding relationships, and append-only `CredentialStatusHistory`.

See [Phase 2 Credential Engine Architecture](docs/architecture/phase2-credential-engine.md) for full details.

---

## CertiChain V3 — Phase 3: Bulk Credential Issuance & Issuer Management

Phase 3 adds enterprise-grade **Authorized Issuer Management** and a **Bulk Credential Issuance Engine** under `/api/v3/issuers/*` and `/api/v3/batches/*`:

- **Authorized Issuers & Invitations (`/api/v3/issuers`)**: Multi-issuer accounts per institution with granular credential-type permissions, single-use SHA-256 hashed invitation tokens with expiry/resend/revocation, suspension/reactivation/revocation, and Ethers.js v6 signed-challenge wallet ownership verification (no private keys ever stored).
- **Bulk Credential Issuance (`/api/v3/batches`)**: Secure CSV/XLSX upload (`exceljs` with formula-injection neutralization), column mapping, row-by-row Zod schema & duplicate/conflict validation, inline error correction, controlled-concurrency BullMQ + Redis-fallback background worker, Phase 1 idempotency & on-chain reconciliation, live progress polling, safe retry/cancellation, and CSV/XLSX result reports.

See [Phase 3 Bulk Issuance & Issuer Architecture](docs/architecture/phase3-bulk-and-issuers.md) for sequence diagrams and security details.

---

## CertiChain V3 — Phase 4: Blockchain Infrastructure & Smart Contract Upgrade

Phase 4 introduces `CertiChainRegistryV3.sol` (`blockchain/contracts/CertiChainRegistryV3.sol`) alongside the preserved V2 Sepolia contract (`0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`):

- **Multi-Institution & Multi-Issuer On-Chain RBAC:** `PLATFORM_ADMIN_ROLE`, `INSTITUTION_ADMIN_ROLE`, `AUTHORIZED_ISSUER_ROLE`, `PAUSER_ROLE` with strict institution ownership enforcement.
- **Full On-Chain Lifecycle:** `ACTIVE`, `SUSPENDED`, `REVOKED`, `EXPIRED`, and `SUPERSEDED` with enforced state transitions and zero student PII on-chain.
- **Domain-Separated Merkle Batch Anchoring:** `registerBatchRoot()` and `verifyBatchProof()` with `CERTICHAIN_V3_MERKLE_LEAF` double-hashed leaves and individual credential revocation checks.
- **Event Indexer & V2/V3 Compatibility (`/api/v3/blockchain/*`):** Past-log recovery, `[txHash, logIndex]` idempotent deduplication, chain reorg rollback, and unified V2/V3/Merkle verification.

See [Phase 4 Blockchain V3 Architecture](docs/architecture/phase4-blockchain-v3.md) for full details and deployment checklist.

---

## CertiChain V3 — Phase 5: W3C Verifiable Credentials, Employer Portal & Observability

- **W3C Verifiable Credentials & IETF SD-JWT (`/api/v3/vc/*`):** Standards-based `VerifiableCredential` JSON-LD export with `Ed25519Signature2020` proofs, DID document (`/api/v3/vc/did-document`), and privacy-preserving SD-JWT selective disclosure share links (`/share/:token`).
- **Employer Portal (`/api/v3/employer/*`):** Candidate consent requests, student approval/denial inbox, W3C VC & SD-JWT verification, and verification history.
- **Observability & Notifications:** Prometheus metrics (`/api/metrics` via `prom-client`), `x-trace-id` correlation, V3 analytics intelligence (`/api/analytics/v3-intelligence`), and configurable SMTP email via `nodemailer`.

See [Phase 5 Production & VC Architecture](docs/architecture/phase5-vc-observability-production.md).

---

## Deployments

| Environment | Frontend | Backend API | Database | Network |
|---|---|---|---|---|
| **Production** (`main`) | https://certichain-v2.vercel.app | https://certichain-backend-mn8q.onrender.com/api | Render PostgreSQL (`certichain-db`) | Ethereum Sepolia (`11155111`) |
| **Staging** (`staging`) | https://certichain-frontend-staging.vercel.app | https://certichain-backend-staging.onrender.com/api | Neon PostgreSQL (`certichain-staging`) | Ethereum Sepolia (`11155111`) |

- **Deployed Sepolia Contracts:**
  - **V2 (`CertiChainRegistry`):** `0xD96Fe542Af78aFFF4F7e06a498BDF6D8CC801F0f`
  - **V3 (`CertiChainRegistryV3`):** `0xA0F323A92cD539D4dCc50B21BAD9631e521DfFB5`
- **Staging Blueprint:** Configured via [`render.staging.yaml`](render.staging.yaml) (Render Docker web service) and Vercel (`apps/frontend`, `staging` branch).

---

## Team

| Member | Role |
|---|---|
| Member 1 | Frontend Developer (React, TypeScript, UI) |
| Member 2 | Backend Developer (NestJS, PostgreSQL, APIs) |
| Member 3 | Blockchain Developer (Solidity, Hardhat, Ethers.js) |
| Member 4 | Integration & Testing (PDF, QR, Docker, Docs) |

---

## License

MIT © CertiChain V2 Team — College Project

