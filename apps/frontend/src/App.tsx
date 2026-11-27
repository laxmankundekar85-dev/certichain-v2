import { Routes, Route, Navigate } from 'react-router-dom';

// Layouts
import PublicLayout from '@/layouts/PublicLayout';
import DashboardLayout from '@/layouts/DashboardLayout';

// Public pages
import LandingPage from '@/pages/public/LandingPage';
import AboutPage from '@/pages/public/AboutPage';
import HowItWorksPage from '@/pages/public/HowItWorksPage';
import RegisterInstitutionPage from '@/pages/public/RegisterInstitutionPage';
import LoginPage from '@/pages/auth/LoginPage';
import VerifyPage from '@/pages/verify/VerifyPage';

// Super Admin pages
import SuperAdminDashboard from '@/pages/super-admin/Dashboard';
import InstitutionsPage from '@/pages/super-admin/InstitutionsPage';
import AuditLogsPage from '@/pages/super-admin/AuditLogsPage';
import SuperAdminSettingsPage from '@/pages/super-admin/SettingsPage';

// Institution Admin pages
import InstitutionDashboard from '@/pages/institution-admin/Dashboard';
import StudentsPage from '@/pages/institution-admin/StudentsPage';
import IssueCertificatePage from '@/pages/institution-admin/IssueCertificatePage';
import CertificatesPage from '@/pages/institution-admin/CertificatesPage';
import InstitutionSettingsPage from '@/pages/institution-admin/SettingsPage';

// Student pages
import StudentDashboard from '@/pages/student/Dashboard';
import StudentWalletPage from '@/pages/student/WalletPage';
import StudentProfilePage from '@/pages/student/ProfilePage';

// V3 Credential Engine pages
import CredentialTypesPage from '@/pages/v3/CredentialTypesPage';
import SchemasPage from '@/pages/v3/SchemasPage';
import TemplatesPage from '@/pages/v3/TemplatesPage';
import IssuersPage from '@/pages/v3/IssuersPage';
import AcceptInvitationPage from '@/pages/v3/AcceptInvitationPage';
import IssuerWalletPage from '@/pages/v3/IssuerWalletPage';
import BulkIssuancePage from '@/pages/v3/BulkIssuancePage';
import BatchesDashboardPage from '@/pages/v3/BatchesDashboardPage';
import BatchDetailPage from '@/pages/v3/BatchDetailPage';
import BlockchainOverviewPage from '@/pages/v3/BlockchainOverviewPage';
import BatchProofVerifyPage from '@/pages/v3/BatchProofVerifyPage';
import EmployerPortalPage from '@/pages/v3/EmployerPortalPage';
import ShareVerifyPage from '@/pages/v3/ShareVerifyPage';
import MonitoringPage from '@/pages/v3/MonitoringPage';
import StudentConsentAndVcPage from '@/pages/v3/StudentConsentAndVcPage';

// Route guard
import ProtectedRoute from '@/components/common/ProtectedRoute';

export default function App() {
  return (
    <Routes>
      {/* ── Public Routes ─────────────────────────────── */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<LandingPage />} />
        <Route path="/about" element={<AboutPage />} />
        <Route path="/how-it-works" element={<HowItWorksPage />} />
        <Route path="/register-institution" element={<RegisterInstitutionPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/invitations/accept" element={<AcceptInvitationPage />} />
        <Route path="/verify/:certificateId" element={<VerifyPage />} />
        <Route path="/verify/batch" element={<BatchProofVerifyPage />} />
        <Route path="/share/:token" element={<ShareVerifyPage />} />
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
        <Route path="consent-vc" element={<StudentConsentAndVcPage />} />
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
  );
}
