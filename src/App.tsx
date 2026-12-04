import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { RequireAuth } from './components/auth/RequireAuth';
import { RouteNavigatorModal } from './components/layout/RouteNavigatorModal';
import { AuthProvider } from './context/AuthContext';
import { AdminModerationPage } from './pages/AdminModerationPage';
import { AiMatchingPage } from './pages/AiMatchingPage';
import { ConnectionsPage } from './pages/ConnectionsPage';
import { ExploreStudentsPage } from './pages/ExploreStudentsPage';
import { MandatoryAssessmentPage } from './pages/MandatoryAssessmentPage';
import { MentorshipPage } from './pages/MentorshipPage';
import { MissingScreenPage } from './pages/MissingScreenPage';
import { ModelTestPage } from './pages/ModelTestPage';
import { PortfolioPrivacyPage } from './pages/PortfolioPrivacyPage';
import { ProtectedDashboardPage } from './pages/ProtectedDashboardPage';
import { SafeConnectMessagingPage } from './pages/SafeConnectMessagingPage';
import { ShareablePortfolioPage } from './pages/ShareablePortfolioPage';
import { SkillExchangePage } from './pages/SkillExchangePage';
import { StitchPageWrapper } from './pages/StitchPageWrapper';
import { StudentLoginPage } from './pages/StudentLoginPage';
import { StudentProfilePage } from './pages/StudentProfilePage';
import { StudentRegistrationPage } from './pages/StudentRegistrationPage';
import { MISSING_SCREENS, STITCH_ROUTES } from './routes/routes';

const PUBLIC_PATHS = new Set<string>([
  '/',
  '/login',
  '/register',
  '/projects',
  '/projects/search',
  '/projects/details',
  '/projects/contributors',
  '/projects/preview',
  '/portfolio',
  '/resources',
  '/resources/search',
  '/resources/details',
  '/events',
  '/events/search',
  '/events/details',
  '/broadcasts',
  '/broadcasts/details',
]);

const CUSTOM_PAGE_PATHS = new Set<string>([
  '/login',
  '/admin/login',
  '/register',
  '/register/assessment',
  '/student/dashboard',
  '/student/profile',
  '/proof-of-work/privacy',
  '/portfolio',
  '/explore-students',
  '/ai-matching',
  '/skill-exchange',
  '/connections',
  '/mentorship',
  '/messaging',
  '/admin/moderation',
  '/safety-scanner/moderation',
]);

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<StudentLoginPage />} />
          <Route path="/admin/login" element={<StudentLoginPage />} />
          <Route path="/register" element={<StudentRegistrationPage />} />
          <Route path="/register/assessment" element={<MandatoryAssessmentPage />} />
          {import.meta.env.DEV && <Route path="/dev/model-test" element={<ModelTestPage />} />}

          <Route
            path="/student/dashboard"
            element={
              <RequireAuth>
                <ProtectedDashboardPage />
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
          <Route
            path="/admin/assessment-integrity"
            element={
              <RequireAuth requireAdmin>
                <AdminModerationPage />
              </RequireAuth>
            }
          />

          <Route
            path="/student/profile"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <StudentProfilePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/proof-of-work/privacy"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <PortfolioPrivacyPage />
              </ProtectedRoute>
            }
          />
          <Route path="/portfolio" element={<ShareablePortfolioPage />} />
          <Route path="/users/:id/profile" element={<ShareablePortfolioPage />} />
          <Route
            path="/explore-students"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <ExploreStudentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/ai-matching"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <AiMatchingPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/skill-exchange"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <SkillExchangePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/connections"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <ConnectionsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/mentorship"
            element={
              <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                <MentorshipPage />
              </ProtectedRoute>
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

          {STITCH_ROUTES.filter((r) => !CUSTOM_PAGE_PATHS.has(r.path)).map((route) => {
            const screenElement = <StitchPageWrapper screenId={route.id} />;

            if (route.path.startsWith('/admin')) {
              return (
                <Route
                  key={route.id}
                  path={route.path}
                  element={
                    <ProtectedRoute allowedRoles={['ADMIN']}>
                      {screenElement}
                    </ProtectedRoute>
                  }
                />
              );
            }

            if (!PUBLIC_PATHS.has(route.path)) {
              return (
                <Route
                  key={route.id}
                  path={route.path}
                  element={
                    <ProtectedRoute allowedRoles={['STUDENT', 'ADMIN']}>
                      {screenElement}
                    </ProtectedRoute>
                  }
                />
              );
            }

            return <Route key={route.id} path={route.path} element={screenElement} />;
          })}

          {/* Explicitly report screens missing from the Stitch export */}
          {MISSING_SCREENS.map((missing) => (
            <Route key={missing.path} path={missing.path} element={<MissingScreenPage />} />
          ))}

          {/* Convenience redirect if someone visits /index.html */}
          <Route path="/index.html" element={<Navigate to="/" replace />} />

          {/* Fallback 404 */}
          <Route path="*" element={<MissingScreenPage />} />
        </Routes>
        <RouteNavigatorModal />
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
