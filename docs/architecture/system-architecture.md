# CertiChain V2 — System Architecture

## 6-Layer Hybrid Blockchain Architecture

1. **Frontend Layer (`apps/frontend`)**: React 18, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts.
2. **Backend API Layer (`apps/backend`)**: NestJS modular REST API with JWT + Argon2id authentication, RBAC guards, PDFKit certificate generator, QRCode generator, SHA-256 hashing, and Ethers.js v6 blockchain integration.
3. **Database Layer (PostgreSQL 16 + Prisma ORM)**: Stores relational metadata (`users`, `institutions`, `institution_admin_mappings`, `students`, `certificates`, `certificate_transactions`, `verification_logs`, `revocation_logs`, `audit_logs`).
4. **Blockchain Layer (`blockchain/contracts/CertiChainRegistry.sol`)**: Solidity `0.8.24` with OpenZeppelin `AccessControl` and `Pausable`. Anchors `certificateId`, `bytes32` SHA-256 hash, authorized issuer wallet, timestamp, and revocation status.
5. **Off-Chain Storage Layer (`StorageService`)**: Stores final PDF bytes and QR PNGs outside the public blockchain under backend access control.
6. **Infrastructure & CI/CD**: Dockerfiles for backend & frontend, `docker-compose.yml` for PostgreSQL + Redis, `.github/workflows/ci.yml`, and Vercel deployment for the React SPA.

```mermaid
flowchart TD
    Clients["Super Admin · Institution Admin · Student · Verifier"] --> FE["React + Vite Frontend"]
    FE -->|"HTTPS REST + JWT"| BE["NestJS Backend API"]
    BE -->|"Prisma ORM"| PG[("PostgreSQL 16")]
    BE -->|"PDF + QR Files"| ST["Off-Chain Private Storage"]
    BE -->|"Ethers.js v6"| SC["CertiChainRegistry.sol (Ethereum)"]
```

