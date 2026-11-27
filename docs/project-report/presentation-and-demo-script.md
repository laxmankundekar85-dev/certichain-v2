# CertiChain V2 — Live Demonstration Script & Presentation Outline

## 1. College Presentation Slide Outline
1. Title & Team Members
2. Problem Statement: Fake & Tampered Academic Certificates
3. Limitations of Centralized Verification Systems
4. Proposed Solution: CertiChain V2 Hybrid Architecture
5. Tech Stack (React, NestJS, PostgreSQL + Prisma, Solidity + Hardhat + Ethers.js)
6. Smart Contract Design (`CertiChainRegistry.sol` + OpenZeppelin `AccessControl`)
7. Database ER Diagram & Institution Isolation
8. End-to-End Issuance, Verification & Revocation Workflows
9. Live Demonstration
10. Future Enhancements & Conclusion

## 2. Live Demonstration Script (5–7 Minutes)
1. **Landing & Verification Page (`/`, `/verify`):** Show public entry point and explain zero-login verification.
2. **Super Admin (`/login` → `superadmin@certichain.dev`):** Show platform analytics, institution approval/suspension controls, and audit logs.
3. **Institution Admin (`admin@demo-college.edu`):**
   - Register a new student in **Students**.
   - Go to **Issue Certificate**, fill in degree details, and submit.
   - Show status transition from `PENDING` → `ACTIVE` with the Ethereum transaction hash.
4. **Student Wallet (`student@demo-college.edu`):**
   - Open **Certificate Wallet**, display the QR code, copy the verification link, and download the PDF.
5. **Tamper Detection (`/verify`):**
   - Verify by Certificate ID → **`VERIFIED`**.
   - Upload the downloaded PDF → **`VERIFIED`**.
   - Modify 1 byte of the PDF (or upload a different PDF) → **`INVALID`**.
6. **Revocation:**
   - As Institution Admin, revoke the certificate with a reason.
   - Re-verify on `/verify` → **`REVOKED`** with revocation reason displayed.

