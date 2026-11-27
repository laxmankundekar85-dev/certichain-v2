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
        <Route path="/verify/:certificateId" element={<VerifyPage />} />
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
        <Route path="certificates/issue" element={<IssueCertificatePage />} />
        <Route path="certificates/revoked" element={<CertificatesPage defaultStatus="REVOKED" />} />
        <Route path="certificates" element={<CertificatesPage />} />
        <Route path="audit-logs" element={<AuditLogsPage scope="institution" />} />
        <Route path="settings" element={<InstitutionSettingsPage />} />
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
        <Route path="profile" element={<StudentProfilePage />} />
        <Route index element={<Navigate to="dashboard" replace />} />
      </Route>

      {/* ── Catch-all ─────────────────────────────────── */}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
