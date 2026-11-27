// =============================================================================
// CertiChain V2 — Shared TypeScript Types
// Used by both frontend and backend for type consistency.
// =============================================================================

// ── Enums ─────────────────────────────────────────────────────────────────────

export type UserRole = 'SUPER_ADMIN' | 'INSTITUTION_ADMIN' | 'AUTHORIZED_ISSUER' | 'STUDENT' | 'EMPLOYER';

export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';

export type CertificateType = 'DEGREE' | 'DIPLOMA' | 'COURSE_COMPLETION' | 'ACHIEVEMENT';

export type CertificateStatus =
  | 'PENDING'
  | 'ISSUED'
  | 'ACTIVE'
  | 'SUSPENDED'
  | 'REINSTATED'
  | 'REVOKED'
  | 'EXPIRED'
  | 'SUPERSEDED'
  | 'FAILED';

export type TxStatus = 'PENDING' | 'SUBMITTED' | 'CONFIRMED' | 'FAILED';

export type VerificationMethod = 'QR_SCAN' | 'MANUAL_ID' | 'PDF_UPLOAD';

export type VerificationResult =
  | 'VERIFIED'
  | 'INVALID'
  | 'REVOKED'
  | 'SUSPENDED'
  | 'EXPIRED'
  | 'SUPERSEDED'
  | 'UNAVAILABLE';

export type TemplateStatus = 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
export type TemplateLayout = 'LANDSCAPE' | 'PORTRAIT';
export type SchemaFieldType =
  | 'text'
  | 'number'
  | 'date'
  | 'email'
  | 'url'
  | 'boolean'
  | 'select'
  | 'multiselect'
  | 'textarea';

export type StorageProvider = 'LOCAL' | 'S3';

// ── Auth ──────────────────────────────────────────────────────────────────────

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  isActive: boolean;
  institutionId?: string; // For INSTITUTION_ADMIN, AUTHORIZED_ISSUER, STUDENT
  studentId?: string;     // Only for STUDENT
  issuerId?: string;      // Only for AUTHORIZED_ISSUER
  issuerStatus?: string;  // Only for AUTHORIZED_ISSUER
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

// ── V3 Phase 2: Credential Engine Types ───────────────────────────────────────

export interface SchemaFieldDefinition {
  key: string;
  label: string;
  type: SchemaFieldType;
  required: boolean;
  defaultValue?: string | number | boolean | string[];
  options?: string[];
  minLength?: number;
  maxLength?: number;
}

export interface CredentialTypeItem {
  id: string;
  code: string;
  name: string;
  description?: string;
  institutionId?: string | null;
  isSystem: boolean;
  isActive: boolean;
  defaultFields?: SchemaFieldDefinition[];
  createdAt: string;
  updatedAt: string;
}

export interface CredentialSchemaVersionItem {
  id: string;
  schemaId: string;
  version: number;
  fields: SchemaFieldDefinition[];
  isPublished: boolean;
  createdAt: string;
}

export interface CredentialSchemaItem {
  id: string;
  name: string;
  description?: string;
  credentialTypeId: string;
  institutionId?: string | null;
  currentVersion: number;
  isActive: boolean;
  credentialType?: Pick<CredentialTypeItem, 'id' | 'code' | 'name'>;
  versions?: CredentialSchemaVersionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CredentialTemplateVersionItem {
  id: string;
  templateId: string;
  version: number;
  layout: TemplateLayout;
  primaryColor: string;
  accentColor: string;
  logoKey?: string | null;
  signatureKey?: string | null;
  footerText?: string | null;
  dynamicFields: SchemaFieldDefinition[];
  isPublished: boolean;
  createdAt: string;
}

export interface CredentialTemplateItem {
  id: string;
  name: string;
  description?: string;
  credentialTypeId: string;
  schemaId?: string | null;
  institutionId?: string | null;
  status: TemplateStatus;
  currentVersion: number;
  publishedVersion?: number | null;
  credentialType?: Pick<CredentialTypeItem, 'id' | 'code' | 'name'>;
  versions?: CredentialTemplateVersionItem[];
  createdAt: string;
  updatedAt: string;
}

export interface CredentialStatusHistoryItem {
  id: string;
  certificateId: string;
  institutionId: string;
  previousStatus: CertificateStatus;
  newStatus: CertificateStatus;
  reason: string;
  actorUserId?: string | null;
  txHash?: string | null;
  createdAt: string;
}

export interface CredentialRelationshipItem {
  id: string;
  sourceCertificateId: string;
  targetCertificateId: string;
  relationshipType: 'SUPERSEDES';
  reason?: string | null;
  createdAt: string;
  sourceCertificate?: { certificateId: string; courseName: string; status: CertificateStatus };
  targetCertificate?: { certificateId: string; courseName: string; status: CertificateStatus };
}


// ── V3 Phase 3 Types (Issuers & Bulk Issuance) ────────────────────────────────

export type IssuerStatus = 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REVOKED';
export type InvitationStatus = 'PENDING' | 'ACCEPTED' | 'REVOKED' | 'EXPIRED';
export type WalletAuthStatus = 'UNLINKED' | 'PENDING_VERIFICATION' | 'VERIFIED' | 'REVOKED';

export type BatchStatus =
  | 'UPLOADED'
  | 'VALIDATING'
  | 'VALIDATED'
  | 'PROCESSING'
  | 'PDF_GENERATING'
  | 'HASHING'
  | 'STORAGE_PENDING'
  | 'BLOCKCHAIN_PENDING'
  | 'CONFIRMING'
  | 'COMPLETED'
  | 'PARTIALLY_COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export type BatchItemStatus =
  | 'PENDING'
  | 'VALIDATED'
  | 'INVALID'
  | 'PDF_GENERATING'
  | 'HASHING'
  | 'STORAGE_PENDING'
  | 'BLOCKCHAIN_PENDING'
  | 'CONFIRMING'
  | 'COMPLETED'
  | 'FAILED'
  | 'CANCELLED';

export interface IssuerCredentialPermissionItem {
  id: string;
  issuerId: string;
  credentialTypeId: string;
  canIssue: boolean;
  canRevoke: boolean;
  credentialType?: Pick<CredentialTypeItem, 'id' | 'code' | 'name'>;
}

export interface IssuerItem {
  id: string;
  userId: string;
  institutionId: string;
  officialName: string;
  officialEmail: string;
  designation?: string | null;
  department?: string | null;
  status: IssuerStatus;
  walletAddress?: string | null;
  walletStatus: WalletAuthStatus;
  walletVerifiedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  institution?: { id: string; name: string };
  permissions?: IssuerCredentialPermissionItem[];
  _count?: { issuedCredentials: number; batches: number };
}

export interface IssuerInvitationItem {
  id: string;
  institutionId: string;
  email: string;
  name: string;
  designation?: string | null;
  department?: string | null;
  status: InvitationStatus;
  credentialTypeIds: string[];
  expiresAt: string;
  acceptedAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export interface IssuerWalletHistoryItem {
  id: string;
  issuerId: string;
  walletAddress: string;
  action: string;
  status: WalletAuthStatus;
  actorUserId?: string | null;
  reason?: string | null;
  createdAt: string;
}

export interface CredentialBatchItemRecord {
  id: string;
  batchId: string;
  rowNumber: number;
  idempotencyKey: string;
  studentNumber: string;
  studentName: string;
  studentEmail: string;
  courseName: string;
  grade?: string | null;
  issueDate?: string | null;
  expiresAt?: string | null;
  customFields?: Record<string, unknown> | null;
  validationErrors?: string[] | null;
  status: BatchItemStatus;
  certificateDbId?: string | null;
  certificateId?: string | null;
  txHash?: string | null;
  errorMessage?: string | null;
  retryCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface CredentialBatchSummary {
  id: string;
  batchCode: string;
  institutionId: string;
  createdByUserId: string;
  issuerId?: string | null;
  name: string;
  credentialTypeId: string;
  templateVersionId: string;
  schemaVersionId?: string | null;
  originalFileName?: string | null;
  fileFormat?: string | null;
  columnMapping?: Record<string, string> | null;
  status: BatchStatus;
  totalRecords: number;
  validRecords: number;
  invalidRecords: number;
  processedRecords: number;
  successCount: number;
  failedCount: number;
  startedAt?: string | null;
  completedAt?: string | null;
  cancelledAt?: string | null;
  errorSummary?: string | null;
  createdAt: string;
  updatedAt: string;
  institution?: { id: string; name: string };
  issuer?: { id: string; officialName: string; officialEmail: string } | null;
  credentialType?: { id: string; code: string; name: string };
  templateVersion?: { id: string; version: number; layout: TemplateLayout; template?: { name: string } };
}
