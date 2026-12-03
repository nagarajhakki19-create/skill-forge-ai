import React, { useEffect, useState } from 'react';
import { StitchScreenData, StitchScreenRenderer } from '../components/layout/StitchScreenRenderer';
import { STITCH_SCREEN_LOADERS } from '../stitch-screens';
import { MissingScreenPage } from './MissingScreenPage';

interface StitchPageWrapperProps {
  screenId: string;
}

export const StitchPageWrapper: React.FC<StitchPageWrapperProps> = ({ screenId }) => {
  const [screen, setScreen] = useState<StitchScreenData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    const loader = STITCH_SCREEN_LOADERS[screenId];
    if (!loader) {
      setError(true);
      return;
    }
    loader()
      .then((mod) => {
        if (active) setScreen(mod.screen);
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [screenId]);

  if (error) {
    return <MissingScreenPage />;
  }

  if (!screen) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center">
        <div className="flex items-center gap-3 font-label text-label-lg text-on-surface-variant">
          <span className="w-2.5 h-2.5 rounded-full bg-cyan animate-pulse" />
          Loading SkillForge AI screen...
        </div>
      </div>
    );
  }

  return <StitchScreenRenderer screen={screen} />;
};
