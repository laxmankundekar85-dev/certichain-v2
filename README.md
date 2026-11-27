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

