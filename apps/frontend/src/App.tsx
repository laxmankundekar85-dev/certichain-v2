import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';

// Layouts & Route Guard (kept eager for instant shell render)
import PublicLayout from '@/layouts/PublicLayout';
import DashboardLayout from '@/layouts/DashboardLayout';
import ProtectedRoute from '@/components/common/ProtectedRoute';
import { LoadingSkeleton } from '@/components/common/LoadingSkeleton';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';

// Public pages
const LandingPage = lazy(() => import('@/pages/public/LandingPage'));
const AboutPage = lazy(() => import('@/pages/public/AboutPage'));
const HowItWorksPage = lazy(() => import('@/pages/public/HowItWorksPage'));
const RegisterInstitutionPage = lazy(() => import('@/pages/public/RegisterInstitutionPage'));
const LoginPage = lazy(() => import('@/pages/auth/LoginPage'));
const VerifyPage = lazy(() => import('@/pages/verify/VerifyPage'));
const PublicPortfolioPage = lazy(() => import('@/pages/student/PublicPortfolioPage'));

// Super Admin pages
const SuperAdminDashboard = lazy(() => import('@/pages/super-admin/Dashboard'));
const InstitutionsPage = lazy(() => import('@/pages/super-admin/InstitutionsPage'));
const AuditLogsPage = lazy(() => import('@/pages/super-admin/AuditLogsPage'));
const SuperAdminSettingsPage = lazy(() => import('@/pages/super-admin/SettingsPage'));
const FraudAlertsPage = lazy(() => import('@/pages/super-admin/FraudAlertsPage'));
const ReconciliationPage = lazy(() => import('@/pages/super-admin/ReconciliationPage'));

// Institution Admin pages
const InstitutionDashboard = lazy(() => import('@/pages/institution-admin/Dashboard'));
const StudentsPage = lazy(() => import('@/pages/institution-admin/StudentsPage'));
const IssueCertificatePage = lazy(() => import('@/pages/institution-admin/IssueCertificatePage'));
const CertificatesPage = lazy(() => import('@/pages/institution-admin/CertificatesPage'));
const InstitutionSettingsPage = lazy(() => import('@/pages/institution-admin/SettingsPage'));
const ApprovalsPage = lazy(() => import('@/pages/institution-admin/ApprovalsPage'));
const DepartmentsPage = lazy(() => import('@/pages/institution-admin/DepartmentsPage'));
const IntegrationsPage = lazy(() => import('@/pages/institution-admin/IntegrationsPage'));

// Student pages
const StudentDashboard = lazy(() => import('@/pages/student/Dashboard'));
const StudentWalletPage = lazy(() => import('@/pages/student/WalletPage'));
const StudentProfilePage = lazy(() => import('@/pages/student/ProfilePage'));
const PortfolioPage = lazy(() => import('@/pages/student/PortfolioPage'));
const CorrectionRequestsPage = lazy(() => import('@/pages/student/CorrectionRequestsPage'));
const ActivityHistoryPage = lazy(() => import('@/pages/student/ActivityHistoryPage'));

// V3 Credential Engine pages
const CredentialTypesPage = lazy(() => import('@/pages/v3/CredentialTypesPage'));
const SchemasPage = lazy(() => import('@/pages/v3/SchemasPage'));
const TemplatesPage = lazy(() => import('@/pages/v3/TemplatesPage'));
const IssuersPage = lazy(() => import('@/pages/v3/IssuersPage'));
const AcceptInvitationPage = lazy(() => import('@/pages/v3/AcceptInvitationPage'));
const IssuerWalletPage = lazy(() => import('@/pages/v3/IssuerWalletPage'));
const BulkIssuancePage = lazy(() => import('@/pages/v3/BulkIssuancePage'));
const BatchesDashboardPage = lazy(() => import('@/pages/v3/BatchesDashboardPage'));
const BatchDetailPage = lazy(() => import('@/pages/v3/BatchDetailPage'));
const BlockchainOverviewPage = lazy(() => import('@/pages/v3/BlockchainOverviewPage'));
const BatchProofVerifyPage = lazy(() => import('@/pages/v3/BatchProofVerifyPage'));
const EmployerPortalPage = lazy(() => import('@/pages/v3/EmployerPortalPage'));
const ShareVerifyPage = lazy(() => import('@/pages/v3/ShareVerifyPage'));
const MonitoringPage = lazy(() => import('@/pages/v3/MonitoringPage'));
const StudentConsentAndVcPage = lazy(() => import('@/pages/v3/StudentConsentAndVcPage'));

function PageFallback() {
  return (
    <div className="p-2">
      <LoadingSkeleton rows={5} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <Suspense fallback={<PageFallback />}>
      <Routes>
        {/* ── Public Routes ─────────────────────────────── */}
        <Route element={<PublicLayout />}>
          <Route path="/" element={<LandingPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/how-it-works" element={<HowItWorksPage />} />
          <Route path="/register-institution" element={<RegisterInstitutionPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/login/student" element={<LoginPage defaultRole="STUDENT" />} />
          <Route path="/login/institution" element={<LoginPage defaultRole="INSTITUTION_ADMIN" />} />
          <Route path="/login/issuer" element={<LoginPage defaultRole="AUTHORIZED_ISSUER" />} />
          <Route path="/login/super-admin" element={<LoginPage defaultRole="SUPER_ADMIN" />} />
          <Route path="/login/employer" element={<LoginPage defaultRole="EMPLOYER" />} />
          <Route path="/invitations/accept" element={<AcceptInvitationPage />} />
          <Route path="/verify/:certificateId" element={<VerifyPage />} />
          <Route path="/verify/batch" element={<BatchProofVerifyPage />} />
          <Route path="/share/:token" element={<ShareVerifyPage />} />
          <Route path="/portfolio/:token" element={<PublicPortfolioPage />} />
          <Route path="/verify" element={<VerifyPage />} />
        </Route>

        {/* ── Super Admin Routes ────────────────────────── */}
        <Route
          path="/super-admin/*"
          element={
            <ProtectedRoute allowedRoles={['SUPER_ADMIN']}>
              <DashboardLayout role="SUPER_ADMIN" />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<SuperAdminDashboard />} />
          <Route path="institutions" element={<InstitutionsPage />} />
          <Route path="institutions/pending" element={<InstitutionsPage defaultStatus="PENDING" />} />
          <Route path="issuers" element={<IssuersPage />} />
          <Route path="batches" element={<BatchesDashboardPage />} />
          <Route path="batches/:id" element={<BatchDetailPage />} />
          <Route path="blockchain" element={<BlockchainOverviewPage />} />
          <Route path="reconciliation" element={<ReconciliationPage />} />
          <Route path="fraud-alerts" element={<FraudAlertsPage />} />
          <Route path="monitoring" element={<MonitoringPage />} />
          <Route path="credential-types" element={<CredentialTypesPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="audit-logs" element={<AuditLogsPage scope="super-admin" />} />
          <Route path="settings" element={<SuperAdminSettingsPage />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* ── Institution Admin Routes ──────────────────── */}
        <Route
          path="/institution/*"
          element={
            <ProtectedRoute allowedRoles={['INSTITUTION_ADMIN']}>
              <DashboardLayout role="INSTITUTION_ADMIN" />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<InstitutionDashboard />} />
          <Route path="students" element={<StudentsPage />} />
          <Route path="issuers" element={<IssuersPage />} />
          <Route path="bulk-issuance" element={<BulkIssuancePage />} />
          <Route path="batches" element={<BatchesDashboardPage />} />
          <Route path="batches/:id" element={<BatchDetailPage />} />
          <Route path="approvals" element={<ApprovalsPage />} />
          <Route path="departments" element={<DepartmentsPage />} />
          <Route path="integrations" element={<IntegrationsPage />} />
          <Route path="blockchain" element={<BlockchainOverviewPage />} />
          <Route path="monitoring" element={<MonitoringPage />} />
          <Route path="credential-types" element={<CredentialTypesPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="schemas" element={<SchemasPage />} />
          <Route path="certificates/issue" element={<IssueCertificatePage />} />
          <Route path="certificates/revoked" element={<CertificatesPage defaultStatus="REVOKED" />} />
          <Route path="certificates" element={<CertificatesPage />} />
          <Route path="audit-logs" element={<AuditLogsPage scope="institution" />} />
          <Route path="settings" element={<InstitutionSettingsPage />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* ── Authorized Issuer Routes ──────────────────── */}
        <Route
          path="/issuer/*"
          element={
            <ProtectedRoute allowedRoles={['AUTHORIZED_ISSUER']}>
              <DashboardLayout role="AUTHORIZED_ISSUER" />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<IssuerWalletPage />} />
          <Route path="issue" element={<IssueCertificatePage />} />
          <Route path="bulk-issuance" element={<BulkIssuancePage />} />
          <Route path="batches" element={<BatchesDashboardPage />} />
          <Route path="batches/:id" element={<BatchDetailPage />} />
          <Route path="certificates" element={<CertificatesPage />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* ── Student Routes ────────────────────────────── */}
        <Route
          path="/student/*"
          element={
            <ProtectedRoute allowedRoles={['STUDENT']}>
              <DashboardLayout role="STUDENT" />
            </ProtectedRoute>
          }
        >
          <Route path="dashboard" element={<StudentDashboard />} />
          <Route path="certificates" element={<StudentWalletPage />} />
          <Route path="portfolio" element={<PortfolioPage />} />
          <Route path="consent-vc" element={<StudentConsentAndVcPage />} />
          <Route path="corrections" element={<CorrectionRequestsPage />} />
          <Route path="activity" element={<ActivityHistoryPage />} />
          <Route path="profile" element={<StudentProfilePage />} />
          <Route index element={<Navigate to="dashboard" replace />} />
        </Route>

        {/* ── Employer Routes ───────────────────────────── */}
        <Route
          path="/employer/*"
          element={
            <ProtectedRoute allowedRoles={['EMPLOYER', 'SUPER_ADMIN']}>
              <DashboardLayout role="EMPLOYER" />
            </ProtectedRoute>
          }
        >
          <Route path="portal" element={<EmployerPortalPage />} />
          <Route index element={<Navigate to="portal" replace />} />
        </Route>

        {/* ── Catch-all ─────────────────────────────────── */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}
