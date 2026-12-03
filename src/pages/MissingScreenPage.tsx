import React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MISSING_SCREENS } from '../routes/routes';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { NeuralBackground } from '../components/ui/NeuralBackground';

export const MissingScreenPage: React.FC = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const knownMissing = MISSING_SCREENS.find((m) => m.path === location.pathname);

  return (
    <div className="relative min-h-screen bg-background text-on-background flex items-center justify-center p-6">
      <NeuralBackground />
      <Card variant="elevated" className="relative z-10 max-w-xl w-full space-y-5">
        <div className="flex items-center justify-between gap-3">
          <Badge variant="warning" dot>
            Screen Not Exported in Stitch
          </Badge>
          <span className="font-mono text-mono-md text-on-surface-variant">{location.pathname}</span>
        </div>

        <div>
          <h1 className="font-headline text-headline-lg text-on-surface">
            {knownMissing ? knownMissing.title : 'Page Not Found in Stitch Export'}
          </h1>
          <p className="font-body text-body-md text-on-surface-variant mt-2">
            {knownMissing
              ? `${knownMissing.reason}. Per integration guidelines, this screen is reported rather than inventing a new unapproved design.`
              : 'No exported Stitch screen or route matches this URL.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 pt-2">
          <Button variant="primary" icon="home" onClick={() => navigate('/')}>
            Public Landing Page
          </Button>
          <Button variant="secondary" icon="dashboard" onClick={() => navigate('/student/dashboard')}>
            Student Dashboard
          </Button>
          <Button variant="tertiary" icon="arrow_back" onClick={() => navigate(-1)}>
            Go Back
          </Button>
        </div>
      </Card>
    </div>
  );
};
