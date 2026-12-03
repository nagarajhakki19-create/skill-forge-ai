import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RouteNavigatorModal } from './components/layout/RouteNavigatorModal';
import { MissingScreenPage } from './pages/MissingScreenPage';
import { StitchPageWrapper } from './pages/StitchPageWrapper';
import { MISSING_SCREENS, STITCH_ROUTES } from './routes/routes';

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <Routes>
        {STITCH_ROUTES.map((route) => (
          <Route
            key={route.id}
            path={route.path}
            element={<StitchPageWrapper screenId={route.id} />}
          />
        ))}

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
  );
};

export default App;
