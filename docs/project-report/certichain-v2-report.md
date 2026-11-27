# CertiChain V2 — College Project Report & Viva Guide

## 1. Abstract
CertiChain V2 is a multi-institution academic certificate issuance, management, and verification platform built on Ethereum smart contracts, PostgreSQL, NestJS, and React. Rather than storing confidential student documents on a public blockchain, the system computes a deterministic SHA-256 hash of each generated PDF certificate, stores the PDF in private off-chain storage, and anchors the certificate ID, SHA-256 digest, authorized issuer address, and revocation state on-chain via `CertiChainRegistry.sol`.

## 2. Problem Statement & Proposed Solution
- **Problem:** Manual verification of paper/PDF academic certificates is slow and vulnerable to tampering and forged documents.
- **Solution:** Institutions onboard via Super Admin approval, issue PDFs with embedded QR codes, and anchor SHA-256 hashes on Ethereum. Any employer can verify a certificate in seconds by scanning the QR code, entering the Certificate ID, or uploading the PDF file.

## 3. System Architecture Summary
- **Frontend (`apps/frontend`):** React 18, TypeScript, Vite, Tailwind CSS, React Hook Form, Zod, TanStack Query, Recharts.
- **Backend (`apps/backend`):** NestJS, Prisma ORM, PostgreSQL 16, JWT + Argon2id, PDFKit, QRCode, Ethers.js v6, Swagger (`/api/docs`).
- **Blockchain (`blockchain/`):** Solidity `0.8.24`, Hardhat, OpenZeppelin `AccessControl` & `Pausable`.

## 4. Key Viva Questions & Answers
1. **Why not store the entire PDF on Ethereum?**
   Storing files on-chain is prohibitively expensive in gas and exposes private student records publicly. Storing only the 32-byte SHA-256 hash preserves privacy and minimizes gas while guaranteeing tamper-evidence.
2. **Can Solidity read an uploaded PDF directly?**
   No. The NestJS backend computes the SHA-256 hash of the uploaded PDF bytes and compares it against the `bytes32` hash stored in `CertiChainRegistry.sol`.
3. **Why is `UNAVAILABLE` distinct from `INVALID` during verification?**
   If the Ethereum RPC node is unreachable, reporting `INVALID` would falsely accuse a genuine graduate of holding a fake certificate. `UNAVAILABLE` accurately communicates an infrastructure outage.
4. **How is multi-institution data isolation enforced?**
   Every `INSTITUTION_ADMIN` is mapped to one `institutionId` via `institution_admin_mappings`, and backend services verify ownership from the authenticated JWT user—never trusting an `institutionId` sent by the client.
5. **What happens if a certificate is revoked?**
   `revokeCertificate()` updates the status on-chain (`REVOKED`) with a reason and emits `CertificateRevoked`, while preserving the original issuance history.

