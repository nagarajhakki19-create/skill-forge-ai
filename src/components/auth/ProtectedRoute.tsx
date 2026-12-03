import React from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import type { UserRole } from '../../services/api';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { NeuralBackground } from '../ui/NeuralBackground';

interface ProtectedRouteProps {
  allowedRoles?: UserRole[];
  children: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ allowedRoles, children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center">
        <div className="flex items-center gap-3 font-label text-label-lg text-on-surface-variant">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan animate-pulse" />
          Verifying SkillForge AI session...
        </div>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="relative min-h-screen bg-background text-on-background flex items-center justify-center p-6">
        <NeuralBackground />
        <Card variant="elevated" className="relative z-10 max-w-lg w-full space-y-5">
          <div className="flex items-center justify-between gap-3">
            <Badge variant="error" dot>
              403 · Access Restricted
            </Badge>
            <span className="font-mono text-label-sm text-on-surface-variant">{user.role}</span>
          </div>
          <div>
            <h1 className="font-headline text-headline-lg text-on-surface">
              Administrator Access Required
            </h1>
            <p className="font-body text-body-md text-on-surface-variant mt-2">
              Your account ({user.email}) is signed in with the {user.role} role and cannot access{' '}
              <span className="font-mono text-on-surface">{location.pathname}</span>.
            </p>
          </div>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button
              variant="primary"
              icon="dashboard"
              onClick={() => navigate('/student/dashboard')}
            >
              Go to Student Dashboard
            </Button>
            <Button variant="secondary" icon="arrow_back" onClick={() => navigate(-1)}>
              Go Back
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return <>{children}</>;
};
