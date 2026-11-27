// =============================================================================
// CertiChain V2 — Shared TypeScript Types
// Used by both frontend and backend for type consistency.
// =============================================================================

// ── Enums ─────────────────────────────────────────────────────────────────────

export type UserRole = 'SUPER_ADMIN' | 'INSTITUTION_ADMIN' | 'STUDENT';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type CertificateType = 'DEGREE' | 'DIPLOMA' | 'COURSE_COMPLETION' | 'ACHIEVEMENT';

export type CertificateStatus = 'PENDING' | 'ACTIVE' | 'REVOKED' | 'FAILED';

export type TxStatus = 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED';

export type VerificationMethod = 'QR_SCAN' | 'MANUAL_ID' | 'PDF_UPLOAD';

export type VerificationResult = 'VERIFIED' | 'INVALID' | 'REVOKED' | 'UNAVAILABLE';

export type StorageProvider = 'LOCAL' | 'S3';

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  institutionId?: string; // Only for INSTITUTION_ADMIN
  studentId?: string;     // Only for STUDENT
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginResponse {
  accessToken: string;
  user: AuthUser;
}

export interface RegisterRequest {
  name: string;
  email: string;
  password: string;
  role: Exclude<UserRole, 'SUPER_ADMIN'>; // Cannot self-register as SUPER_ADMIN
}

// ── Institutions ──────────────────────────────────────────────────────────────

export interface Institution {
  id: string;
  name: string;
  registrationNo: string;
  officialEmail: string;
  address?: string;
  phone?: string;
  website?: string;
  logoUrl?: string;
  walletAddress?: string;
  approvalStatus: ApprovalStatus;
  rejectionReason?: string;
  approvedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionRegistrationRequest {
  name: string;
  registrationNo: string;
  officialEmail: string;
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  address?: string;
  phone?: string;
  website?: string;
  walletAddress?: string;
}

// ── Students ──────────────────────────────────────────────────────────────────

export interface Student {
  id: string;
  userId: string;
  institutionId: string;
  studentNumber: string;
  department?: string;
  course?: string;
  yearOfPassing?: number;
  user: {
    name: string;
    email: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface CreateStudentRequest {
  name: string;
  email: string;
  password: string;
  studentNumber: string;
  department?: string;
  course?: string;
  yearOfPassing?: number;
}

// ── Certificates ──────────────────────────────────────────────────────────────

export interface Certificate {
  id: string;
  certificateId: string;
  studentId: string;
  institutionId: string;
  certificateType: CertificateType;
  courseName: string;
  grade?: string;
  issueDate: string;
  certificateHash: string;
  storageKey: string;
  storageProvider: StorageProvider;
  qrCodeUrl?: string;
  status: CertificateStatus;
  blockchainTransaction?: CertificateTransaction;
  institution?: Pick<Institution, 'id' | 'name' | 'officialEmail'>;
  student?: Pick<Student, 'id' | 'studentNumber'> & { user: { name: string; email: string } };
  createdAt: string;
  updatedAt: string;
}

export interface CertificateTransaction {
  id: string;
  txHash?: string;
  txStatus: TxStatus;
  blockNumber?: number;
  network: string;
  contractAddress?: string;
  submittedAt?: string;
  confirmedAt?: string;
}

export interface IssueCertificateRequest {
  studentId: string;
  certificateType: CertificateType;
  courseName: string;
  grade?: string;
  issueDate: string;
}

export interface RevokeCertificateRequest {
  reason: string;
}

// ── Verification ──────────────────────────────────────────────────────────────

export interface VerificationResponse {
  result: VerificationResult;
  certificateId?: string;
  institutionName?: string;
  studentName?: string;
  courseName?: string;
  certificateType?: CertificateType;
  issueDate?: string;
  status?: CertificateStatus;
  blockchainTxHash?: string;
  blockchainNetwork?: string;
  explorerUrl?: string;
  revokedAt?: string;
  revocationReason?: string;
  verifiedAt: string;
}

export interface VerificationLog {
  id: string;
  certificateId: string;
  verificationMethod: VerificationMethod;
  verificationResult: VerificationResult;
  verifiedAt: string;
}

// ── Analytics ─────────────────────────────────────────────────────────────────

export interface SuperAdminAnalytics {
  totalInstitutions: number;
  approvedInstitutions: number;
  pendingInstitutions: number;
  suspendedInstitutions: number;
  totalStudents: number;
  totalCertificates: number;
  activeCertificates: number;
  revokedCertificates: number;
  totalVerifications: number;
  recentActivity: AuditLogEntry[];
  issuanceTrend: TrendPoint[];
}

export interface InstitutionAnalytics {
  totalStudents: number;
  totalCertificates: number;
  activeCertificates: number;
  revokedCertificates: number;
  pendingCertificates: number;
  totalVerifications: number;
  recentCertificates: Certificate[];
  issuanceTrend: TrendPoint[];
}

export interface TrendPoint {
  date: string;
  count: number;
}

// ── Audit ─────────────────────────────────────────────────────────────────────

export interface AuditLogEntry {
  id: string;
  actorUserId?: string;
  action: string;
  entityType: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
  createdAt: string;
}

// ── API Response Wrappers ─────────────────────────────────────────────────────

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}

export interface PaginatedResponse<T> {
  success: boolean;
  data: T[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
}

export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
    statusCode: number;
  };
}

