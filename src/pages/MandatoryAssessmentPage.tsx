import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card } from '../components/ui/Card';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { useAuth } from '../context/AuthContext';
import {
  AssessmentItem,
  RegistrationSession,
  registrationApi,
  storage,
} from '../services/registrationApi';

export const MandatoryAssessmentPage: React.FC = () => {
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const [session, setSession] = useState<RegistrationSession | null>(null);
  const [assessments, setAssessments] = useState<AssessmentItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [questionIdx, setQuestionIdx] = useState(0);
  const [reviewMode, setReviewMode] = useState(false);
  const [confirmChecked, setConfirmChecked] = useState(false);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [finalizing, setFinalizing] = useState(false);

  // Camera state (preview-only; never recorded, uploaded, or stored)
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  const loadSession = useCallback(async () => {
    const sessionId = storage.getRegSessionId();
    if (!sessionId) {
      setLoading(false);
      setErrorMsg('No active registration session found. Please start registration first.');
      return;
    }
    try {
      const bundle = await registrationApi.getSession(sessionId);
      setSession(bundle.session);
      setAssessments(bundle.assessments);
      const firstPending = bundle.assessments.findIndex((a) => a.status !== 'SUBMITTED');
      setActiveIdx(firstPending >= 0 ? firstPending : 0);
      setQuestionIdx(0);
      setReviewMode(false);
      if (bundle.session.status === 'ASSESSMENT_COMPLETED' || bundle.session.status === 'COMPLETED') {
        stopCamera();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to load registration session.');
    } finally {
      setLoading(false);
    }
  }, [stopCamera]);

  useEffect(() => {
    document.title = 'Mandatory Skill Assessment — SkillForge AI';
    loadSession();
  }, [loadSession]);

  // Attach live stream to <video> whenever videoRef mounts
  useEffect(() => {
    if (cameraActive && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraActive, activeIdx, reviewMode]);

  const handleRequestCamera = async () => {
    if (!session) return;
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Camera hardware API is unavailable in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      streamRef.current = stream;
      setCameraActive(true);
      const res = await registrationApi.setCameraStatus(session.id, 'GRANTED');
      setSession({ ...session, cameraStatus: res.cameraStatus });
    } catch (err) {
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setCameraError(
          'Camera permission was denied. You can retry granting permission or use the approved proctor-free alternative below.'
        );
      } else {
        setCameraError(
          'No camera hardware was detected or it is in use by another app. You can proceed via the approved alternative below.'
        );
      }
    }
  };

  const handleAlternativeCamera = async (mode: 'DENIED_ALTERNATIVE' | 'UNAVAILABLE_ALTERNATIVE') => {
    if (!session) return;
    setErrorMsg(null);
    try {
      const res = await registrationApi.setCameraStatus(session.id, mode);
      setSession({ ...session, cameraStatus: res.cameraStatus });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to record alternative confirmation.');
    }
  };

  const activeAssessment = assessments[activeIdx] || null;

  const unansweredQuestions = useMemo(() => {
    if (!activeAssessment) return [];
    return activeAssessment.questions
      .map((q, idx) => ({ q, idx }))
      .filter(({ q }) => !Number.isInteger(activeAssessment.answers[q.id]));
  }, [activeAssessment]);

  const handleSelectAnswer = async (questionId: string, optionIdx: number) => {
    if (!session || !activeAssessment || activeAssessment.status === 'SUBMITTED') return;
    const nextAnswers = { ...activeAssessment.answers, [questionId]: optionIdx };
    const updated = assessments.map((a, idx) =>
      idx === activeIdx ? { ...a, answers: nextAnswers, status: 'IN_PROGRESS' as const } : a
    );
    setAssessments(updated);
    setErrorMsg(null);
    try {
      await registrationApi.saveProgress(session.id, activeAssessment.id, nextAnswers);
    } catch {
      // Non-fatal autosave warning
    }
  };

  const handleSubmitAssessment = async () => {
    if (!session || !activeAssessment) return;
    if (unansweredQuestions.length > 0) {
      setErrorMsg(
        `Cannot submit: ${unansweredQuestions.length} question(s) remain unanswered (${unansweredQuestions
          .map((u) => `Q${u.idx + 1}`)
          .join(', ')}).`
      );
      return;
    }
    if (!confirmChecked) {
      setErrorMsg('Please check the confirmation box before submitting.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const result = await registrationApi.submitAssessment(
        session.id,
        activeAssessment.id,
        activeAssessment.answers
      );
      const updated = assessments.map((a, idx) =>
        idx === activeIdx
          ? {
              ...a,
              status: 'SUBMITTED' as const,
              score: result.assessment.score,
              maxScore: result.assessment.maxScore,
              percentage: result.assessment.percentage,
              submittedAt: result.assessment.submittedAt,
            }
          : a
      );
      setAssessments(updated);
      setSession({ ...session, status: result.sessionStatus });
      setConfirmChecked(false);
      setReviewMode(false);

      const nextPending = updated.findIndex((a) => a.status !== 'SUBMITTED');
      if (nextPending >= 0) {
        setActiveIdx(nextPending);
        setQuestionIdx(0);
      } else {
        stopCamera();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteRegistration = async () => {
    if (!session) return;
    setFinalizing(true);
    setErrorMsg(null);
    try {
      stopCamera();
      const res = await registrationApi.completeRegistration(session.id);
      storage.setAuthToken(res.token);
      storage.clearRegSessionId();
      await refreshUser();
      navigate('/student/dashboard');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not finalize registration.');
    } finally {
      setFinalizing(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background text-on-surface flex items-center justify-center">
        <div className="font-label text-label-lg text-on-surface-variant">Loading mandatory assessments...</div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="relative min-h-screen bg-background text-on-background flex items-center justify-center p-6">
        <NeuralBackground />
        <Card variant="elevated" className="relative z-10 max-w-lg w-full space-y-4">
          <Badge variant="warning" dot>
            Registration Session Required
          </Badge>
          <h1 className="font-headline text-headline-lg text-on-surface">Start Registration First</h1>
          <p className="font-body text-body-md text-on-surface-variant">
            {errorMsg || 'Please complete Step 1 of registration to generate your mandatory skill assessments.'}
          </p>
          <Button variant="primary" icon="person_add" onClick={() => navigate('/register')}>
            Go to Student Registration
          </Button>
        </Card>
      </div>
    );
  }

  const allSubmitted = assessments.length > 0 && assessments.every((a) => a.status === 'SUBMITTED');
  const needsCameraCheck = session.cameraRequired && session.cameraStatus === 'PENDING' && !allSubmitted;

  return (
    <div className="relative min-h-screen bg-background text-on-background font-body antialiased">
      <NeuralBackground />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
        {/* Top Header */}
        <header className="rounded-lg bg-surface/90 border border-outline-variant p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-headline text-headline-md text-on-surface">
                Mandatory Skill Assessment
              </h1>
              <Badge variant="primary" dot>
                {session.status}
              </Badge>
              {cameraActive && (
                <Badge variant="success" dot>
                  Camera On (Preview Only)
                </Badge>
              )}
              {!cameraActive && session.cameraStatus !== 'PENDING' && !allSubmitted && (
                <Badge variant="warning">Approved Alternative Mode</Badge>
              )}
            </div>
            <p className="font-body text-body-sm text-on-surface-variant mt-1">
              Candidate: <span className="text-on-surface">{session.fullName}</span> ({session.email}) — Registration
              cannot be finalized until all assessments are submitted.
            </p>
          </div>

          {cameraActive && (
            <div className="flex items-center gap-3">
              <video
                ref={videoRef}
                autoPlay
                muted
                playsInline
                className="w-28 h-20 rounded border border-success/60 object-cover bg-surface-container"
              />
            </div>
          )}
        </header>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-md bg-error-container border border-error px-4 py-3 flex items-center gap-2.5 text-on-error-container"
          >
            <span className="material-symbols-outlined text-[18px] text-error">error</span>
            <span className="font-body text-body-sm">{errorMsg}</span>
          </div>
        )}

        {/* Camera Permission Gate */}
        {needsCameraCheck ? (
          <Card variant="elevated" className="max-w-2xl mx-auto space-y-5">
            <div className="flex items-center gap-2.5">
              <span className="material-symbols-outlined text-cyan text-[24px]">videocam</span>
              <h2 className="font-headline text-headline-md text-on-surface">Camera Presence Check</h2>
            </div>

            <p className="font-body text-body-md text-on-surface-variant">
              This assessment is configured for camera-enabled participation. Before starting, please review how your
              camera is used:
            </p>

            <ul className="space-y-2 rounded-md bg-surface-container-low border border-outline-variant p-4 font-body text-body-sm text-on-surface-variant">
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-cyan text-[16px] mt-0.5">visibility</span>
                Shows a local live preview and &ldquo;Camera On&rdquo; indicator during your assessment.
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-success text-[16px] mt-0.5">shield</span>
                <strong>Zero recording or storage:</strong> Footage is never recorded, uploaded, or stored.
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-success text-[16px] mt-0.5">no_accounts</span>
                <strong>No biometrics:</strong> Facial recognition and eye tracking are not used.
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-cyan text-[16px] mt-0.5">stop_circle</span>
                The camera automatically turns off as soon as your assessments end.
              </li>
            </ul>

            {cameraError && (
              <div className="rounded-md bg-warning/10 border border-warning/40 p-4 space-y-3">
                <p className="font-body text-body-sm text-warning">{cameraError}</p>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    icon="verified"
                    onClick={() => handleAlternativeCamera('DENIED_ALTERNATIVE')}
                  >
                    Continue with Approved Proctor-Free Alternative
                  </Button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <Button variant="primary" icon="videocam" onClick={handleRequestCamera}>
                Enable Camera & Start Assessment
              </Button>
              <Button
                variant="tertiary"
                icon="help"
                onClick={() => handleAlternativeCamera('UNAVAILABLE_ALTERNATIVE')}
              >
                No Camera Available? Use Approved Alternative
              </Button>
            </div>
          </Card>
        ) : allSubmitted ? (
          /* All Assessments Completed -> Finalize Registration */
          <Card variant="elevated" className="max-w-3xl mx-auto space-y-6">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <div>
                <Badge variant="success" dot>
                  All Mandatory Assessments Submitted
                </Badge>
                <h2 className="font-headline text-headline-lg text-on-surface mt-2">
                  Ready to Activate Your Student Account
                </h2>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {assessments.map((a) => (
                <div
                  key={a.id}
                  className="rounded-md bg-surface-container-low border border-outline-variant p-4 flex items-center justify-between"
                >
                  <div>
                    <div className="font-label text-label-lg text-on-surface">{a.domain}</div>
                    <div className="font-body text-body-sm text-on-surface-variant">
                      {a.assessmentType === 'LEARNING_GOAL_BASELINE' ? 'Baseline Assessment' : 'Skill Assessment'}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-title-md text-cyan">
                      {a.score}/{a.maxScore}
                    </div>
                    <div className="font-mono text-label-sm text-on-surface-variant">{a.percentage}%</div>
                  </div>
                </div>
              ))}
            </div>

            <Button
              variant="primary"
              icon="check_circle"
              disabled={finalizing}
              onClick={handleCompleteRegistration}
              className="w-full py-3"
            >
              {finalizing ? 'Activating Account...' : 'Finalize Registration & Open Student Dashboard'}
            </Button>
          </Card>
        ) : activeAssessment ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Sidebar: Required Assessments & Question Palette */}
            <aside className="lg:col-span-4 space-y-4">
              <Card variant="elevated" className="p-4 space-y-3">
                <h2 className="font-label text-label-md uppercase tracking-wider text-on-surface-variant">
                  Required Assessments ({assessments.filter((a) => a.status === 'SUBMITTED').length}/
                  {assessments.length})
                </h2>
                <div className="space-y-2">
                  {assessments.map((a, idx) => {
                    const isCurrent = idx === activeIdx;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          setActiveIdx(idx);
                          setQuestionIdx(0);
                          setReviewMode(false);
                          setErrorMsg(null);
                        }}
                        className={`w-full text-left px-3 py-2.5 rounded border transition-colors ${
                          isCurrent
                            ? 'bg-primary-container border-electric-violet text-on-primary-container'
                            : 'bg-surface-container-low border-outline-variant text-on-surface hover:border-cyan/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-label text-label-md truncate">{a.domain}</span>
                          <Badge
                            variant={
                              a.status === 'SUBMITTED'
                                ? 'success'
                                : a.status === 'IN_PROGRESS'
                                ? 'warning'
                                : 'neutral'
                            }
                          >
                            {a.status}
                          </Badge>
                        </div>
                        <div className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {a.questionCount} questions
                          {a.status === 'SUBMITTED' && ` • Score: ${a.score}/${a.maxScore} (${a.percentage}%)`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </Card>

              <Card variant="elevated" className="p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">Question Progress</span>
                  <span className="font-mono text-label-sm text-cyan">
                    {activeAssessment.questions.length - unansweredQuestions.length}/
                    {activeAssessment.questions.length} answered
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container-highest overflow-hidden">
                  <div
                    className="h-full bg-cyan transition-all"
                    style={{
                      width: `${Math.round(
                        ((activeAssessment.questions.length - unansweredQuestions.length) /
                          activeAssessment.questions.length) *
                          100
                      )}%`,
                    }}
                  />
                </div>
                <div className="grid grid-cols-5 gap-2 pt-1">
                  {activeAssessment.questions.map((q, idx) => {
                    const answered = Number.isInteger(activeAssessment.answers[q.id]);
                    const isCurrent = !reviewMode && idx === questionIdx;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => {
                          setReviewMode(false);
                          setQuestionIdx(idx);
                        }}
                        className={`h-9 rounded font-mono text-label-sm border transition-colors ${
                          isCurrent
                            ? 'bg-primary text-on-primary border-electric-violet'
                            : answered
                            ? 'bg-secondary-container text-on-secondary-container border-cyan/50'
                            : 'bg-surface-container-low text-on-surface-variant border-outline-variant hover:border-warning'
                        }`}
                      >
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>
              </Card>
            </aside>

            {/* Main Panel: Active Question or Final Review */}
            <main className="lg:col-span-8">
              {activeAssessment.status === 'SUBMITTED' ? (
                <Card variant="elevated" className="space-y-4">
                  <Badge variant="success" dot>
                    Submitted
                  </Badge>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {activeAssessment.domain} — Completed
                  </h2>
                  <p className="font-body text-body-md text-on-surface-variant">
                    Server Score:{' '}
                    <span className="font-mono text-cyan">
                      {activeAssessment.score}/{activeAssessment.maxScore} ({activeAssessment.percentage}%)
                    </span>
                  </p>
                </Card>
              ) : reviewMode ? (
                <Card variant="elevated" className="space-y-5">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div>
                      <h2 className="font-headline text-headline-md text-on-surface">
                        Final Review — {activeAssessment.domain}
                      </h2>
                      <p className="font-body text-body-sm text-on-surface-variant">
                        Every question must be answered before submission.
                      </p>
                    </div>
                    <Button variant="tertiary" icon="arrow_back" onClick={() => setReviewMode(false)}>
                      Back to Questions
                    </Button>
                  </div>

                  {unansweredQuestions.length > 0 && (
                    <div className="rounded-md bg-warning/10 border border-warning p-4 text-warning font-body text-body-sm">
                      <strong>Submission Blocked:</strong> {unansweredQuestions.length} question(s) remain unanswered (
                      {unansweredQuestions.map((u) => `Q${u.idx + 1}`).join(', ')}). Answer all highlighted questions
                      below to enable submission.
                    </div>
                  )}

                  <div className="space-y-2">
                    {activeAssessment.questions.map((q, idx) => {
                      const answered = Number.isInteger(activeAssessment.answers[q.id]);
                      return (
                        <div
                          key={q.id}
                          className={`rounded-md p-3.5 border flex items-center justify-between gap-3 ${
                            answered
                              ? 'bg-surface-container-low border-outline-variant'
                              : 'bg-error-container/40 border-error'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-label-sm text-on-surface-variant">Q{idx + 1}</span>
                              <Badge variant={answered ? 'success' : 'error'}>
                                {answered ? 'Answered' : 'Unanswered'}
                              </Badge>
                            </div>
                            <p className="font-body text-body-sm text-on-surface truncate mt-1">{q.prompt}</p>
                          </div>
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setReviewMode(false);
                              setQuestionIdx(idx);
                            }}
                          >
                            {answered ? 'Edit' : 'Answer Now'}
                          </Button>
                        </div>
                      );
                    })}
                  </div>

                  <label className="flex items-start gap-2.5 cursor-pointer pt-2">
                    <input
                      type="checkbox"
                      checked={confirmChecked}
                      onChange={(e) => setConfirmChecked(e.target.checked)}
                      className="mt-0.5 rounded bg-surface-container-low border-outline-variant text-primary"
                    />
                    <span className="font-body text-body-sm text-on-surface-variant">
                      I confirm all answers are complete and ready for final server grading.
                    </span>
                  </label>

                  <Button
                    variant="primary"
                    icon="send"
                    disabled={unansweredQuestions.length > 0 || !confirmChecked || submitting}
                    onClick={handleSubmitAssessment}
                    className="w-full py-3"
                  >
                    {submitting ? 'Grading & Saving...' : 'Confirm & Submit Assessment'}
                  </Button>
                </Card>
              ) : (
                (() => {
                  const q = activeAssessment.questions[questionIdx];
                  if (!q) return null;
                  const selectedOpt = activeAssessment.answers[q.id];
                  const isLast = questionIdx === activeAssessment.questions.length - 1;
                  return (
                    <Card variant="elevated" className="space-y-5">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                          <Badge variant="primary">
                            Question {questionIdx + 1} of {activeAssessment.questions.length}
                          </Badge>
                          <Badge variant="neutral">{q.type.replace('_', ' ')}</Badge>
                          <Badge variant="secondary">{q.difficulty}</Badge>
                        </div>
                        <span className="font-mono text-label-sm text-on-surface-variant">{activeAssessment.domain}</span>
                      </div>

                      <h2 className="font-headline text-title-lg text-on-surface">{q.prompt}</h2>

                      {q.codeSnippet && (
                        <pre className="rounded-md bg-background border border-outline-variant p-4 overflow-x-auto font-mono text-mono-md text-cyan">
                          <code>{q.codeSnippet}</code>
                        </pre>
                      )}

                      <div className="space-y-2.5">
                        {q.options.map((opt, optIdx) => {
                          const checked = selectedOpt === optIdx;
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => handleSelectAnswer(q.id, optIdx)}
                              className={`w-full text-left p-4 rounded-md border flex items-start gap-3 transition-colors ${
                                checked
                                  ? 'bg-primary-container border-electric-violet text-on-primary-container'
                                  : 'bg-surface-container-low border-outline-variant text-on-surface hover:border-cyan/60'
                              }`}
                            >
                              <span className="font-mono text-label-md mt-0.5">
                                {String.fromCharCode(65 + optIdx)}.
                              </span>
                              <span className="font-body text-body-md">{opt}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-3">
                        <Button
                          variant="secondary"
                          icon="arrow_back"
                          disabled={questionIdx === 0}
                          onClick={() => setQuestionIdx((i) => Math.max(0, i - 1))}
                        >
                          Previous
                        </Button>

                        <div className="flex items-center gap-2">
                          <Button variant="tertiary" icon="fact_check" onClick={() => setReviewMode(true)}>
                            Final Review
                          </Button>
                          {!isLast ? (
                            <Button
                              variant="primary"
                              icon="arrow_forward"
                              onClick={() =>
                                setQuestionIdx((i) => Math.min(activeAssessment.questions.length - 1, i + 1))
                              }
                            >
                              Next
                            </Button>
                          ) : (
                            <Button variant="primary" icon="fact_check" onClick={() => setReviewMode(true)}>
                              Review & Submit
                            </Button>
                          )}
                        </div>
                      </div>
                    </Card>
                  );
                })()
              )}
            </main>
          </div>
        ) : null}
      </div>
    </div>
  );
};
