import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RequireAuth } from './components/auth/RequireAuth';
import { RouteNavigatorModal } from './components/layout/RouteNavigatorModal';
import { AdminModerationPage } from './pages/AdminModerationPage';
import { MandatoryAssessmentPage } from './pages/MandatoryAssessmentPage';
import { MissingScreenPage } from './pages/MissingScreenPage';
import { ProtectedDashboardPage } from './pages/ProtectedDashboardPage';
import { SafeConnectMessagingPage } from './pages/SafeConnectMessagingPage';
import { StitchPageWrapper } from './pages/StitchPageWrapper';
import { StudentLoginPage } from './pages/StudentLoginPage';
import { StudentRegistrationPage } from './pages/StudentRegistrationPage';
import { MISSING_SCREENS, STITCH_ROUTES } from './routes/routes';

const PUBLIC_ROUTE_IDS = new Set([
  'skillforge_ai_public_landing_page',
]);

const OVERRIDDEN_ROUTE_IDS = new Set([
  'skillforge_ai_student_registration',
  'skillforge_ai_student_login',
  'skillforge_ai_student_dashboard',
  'skillforge_ai_safeconnect_messaging',
  'skillforge_ai_resource_moderation_2',
  'skillforge_ai_resource_moderation_1',
]);

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        {/* Public Pages (accessible before login) */}
        <Route path="/" element={<StitchPageWrapper screenId="skillforge_ai_public_landing_page" />} />
        <Route path="/about" element={<Navigate to="/#problem" replace />} />
        <Route path="/features" element={<Navigate to="/#features" replace />} />
        <Route path="/how-it-works" element={<Navigate to="/#how-it-works" replace />} />
        <Route path="/register" element={<StudentRegistrationPage />} />
        <Route path="/register/assessment" element={<MandatoryAssessmentPage />} />
        <Route path="/login" element={<StudentLoginPage />} />
        <Route path="/admin/login" element={<StudentLoginPage />} />

        {/* Protected Student & Admin Workflows */}
        <Route
          path="/student/dashboard"
          element={
            <RequireAuth>
              <ProtectedDashboardPage />
            </RequireAuth>
          }
        />
        <Route
          path="/messaging"
          element={
            <RequireAuth>
              <SafeConnectMessagingPage />
            </RequireAuth>
          }
        />
        <Route
          path="/admin/moderation"
          element={
            <RequireAuth requireAdmin>
              <AdminModerationPage />
            </RequireAuth>
          }
        />
        <Route
          path="/safety-scanner/moderation"
          element={
            <RequireAuth requireAdmin>
              <AdminModerationPage />
            </RequireAuth>
          }
        />

        {/* All other Stitch-exported screens (protected behind login) */}
        {STITCH_ROUTES.filter(
          (r) => !OVERRIDDEN_ROUTE_IDS.has(r.id) && !PUBLIC_ROUTE_IDS.has(r.id)
        ).map((route) => {
          const isAdminRoute = route.path.startsWith('/admin');
          return (
            <Route
              key={route.id}
              path={route.path}
              element={
                <RequireAuth requireAdmin={isAdminRoute}>
                  <StitchPageWrapper screenId={route.id} />
                </RequireAuth>
              }
            />
          );
        })}

        {/* Explicitly report screens missing from the Stitch export */}
        {MISSING_SCREENS.filter((m) => m.path !== '/admin/login').map((missing) => (
          <Route key={missing.path} path={missing.path} element={<MissingScreenPage />} />
        ))}

        {/* Convenience redirect if someone visits /index.html */}
        <Route path="/index.html" element={<Navigate to="/" replace />} />

        {/* Fallback 404 */}
        <Route path="*" element={<MissingScreenPage />} />
      </Routes>
      <RouteNavigatorModal />
    </BrowserRouter>
  );
};

export default App;
