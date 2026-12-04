import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  EFFICIENTDET_CONFIG,
  objectDetectorService,
  type ObjectDetectorState,
} from '../services/objectDetectorService';

/**
 * Development-only verification page for loading MediaPipe EfficientDet-Lite0.
 * Does not request camera permissions or open MediaStream.
 */
export const ModelTestPage: React.FC = () => {
  const [state, setState] = useState<ObjectDetectorState>(() =>
    objectDetectorService.getState()
  );

  useEffect(() => {
    document.title = 'Dev Model Test — EfficientDet-Lite0';
    const unsubscribe = objectDetectorService.subscribe(setState);
    objectDetectorService.initialize().catch(() => {
      // Error is reflected directly via subscribed service state
    });
    return () => {
      unsubscribe();
    };
  }, []);

  const handleInitialize = () => {
    objectDetectorService.initialize().catch(() => {
      // Error is reflected via state
    });
  };

  const handleCleanup = () => {
    objectDetectorService.cleanup();
  };

  return (
    <div className="min-h-screen bg-background text-on-background font-body p-6 md:p-10">
      <div className="max-w-3xl mx-auto flex flex-col gap-6">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant pb-4">
          <div>
            <span className="font-mono text-label-sm text-cyan uppercase tracking-wider">
              Development-Only Verification
            </span>
            <h1 className="font-headline text-headline-lg text-on-surface mt-1">
              MediaPipe Model Initialization Test
            </h1>
          </div>
          <Link
            to="/"
            className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm hover:border-cyan"
          >
            Back to Home
          </Link>
        </header>

        <section className="rounded-xl bg-surface-container border border-outline-variant p-6 flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="font-label text-label-sm text-on-surface-variant">Model Name</p>
              <p
                data-testid="model-name"
                className="font-headline text-title-md text-on-surface mt-1"
              >
                {state.modelName}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="font-label text-label-sm text-on-surface-variant">Camera Activation</p>
              <p className="font-mono text-body-md text-on-surface mt-1">
                Disabled (Model Load Only)
              </p>
            </div>

            <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="font-label text-label-sm text-on-surface-variant">Loading Status</p>
              <p
                data-testid="loading-status"
                className="font-mono text-title-md text-cyan mt-1"
              >
                {state.loading ? 'LOADING...' : state.ready ? 'COMPLETED' : state.error ? 'FAILED' : 'IDLE'}
              </p>
            </div>

            <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant">
              <p className="font-label text-label-sm text-on-surface-variant">Model Ready Status</p>
              <p
                data-testid="ready-status"
                className={`font-mono text-title-md mt-1 ${
                  state.ready ? 'text-success' : 'text-warning'
                }`}
              >
                {state.ready
                  ? `READY${state.initDurationMs !== null ? ` (${state.initDurationMs} ms)` : ''}`
                  : 'NOT READY'}
              </p>
            </div>
          </div>

          <div className="p-4 rounded-lg bg-surface border border-outline-variant font-mono text-body-sm text-on-surface-variant space-y-1 break-all">
            <div>
              <strong className="text-on-surface">Model Asset:</strong>{' '}
              {EFFICIENTDET_CONFIG.modelAssetPath}
            </div>
            <div>
              <strong className="text-on-surface">WASM Directory:</strong>{' '}
              {EFFICIENTDET_CONFIG.wasmPath}
            </div>
            <div>
              <strong className="text-on-surface">Options:</strong> runningMode=&quot;
              {EFFICIENTDET_CONFIG.runningMode}&quot;, scoreThreshold=
              {EFFICIENTDET_CONFIG.scoreThreshold}, maxResults=
              {EFFICIENTDET_CONFIG.maxResults}, categoryAllowlist=
              {JSON.stringify(EFFICIENTDET_CONFIG.categoryAllowlist)}
            </div>
          </div>

          {state.error && (
            <div
              role="alert"
              data-testid="init-error"
              className="p-4 rounded-lg bg-error-container border border-error text-on-error-container"
            >
              <p className="font-headline text-title-md">Initialization Error</p>
              <p className="font-mono text-body-sm mt-1 break-words">{state.error}</p>
            </div>
          )}

          {!state.error && (
            <div
              data-testid="init-error"
              className="p-3 rounded-lg bg-surface-container-low border border-outline-variant font-mono text-body-sm text-on-surface-variant"
            >
              Initialization Error: None
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              disabled={state.loading}
              onClick={handleInitialize}
              className="px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md disabled:opacity-50"
            >
              {state.loading ? 'Initializing...' : 'Initialize Model'}
            </button>
            <button
              type="button"
              onClick={handleCleanup}
              className="px-4 py-2 rounded bg-surface-container-high border border-outline-variant text-on-surface font-label text-label-md hover:border-cyan"
            >
              Cleanup / Dispose
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
