import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { registrationApi, storage } from '../services/registrationApi';

const KNOWN_SKILL_OPTIONS = [
  'Python',
  'Java',
  'JavaScript',
  'React',
  'Node.js',
  'Machine Learning',
  'UI/UX Design',
  'Database Management',
  'TypeScript',
];

const LEARNING_GOAL_OPTIONS = [
  'Machine Learning',
  'UI/UX Design',
  'React',
  'Node.js',
  'Python',
  'Database Management',
  'Design Systems',
  'LLM Agents',
];

export const StudentRegistrationPage: React.FC = () => {
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [college, setCollege] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('Junior (Year 3)');
  const [knownSkills, setKnownSkills] = useState<string[]>(['Python']);
  const [learningGoals, setLearningGoals] = useState<string[]>(['Machine Learning']);
  const [questionCount, setQuestionCount] = useState<5 | 10>(5);
  const [termsAccepted, setTermsAccepted] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingSessionId, setPendingSessionId] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Student Registration — SkillForge AI';
    const existing = storage.getRegSessionId();
    if (existing) {
      registrationApi
        .getSession(existing)
        .then((bundle) => {
          if (bundle.session.status !== 'COMPLETED') {
            setPendingSessionId(existing);
          } else {
            storage.clearRegSessionId();
          }
        })
        .catch(() => {
          storage.clearRegSessionId();
        });
    }
  }, []);

  const toggleSkill = (skill: string, list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>) => {
    setList(list.includes(skill) ? list.filter((s) => s !== skill) : [...list, skill]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!fullName.trim() || !email.trim() || !college.trim() || !department.trim()) {
      setErrorMsg('Please fill in all required student profile fields.');
      return;
    }
    if (password.length < 8) {
      setErrorMsg('Password must be at least 8 characters long.');
      return;
    }
    if (knownSkills.length === 0 && learningGoals.length === 0) {
      setErrorMsg('Select at least one existing skill or learning goal to begin your mandatory assessment.');
      return;
    }
    if (!termsAccepted) {
      setErrorMsg('Please accept the Terms of Service and Privacy Policy.');
      return;
    }

    setSubmitting(true);
    try {
      const bundle = await registrationApi.createSession({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        college: college.trim(),
        department: department.trim(),
        academicYear,
        knownSkills,
        learningGoals,
        questionCount,
        termsAccepted,
      });
      storage.setRegSessionId(bundle.session.id);
      navigate('/register/assessment');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to start registration session.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-background text-on-background font-body antialiased">
      <NeuralBackground />

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Branded Visual (Preserved Stitch Neural Horizon Aesthetic) */}
        <aside className="lg:col-span-5 bg-surface/90 border-b lg:border-b-0 lg:border-r border-outline-variant p-8 sm:p-12 flex flex-col justify-between gap-8">
          <div>
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-primary-container border border-electric-violet/50 flex items-center justify-center">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M12 2L20 7V17L12 22L4 17V7L12 2Z" stroke="#27D8E8" strokeWidth="1.8" />
                  <circle cx="12" cy="12" r="3" fill="#815BFF" />
                  <path
                    d="M12 2V9M20 7L14.5 10.5M4 7L9.5 10.5M12 22V15"
                    stroke="#815BFF"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <span className="font-headline text-title-md text-on-surface tracking-tight">SkillForge AI</span>
            </Link>

            <div className="mt-10 space-y-4">
              <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary-container border border-electric-violet/40 text-on-primary-container font-label text-label-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-cyan" />
                Verified Skill Onboarding
              </span>
              <h1 className="font-display text-display-md-mobile sm:text-display-md text-on-surface">
                Build real proof-of-work from day one.
              </h1>
              <p className="font-body text-body-md text-on-surface-variant">
                Every student completes mandatory domain assessments for their existing skills and a baseline check for
                their learning goals before account activation.
              </p>
            </div>
          </div>

          <div className="rounded-lg bg-surface-container border border-outline-variant p-5 space-y-3">
            <div className="flex items-center gap-2 text-cyan font-label text-label-md">
              <span className="material-symbols-outlined text-[18px]">verified_user</span>
              Registration Enforcement Policy
            </div>
            <ul className="space-y-2 font-body text-body-sm text-on-surface-variant">
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-cyan text-[16px] mt-0.5">check_circle</span>
                Separate assessment generated for each selected known skill.
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-cyan text-[16px] mt-0.5">check_circle</span>
                All questions must be answered; server validates & scores every submission.
              </li>
              <li className="flex items-start gap-2">
                <span className="material-symbols-outlined text-cyan text-[16px] mt-0.5">check_circle</span>
                Account activates only after all mandatory assessments are completed.
              </li>
            </ul>
          </div>
        </aside>

        {/* Right: Registration Form */}
        <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-xl flex flex-col gap-6">
            {pendingSessionId && (
              <div className="rounded-lg bg-primary-container/70 border border-electric-violet p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="font-label text-label-lg text-on-primary-container">
                    Incomplete Registration Session Found
                  </div>
                  <p className="font-body text-body-sm text-on-primary-container/80">
                    Your profile is saved in a temporary session. Complete your mandatory assessments to activate your account.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/register/assessment')}
                  className="shrink-0 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md"
                >
                  Resume Assessment
                </button>
              </div>
            )}

            <div>
              <h2 className="font-headline text-headline-lg text-on-surface mb-1">Create Student Account</h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Step 1 of 2 — Enter your profile, separate known skills from learning goals, then complete mandatory
                assessments.
              </p>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-md bg-error-container border border-error px-4 py-3 flex items-center gap-2.5 text-on-error-container"
              >
                <span className="material-symbols-outlined text-[18px] text-error">error</span>
                <span className="font-body text-body-sm">{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
              {/* Full Name */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Maya Lin"
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                />
              </label>

              {/* College Email */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">College email</span>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maya.lin@stanford.edu"
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-cyan focus:ring-1 focus:ring-cyan focus:outline-none"
                />
              </label>

              {/* Password */}
              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">Password</span>
                <div className="relative flex items-center">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 pr-11 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              {/* College */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">College / University</span>
                <input
                  type="text"
                  required
                  value={college}
                  onChange={(e) => setCollege(e.target.value)}
                  placeholder="Stanford University"
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                />
              </label>

              {/* Department */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Department</span>
                <input
                  type="text"
                  required
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="Computer Science"
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                />
              </label>

              {/* Academic Year */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Academic year</span>
                <select
                  value={academicYear}
                  onChange={(e) => setAcademicYear(e.target.value)}
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                >
                  <option>Freshman (Year 1)</option>
                  <option>Sophomore (Year 2)</option>
                  <option>Junior (Year 3)</option>
                  <option>Senior (Year 4)</option>
                  <option>Graduate / Masters</option>
                </select>
              </label>

              {/* Assessment Length */}
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Assessment length</span>
                <select
                  value={questionCount}
                  onChange={(e) => setQuestionCount(Number(e.target.value) === 10 ? 10 : 5)}
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface focus:border-cyan focus:ring-1 focus:ring-cyan focus:outline-none"
                >
                  <option value={5}>5 Questions per domain (Minimum)</option>
                  <option value={10}>10 Questions per domain (Recommended)</option>
                </select>
              </label>

              {/* Skills Known */}
              <div className="flex flex-col gap-2 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">
                    Skills you already know <span className="text-on-surface-variant">(1 assessment per skill)</span>
                  </span>
                  <span className="font-mono text-label-sm text-electric-violet">{knownSkills.length} selected</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {KNOWN_SKILL_OPTIONS.map((skill) => {
                    const selected = knownSkills.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        data-selected={selected}
                        onClick={() => toggleSkill(skill, knownSkills, setKnownSkills)}
                        className={
                          selected
                            ? 'px-3 py-1 rounded-full bg-primary-container border border-electric-violet text-on-primary-container font-label text-label-sm'
                            : 'px-3 py-1 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm hover:border-electric-violet'
                        }
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Learning Goals */}
              <div className="flex flex-col gap-2 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-label text-label-md text-on-surface">
                    Skills you want to learn <span className="text-on-surface-variant">(baseline assessment)</span>
                  </span>
                  <span className="font-mono text-label-sm text-cyan">{learningGoals.length} selected</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {LEARNING_GOAL_OPTIONS.map((goal) => {
                    const selected = learningGoals.includes(goal);
                    return (
                      <button
                        key={goal}
                        type="button"
                        data-selected={selected}
                        onClick={() => toggleSkill(goal, learningGoals, setLearningGoals)}
                        className={
                          selected
                            ? 'px-3 py-1 rounded-full bg-secondary-container border border-cyan text-on-secondary-container font-label text-label-sm'
                            : 'px-3 py-1 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm hover:border-cyan'
                        }
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Terms */}
              <label className="sm:col-span-2 flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => setTermsAccepted(e.target.checked)}
                  className="mt-0.5 rounded bg-surface-container-low border-outline-variant text-primary focus:ring-electric-violet"
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  I agree to the SkillForge AI Terms of Service and Privacy Policy, and understand I must complete all
                  mandatory skill assessments before my account is activated.
                </span>
              </label>

              {/* Submit */}
              <button
                type="submit"
                disabled={submitting}
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                className="sm:col-span-2 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary hover:bg-electric-violet transition-colors disabled:opacity-50"
              >
                <span className="font-label text-label-lg">
                  {submitting ? 'Generating Assessments...' : 'Continue to Mandatory Assessment'}
                </span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            </form>

            <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-on-surface-variant">Already have a verified account?</span>
              <Link to="/login" className="font-label text-label-md text-cyan hover:underline">
                Sign In
              </Link>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};
