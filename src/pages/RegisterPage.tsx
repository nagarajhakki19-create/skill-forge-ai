import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { useAuth } from '../context/AuthContext';
import { ApiError, apiService } from '../services/api';

const DEFAULT_KNOWN_CHIPS = ['Python', 'TypeScript', 'Figma', 'FastAPI', 'PyTorch'];
const DEFAULT_GOAL_CHIPS = ['Design Systems', 'Rust', 'LLM Agents', 'Product Strategy'];

export const RegisterPage: React.FC = () => {
  const { user, isLoading: authLoading, register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [college, setCollege] = useState('');
  const [department, setDepartment] = useState('');
  const [academicYear, setAcademicYear] = useState('Junior (Year 3)');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [knownOptions, setKnownOptions] = useState<string[]>(DEFAULT_KNOWN_CHIPS);
  const [goalOptions, setGoalOptions] = useState<string[]>(DEFAULT_GOAL_CHIPS);
  const [selectedKnown, setSelectedKnown] = useState<string[]>(['Python', 'TypeScript']);
  const [selectedGoals, setSelectedGoals] = useState<string[]>(['Design Systems', 'Product Strategy']);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Student Registration — SkillForge AI';
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      navigate(user.role === 'ADMIN' ? '/admin/overview' : '/student/dashboard', {
        replace: true,
      });
    }
  }, [authLoading, user, navigate]);

  useEffect(() => {
    apiService.skills
      .list()
      .then((res) => {
        if (res.skills.length > 0) {
          const names = res.skills.map((s) => s.name);
          setKnownOptions(names.slice(0, 7));
          setGoalOptions(names.slice(5, 11).length > 0 ? names.slice(5, 11) : DEFAULT_GOAL_CHIPS);
        }
      })
      .catch(() => {
        // Keep Stitch default chips if skill list cannot be loaded yet
      });
  }, []);

  const toggleItem = (list: string[], setList: React.Dispatch<React.SetStateAction<string[]>>, value: string) => {
    setList(list.includes(value) ? list.filter((item) => item !== value) : [...list, value]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (name.trim().length < 2) {
      setErrorMessage('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMessage('Please enter a valid college email address.');
      return;
    }
    if (password.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      return;
    }
    if (college.trim().length < 2) {
      setErrorMessage('Please enter your College / University.');
      return;
    }
    if (department.trim().length < 2) {
      setErrorMessage('Please enter your Department.');
      return;
    }
    if (!acceptedTerms) {
      setErrorMessage('Please accept the Terms of Service and confirm student registration.');
      return;
    }

    setSubmitting(true);
    try {
      await register({
        name: name.trim(),
        email: email.trim(),
        password,
        college: college.trim(),
        department: department.trim(),
        bio: `${academicYear} student in ${department.trim()} at ${college.trim()}.`,
        knownSkills: selectedKnown,
        learningGoals: selectedGoals,
      });

      setSuccessMessage('Account created! Opening your Student Dashboard...');
      navigate('/student/dashboard', { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        const detailMsg = err.details?.[0]?.message;
        setErrorMessage(detailMsg ? `${err.message}: ${detailMsg}` : err.message);
      } else {
        setErrorMessage('Unable to register right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-screen bg-background text-on-background">
      <NeuralBackground />

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Branded Visual */}
        <aside className="lg:col-span-5 relative bg-gradient-to-br from-surface via-background to-primary-container/50 border-b lg:border-b-0 lg:border-r border-outline-variant p-8 md:p-10 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-md bg-primary-container border border-electric-violet/50 flex items-center justify-center">
                <span className="material-symbols-outlined text-cyan text-[20px]">hub</span>
              </div>
              <span className="font-headline text-title-lg text-on-surface">SkillForge AI</span>
            </Link>
            <Link
              to="/"
              className="font-label text-label-md text-on-surface-variant hover:text-on-surface inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Home</span>
            </Link>
          </div>

          <div className="my-10 flex flex-col gap-5 max-w-md">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-surface-container border border-outline-variant">
              <span className="w-2 h-2 rounded-full bg-cyan" />
              <span className="font-label text-label-sm text-on-surface-variant">
                Student Builder Onboarding
              </span>
            </div>
            <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface">
              Build your verified campus skill graph.
            </h1>
            <p className="font-body text-body-md text-on-surface-variant">
              Exchange skills with peers, join TeamForge project squads, and publish verifiable Proof-of-Work portfolios.
            </p>
          </div>

          <div className="text-body-sm text-on-surface-variant flex items-center justify-between">
            <span>Student role assigned automatically</span>
            <span className="font-mono text-label-sm text-cyan">SQLite · Session Auth</span>
          </div>
        </aside>

        {/* Right: Registration Form (preserved Stitch fields & styling) */}
        <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-10">
          <div className="w-full max-w-xl flex flex-col gap-6">
            <div>
              <h2 className="font-headline text-headline-lg text-on-surface mb-1">
                Create Student Account
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Join SkillForge AI with your verified college email.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4" noValidate>
              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Full name</span>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Maya Lin"
                  className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                />
              </label>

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

              <label className="flex flex-col gap-1.5 sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">Password</span>
                <div className="relative flex items-center">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                    className="w-full rounded bg-surface-container-low border border-outline-variant px-3.5 pr-11 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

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

              <label className="flex flex-col gap-1.5 sm:col-span-2">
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

              <div className="flex flex-col gap-2 sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">Skills known</span>
                <div className="flex flex-wrap gap-2">
                  {knownOptions.map((skill) => {
                    const active = selectedKnown.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleItem(selectedKnown, setSelectedKnown, skill)}
                        className={
                          active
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

              <div className="flex flex-col gap-2 sm:col-span-2">
                <span className="font-label text-label-md text-on-surface">
                  Skills interested in learning
                </span>
                <div className="flex flex-wrap gap-2">
                  {goalOptions.map((skill) => {
                    const active = selectedGoals.includes(skill);
                    return (
                      <button
                        key={skill}
                        type="button"
                        onClick={() => toggleItem(selectedGoals, setSelectedGoals, skill)}
                        className={
                          active
                            ? 'px-3 py-1 rounded-full bg-secondary-container border border-cyan text-on-secondary-container font-label text-label-sm'
                            : 'px-3 py-1 rounded-full bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm hover:border-cyan'
                        }
                      >
                        {skill}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="sm:col-span-2 flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="mt-0.5 rounded bg-surface-container-low border-outline-variant text-primary focus:ring-electric-violet"
                />
                <span className="font-body text-body-sm text-on-surface-variant">
                  I agree to the SkillForge AI Terms of Service and Privacy Policy, and confirm I am registering as a student.
                </span>
              </label>

              {errorMessage && (
                <div
                  role="alert"
                  className="sm:col-span-2 rounded-md bg-error-container border border-error/50 px-4 py-3 flex items-center gap-2.5"
                >
                  <span className="material-symbols-outlined text-error text-[18px]">error</span>
                  <span className="font-body text-body-sm text-on-error-container">
                    {errorMessage}
                  </span>
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="sm:col-span-2 rounded-md bg-surface-container border border-cyan px-4 py-3 flex items-center gap-2.5"
                >
                  <span className="material-symbols-outlined text-cyan text-[18px]">
                    check_circle
                  </span>
                  <span className="font-body text-body-sm text-on-surface">{successMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                className="sm:col-span-2 w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary hover:bg-electric-violet transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span className="font-label text-label-lg">
                  {submitting ? 'Creating Student Account...' : 'Create Student Account'}
                </span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {submitting ? 'progress_activity' : 'arrow_forward'}
                </span>
              </button>
            </form>

            <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-2">
              <span className="font-body text-body-sm text-on-surface-variant">
                Already have a verified account?
              </span>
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
