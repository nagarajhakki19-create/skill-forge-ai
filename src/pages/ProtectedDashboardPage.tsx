import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { registrationApi } from '../services/registrationApi';
import { StitchPageWrapper } from './StitchPageWrapper';

export const ProtectedDashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [checking, setChecking] = useState(true);
  const [allowed, setAllowed] = useState(false);
  const [blockReason, setBlockReason] = useState<string | null>(null);
  const [redirectTo, setRedirectTo] = useState<string>('/login');

  useEffect(() => {
    let active = true;
    registrationApi
      .checkDashboardAccess()
      .then((res) => {
        if (!active) return;
        if (res.allowed) {
          setAllowed(true);
        } else {
          setAllowed(false);
          setBlockReason(res.error || 'Complete mandatory skill assessments before accessing the Student Dashboard.');
          setRedirectTo(res.redirectTo || '/login');
          if (res.redirectTo === '/register/assessment') {
            navigate('/register/assessment', { replace: true });
          }
        }
      })
      .catch(() => {
        if (!active) return;
        setAllowed(false);
        setBlockReason('Unable to verify student session with backend server.');
        setRedirectTo('/login');
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  if (checking) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center">
        <div className="font-label text-label-lg text-on-surface-variant">
          Verifying registration & assessment completion...
        </div>
      </div>
    );
  }

  if (!allowed) {
    return (
      <div className="relative min-h-screen bg-background text-on-background flex items-center justify-center p-6">
        <NeuralBackground />
        <Card variant="elevated" className="relative z-10 max-w-lg w-full space-y-5">
          <Badge variant="error" dot>
            Dashboard Access Restricted
          </Badge>
          <h1 className="font-headline text-headline-lg text-on-surface">
            Assessment & Account Activation Required
          </h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {blockReason}
          </p>
          <div className="flex flex-wrap gap-3">
            {redirectTo === '/register/assessment' ? (
              <Button variant="primary" icon="quiz" onClick={() => navigate('/register/assessment')}>
                Complete Mandatory Assessment
              </Button>
            ) : (
              <>
                <Button variant="primary" icon="login" onClick={() => navigate('/login')}>
                  Sign In
                </Button>
                <Button variant="secondary" icon="person_add" onClick={() => navigate('/register')}>
                  Register & Take Assessment
                </Button>
              </>
            )}
          </div>
        </Card>
      </div>
    );
  }

  return <StitchPageWrapper screenId="skillforge_ai_student_dashboard" />;
};
