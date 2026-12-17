import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { StudentShell } from '../components/layout/StudentShell';
import { useAuth } from '../context/AuthContext';
import {
  type AchievementItem,
  type AchievementType,
  ApiError,
  apiService,
  type FullProfileResponse,
  type PortfolioProjectItem,
  type ProficiencyLevel,
  type ProfileVisibility,
  type SkillItem,
  type SkillType,
} from '../services/api';

const VISIBILITY_LABELS: Record<ProfileVisibility, string> = {
  PUBLIC: 'Public Campus Graph',
  CONNECTIONS_ONLY: 'Connections Only',
  PRIVATE: 'Private',
};

function getInitials(name?: string): string {
  if (!name) return 'SF';
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SF';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StudentProfilePage: React.FC = () => {
  const { refreshUser } = useAuth();

  const [bundle, setBundle] = useState<FullProfileResponse | null>(null);
  const [catalogSkills, setCatalogSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Edit profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [editName, setEditName] = useState('');
  const [editCollege, setEditCollege] = useState('');
  const [editDepartment, setEditDepartment] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editInterests, setEditInterests] = useState('');
  const [editVisibility, setEditVisibility] = useState<ProfileVisibility>('PUBLIC');

  // Add skill state
  const [showAddSkill, setShowAddSkill] = useState(false);
  const [newSkillId, setNewSkillId] = useState('');
  const [newSkillType, setNewSkillType] = useState<SkillType>('KNOWN');
  const [newSkillProficiency, setNewSkillProficiency] = useState<ProficiencyLevel>('INTERMEDIATE');
  const [submittingSkill, setSubmittingSkill] = useState(false);

  // Add learning goal state
  const [showAddGoal, setShowAddGoal] = useState(false);
  const [goalSkillId, setGoalSkillId] = useState('');
  const [goalTargetLevel, setGoalTargetLevel] = useState<ProficiencyLevel>('ADVANCED');
  const [goalDescription, setGoalDescription] = useState('');
  const [submittingGoal, setSubmittingGoal] = useState(false);

  // Project form state
  const [showProjectForm, setShowProjectForm] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projTitle, setProjTitle] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projTech, setProjTech] = useState('');
  const [projUrl, setProjUrl] = useState('');
  const [projRepoUrl, setProjRepoUrl] = useState('');
  const [submittingProject, setSubmittingProject] = useState(false);

  // Achievement form state
  const [showAchievementForm, setShowAchievementForm] = useState(false);
  const [editingAchievementId, setEditingAchievementId] = useState<string | null>(null);
  const [achTitle, setAchTitle] = useState('');
  const [achDesc, setAchDesc] = useState('');
  const [achType, setAchType] = useState<AchievementType>('HACKATHON');
  const [achEvidenceUrl, setAchEvidenceUrl] = useState('');
  const [submittingAchievement, setSubmittingAchievement] = useState(false);

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((current) => (current?.message === message ? null : current));
    }, 3200);
  }, []);

  const syncFormFromBundle = useCallback((data: FullProfileResponse) => {
    setEditName(data.user.name);
    setEditCollege(data.profile?.college ?? '');
    setEditDepartment(data.profile?.department ?? '');
    setEditBio(data.profile?.bio ?? '');
    setEditInterests((data.profile?.interests ?? []).join(', '));
    setEditVisibility(data.profile?.profileVisibility ?? 'PUBLIC');
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const [profileRes, skillsRes] = await Promise.all([
        apiService.profile.getMe(),
        apiService.skills.list(),
      ]);
      setBundle(profileRes);
      setCatalogSkills(skillsRes.skills);
      syncFormFromBundle(profileRes);
      if (skillsRes.skills.length > 0) {
        setNewSkillId((prev) => prev || skillsRes.skills[0].id);
        setGoalSkillId((prev) => prev || skillsRes.skills[0].id);
      }
    } catch (err) {
      setLoadError(
        err instanceof ApiError ? err.message : 'Unable to load student profile data.'
      );
    } finally {
      setLoading(false);
    }
  }, [syncFormFromBundle]);

  useEffect(() => {
    document.title = 'Student Profile — SkillForge AI';
    loadData();
  }, [loadData]);

  const knownSkills = useMemo(
    () => (bundle?.skills ?? []).filter((s) => s.skillType === 'KNOWN'),
    [bundle]
  );

  const learningSkills = useMemo(
    () => (bundle?.skills ?? []).filter((s) => s.skillType === 'LEARNING'),
    [bundle]
  );

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editCollege.trim() || !editDepartment.trim()) {
      showToast('error', 'College and Department are required.');
      return;
    }
    setSavingProfile(true);
    try {
      const interestsArray = editInterests
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const updated = await apiService.profile.updateMe({
        name: editName.trim(),
        college: editCollege.trim(),
        department: editDepartment.trim(),
        bio: editBio.trim() || null,
        interests: interestsArray,
        profileVisibility: editVisibility,
      });
      setBundle(updated);
      syncFormFromBundle(updated);
      setEditingProfile(false);
      await refreshUser();
      showToast('success', 'Profile and visibility settings saved.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to save profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAddSkill = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSkillId) return;
    setSubmittingSkill(true);
    try {
      await apiService.profile.addSkill({
        skillId: newSkillId,
        skillType: newSkillType,
        proficiencyLevel: newSkillProficiency,
      });
      await loadData();
      setShowAddSkill(false);
      showToast('success', 'Skill added to your profile.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Could not add skill.');
    } finally {
      setSubmittingSkill(false);
    }
  };

  const handleProficiencyChange = async (userSkillId: string, proficiencyLevel: ProficiencyLevel) => {
    try {
      await apiService.profile.updateSkill(userSkillId, { proficiencyLevel });
      setBundle((prev) =>
        prev
          ? {
              ...prev,
              skills: prev.skills.map((s) =>
                s.id === userSkillId ? { ...s, proficiencyLevel } : s
              ),
            }
          : prev
      );
      showToast('success', 'Proficiency level updated.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to update skill.');
    }
  };

  const handleRemoveSkill = async (userSkillId: string) => {
    try {
      await apiService.profile.removeSkill(userSkillId);
      setBundle((prev) =>
        prev ? { ...prev, skills: prev.skills.filter((s) => s.id !== userSkillId) } : prev
      );
      showToast('success', 'Skill removed from your profile.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to remove skill.');
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalSkillId) return;
    setSubmittingGoal(true);
    try {
      await apiService.profile.addLearningGoal({
        skillId: goalSkillId,
        targetLevel: goalTargetLevel,
        description: goalDescription.trim() || undefined,
      });
      setGoalDescription('');
      setShowAddGoal(false);
      await loadData();
      showToast('success', 'Learning goal added.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Could not add learning goal.');
    } finally {
      setSubmittingGoal(false);
    }
  };

  const handleRemoveGoal = async (goalId: string) => {
    try {
      await apiService.profile.removeLearningGoal(goalId);
      setBundle((prev) =>
        prev ? { ...prev, learningGoals: prev.learningGoals.filter((g) => g.id !== goalId) } : prev
      );
      showToast('success', 'Learning goal removed.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to remove goal.');
    }
  };

  const openCreateProject = () => {
    setEditingProjectId(null);
    setProjTitle('');
    setProjDesc('');
    setProjTech('');
    setProjUrl('');
    setProjRepoUrl('');
    setShowProjectForm(true);
  };

  const openEditProject = (project: PortfolioProjectItem) => {
    setEditingProjectId(project.id);
    setProjTitle(project.title);
    setProjDesc(project.description);
    setProjTech(project.technologies.join(', '));
    setProjUrl(project.projectUrl ?? '');
    setProjRepoUrl(project.repositoryUrl ?? '');
    setShowProjectForm(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (projTitle.trim().length < 2 || projDesc.trim().length < 5) {
      showToast('error', 'Project title and description are required.');
      return;
    }
    setSubmittingProject(true);
    try {
      const technologies = projTech
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const payload = {
        title: projTitle.trim(),
        description: projDesc.trim(),
        technologies,
        projectUrl: projUrl.trim() || null,
        repositoryUrl: projRepoUrl.trim() || null,
      };
      if (editingProjectId) {
        await apiService.profile.updateProject(editingProjectId, payload);
        showToast('success', 'Portfolio project updated.');
      } else {
        await apiService.profile.createProject(payload);
        showToast('success', 'Portfolio project added.');
      }
      setShowProjectForm(false);
      setEditingProjectId(null);
      await loadData();
    } catch (err) {
      const detail = err instanceof ApiError ? err.details?.[0]?.message || err.message : 'Failed to save project.';
      showToast('error', detail);
    } finally {
      setSubmittingProject(false);
    }
  };

  const handleDeleteProject = async (projectId: string) => {
    try {
      await apiService.profile.deleteProject(projectId);
      setBundle((prev) =>
        prev ? { ...prev, projects: prev.projects.filter((p) => p.id !== projectId) } : prev
      );
      showToast('success', 'Portfolio project deleted.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to delete project.');
    }
  };

  const openCreateAchievement = () => {
    setEditingAchievementId(null);
    setAchTitle('');
    setAchDesc('');
    setAchType('HACKATHON');
    setAchEvidenceUrl('');
    setShowAchievementForm(true);
  };

  const openEditAchievement = (ach: AchievementItem) => {
    setEditingAchievementId(ach.id);
    setAchTitle(ach.title);
    setAchDesc(ach.description);
    setAchType(ach.achievementType);
    setAchEvidenceUrl(ach.evidenceUrl ?? '');
    setShowAchievementForm(true);
  };

  const handleSaveAchievement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (achTitle.trim().length < 2 || achDesc.trim().length < 3) {
      showToast('error', 'Achievement title and description are required.');
      return;
    }
    setSubmittingAchievement(true);
    try {
      const payload = {
        title: achTitle.trim(),
        description: achDesc.trim(),
        achievementType: achType,
        evidenceUrl: achEvidenceUrl.trim() || null,
      };
      if (editingAchievementId) {
        await apiService.profile.updateAchievement(editingAchievementId, payload);
        showToast('success', 'Achievement updated.');
      } else {
        await apiService.profile.createAchievement(payload);
        showToast('success', 'Achievement added as Self-Reported.');
      }
      setShowAchievementForm(false);
      setEditingAchievementId(null);
      await loadData();
    } catch (err) {
      const detail = err instanceof ApiError ? err.details?.[0]?.message || err.message : 'Failed to save achievement.';
      showToast('error', detail);
    } finally {
      setSubmittingAchievement(false);
    }
  };

  const handleDeleteAchievement = async (id: string) => {
    try {
      await apiService.profile.deleteAchievement(id);
      setBundle((prev) =>
        prev ? { ...prev, achievements: prev.achievements.filter((a) => a.id !== id) } : prev
      );
      showToast('success', 'Achievement deleted.');
    } catch (err) {
      showToast('error', err instanceof ApiError ? err.message : 'Failed to delete achievement.');
    }
  };

  return (
    <StudentShell
      headerRight={
        <Link
          to="/portfolio"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface font-label text-label-sm hover:border-cyan transition-colors"
        >
          <span className="material-symbols-outlined text-[16px] text-cyan">share</span>
          <span>View Portfolio</span>
        </Link>
      }
    >
      <main className="flex-1 p-gutter-md md:p-gutter-lg pb-24 max-w-7xl w-full mx-auto flex flex-col gap-6">
        {loading && (
          <div className="bg-surface-container border border-outline-variant rounded-xl p-8 flex items-center justify-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan animate-pulse" />
            <span className="font-label text-label-lg text-on-surface-variant">
              Loading your SkillForge profile...
            </span>
          </div>
        )}

        {!loading && loadError && (
          <div className="rounded-xl bg-error-container border border-error/50 p-5 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="material-symbols-outlined text-error">error</span>
              <span className="font-body text-body-md text-on-error-container">{loadError}</span>
            </div>
            <button
              type="button"
              onClick={loadData}
              className="px-3.5 py-2 rounded bg-surface-container text-on-surface font-label text-label-sm border border-outline-variant"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && bundle && (
          <>
            {/* Profile Header Card */}
            <section className="bg-surface-container border border-outline-variant rounded-xl overflow-hidden">
              <div className="h-24 md:h-28 bg-gradient-to-r from-primary-container via-surface-container-high to-secondary-container border-b border-outline-variant relative z-0 px-6 py-4 flex items-start justify-end">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface/90 border border-outline-variant">
                  <span className="w-2 h-2 rounded-full bg-cyan" />
                  <span className="font-label text-label-sm text-on-surface">
                    {VISIBILITY_LABELS[bundle.profile?.profileVisibility ?? 'PUBLIC']}
                  </span>
                </div>
              </div>

              <div className="relative z-10 px-6 pt-4 pb-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-5">
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="relative z-10 -mt-10 md:-mt-12 shrink-0 w-20 h-20 rounded-xl bg-primary border-4 border-surface-container text-on-primary flex items-center justify-center font-display text-headline-md shadow-md">
                      {getInitials(bundle.user.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="font-headline text-headline-lg text-on-surface">
                          {bundle.user.name}
                        </h1>
                        <span className="font-mono text-label-sm text-cyan bg-secondary-container px-2.5 py-0.5 rounded-full">
                          {bundle.user.role}
                        </span>
                      </div>
                      <p className="font-body text-body-md text-on-surface-variant">
                        {bundle.profile?.college || 'Add college'} ·{' '}
                        {bundle.profile?.department || 'Add department'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingProfile((prev) => !prev)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-on-primary hover:bg-electric-violet font-label text-label-md transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {editingProfile ? 'close' : 'edit'}
                      </span>
                      <span>{editingProfile ? 'Close Editor' : 'Edit Profile'}</span>
                    </button>
                  </div>
                </div>

                <p className="font-body text-body-md text-on-surface max-w-3xl text-pretty">
                  {bundle.profile?.bio ||
                    'No biography added yet. Click Edit Profile to describe your skills, projects, and collaboration interests.'}
                </p>

                {bundle.profile && bundle.profile.interests.length > 0 && (
                  <div className="flex flex-wrap gap-2 mt-4">
                    {bundle.profile.interests.map((interest) => (
                      <span
                        key={interest}
                        className="px-2.5 py-1 rounded-full bg-surface-container-low border border-outline-variant font-label text-label-sm text-on-surface-variant"
                      >
                        {interest}
                      </span>
                    ))}
                  </div>
                )}

                {/* Inline Edit Profile Form */}
                {editingProfile && (
                  <form
                    onSubmit={handleSaveProfile}
                    className="mt-6 pt-6 border-t border-outline-variant grid grid-cols-1 md:grid-cols-2 gap-4"
                  >
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-on-surface">Full Name</span>
                      <input
                        type="text"
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface focus:border-cyan focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-on-surface">
                        Profile Visibility
                      </span>
                      <select
                        value={editVisibility}
                        onChange={(e) => setEditVisibility(e.target.value as ProfileVisibility)}
                        className="w-full rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface focus:border-cyan focus:outline-none"
                      >
                        <option value="PUBLIC">Public Campus Graph</option>
                        <option value="CONNECTIONS_ONLY">Connections Only</option>
                        <option value="PRIVATE">Private (Only Me)</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-on-surface">
                        College / University
                      </span>
                      <input
                        type="text"
                        required
                        value={editCollege}
                        onChange={(e) => setEditCollege(e.target.value)}
                        className="w-full rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface focus:border-cyan focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="font-label text-label-md text-on-surface">Department</span>
                      <input
                        type="text"
                        required
                        value={editDepartment}
                        onChange={(e) => setEditDepartment(e.target.value)}
                        className="w-full rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface focus:border-cyan focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 md:col-span-2">
                      <span className="font-label text-label-md text-on-surface">
                        Short Biography
                      </span>
                      <textarea
                        rows={2}
                        value={editBio}
                        onChange={(e) => setEditBio(e.target.value)}
                        className="w-full rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface focus:border-cyan focus:outline-none"
                      />
                    </label>
                    <label className="flex flex-col gap-1.5 md:col-span-2">
                      <span className="font-label text-label-md text-on-surface">
                        Interests (comma-separated)
                      </span>
                      <input
                        type="text"
                        value={editInterests}
                        onChange={(e) => setEditInterests(e.target.value)}
                        placeholder="AI Systems, Design Engineering, Civic Tech"
                        className="w-full rounded bg-surface-container-low border border-outline-variant px-3 py-2 text-body-md text-on-surface focus:border-cyan focus:outline-none"
                      />
                    </label>
                    <div className="md:col-span-2 flex items-center gap-3">
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-md hover:opacity-90 disabled:opacity-50"
                      >
                        {savingProfile ? 'Saving...' : 'Save Changes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          syncFormFromBundle(bundle);
                          setEditingProfile(false);
                        }}
                        className="px-4 py-2 rounded bg-surface-container-low border border-outline-variant text-on-surface-variant font-label text-label-md"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </section>

            {/* Live Profile Statistics */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
              <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
                <p className="font-display text-headline-lg text-on-surface tabular-nums">
                  {knownSkills.length}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">Skills Known</p>
              </div>
              <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
                <p className="font-display text-headline-lg text-cyan tabular-nums">
                  {learningSkills.length}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">Skills to Learn</p>
              </div>
              <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
                <p className="font-display text-headline-lg text-on-surface tabular-nums">
                  {bundle.learningGoals.length}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">Learning Goals</p>
              </div>
              <div className="bg-surface-container border border-outline-variant rounded-lg p-4">
                <p className="font-display text-headline-lg text-on-primary-container tabular-nums">
                  {bundle.projects.length}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">Portfolio Projects</p>
              </div>
              <div className="col-span-2 sm:col-span-1 bg-surface-container border border-outline-variant rounded-lg p-4">
                <p className="font-display text-headline-lg text-cyan tabular-nums">
                  {bundle.achievements.length}
                </p>
                <p className="font-body text-body-sm text-on-surface-variant">Achievements</p>
              </div>
            </section>

            {/* Skills Known & Skills to Learn + Learning Goals */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Skills Known & Learning */}
              <section className="lg:col-span-7 bg-surface-container border border-outline-variant rounded-lg p-6 flex flex-col gap-5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-headline text-title-lg text-on-surface">
                      Skills Known &amp; Learning
                    </h2>
                    <p className="font-body text-body-sm text-on-surface-variant">
                      Assign skills from the SkillForge catalogue and update proficiency levels.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddSkill((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Add Skill</span>
                  </button>
                </div>

                {showAddSkill && (
                  <form
                    onSubmit={handleAddSkill}
                    className="p-4 rounded-lg bg-surface-container-low border border-electric-violet/40 grid grid-cols-1 sm:grid-cols-3 gap-3"
                  >
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Skill
                      </span>
                      <select
                        value={newSkillId}
                        onChange={(e) => setNewSkillId(e.target.value)}
                        className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-body-sm text-on-surface"
                      >
                        {catalogSkills.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({s.category})
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">Type</span>
                      <select
                        value={newSkillType}
                        onChange={(e) => setNewSkillType(e.target.value as SkillType)}
                        className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-body-sm text-on-surface"
                      >
                        <option value="KNOWN">Known</option>
                        <option value="LEARNING">Want to Learn</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Proficiency
                      </span>
                      <select
                        value={newSkillProficiency}
                        onChange={(e) =>
                          setNewSkillProficiency(e.target.value as ProficiencyLevel)
                        }
                        className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-body-sm text-on-surface"
                      >
                        <option value="BEGINNER">Beginner</option>
                        <option value="INTERMEDIATE">Intermediate</option>
                        <option value="ADVANCED">Advanced</option>
                      </select>
                    </label>
                    <div className="sm:col-span-3 flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={submittingSkill}
                        className="px-3.5 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm"
                      >
                        {submittingSkill ? 'Adding...' : 'Save Skill'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddSkill(false)}
                        className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                <div>
                  <h3 className="font-label text-label-md text-cyan mb-2.5">
                    Skills I Know ({knownSkills.length})
                  </h3>
                  {knownSkills.length === 0 ? (
                    <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
                      No known skills added yet. Use "Add Skill" to list your strengths.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {knownSkills.map((skill) => (
                        <article
                          key={skill.id}
                          className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-headline text-title-md text-on-surface">
                              {skill.name}
                            </h4>
                            <button
                              type="button"
                              aria-label={`Remove ${skill.name}`}
                              onClick={() => handleRemoveSkill(skill.id)}
                              className="text-on-surface-variant hover:text-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {skill.category}
                          </p>
                          <select
                            aria-label={`Proficiency for ${skill.name}`}
                            value={skill.proficiencyLevel}
                            onChange={(e) =>
                              handleProficiencyChange(
                                skill.id,
                                e.target.value as ProficiencyLevel
                              )
                            }
                            className="rounded bg-surface-container border border-outline-variant px-2.5 py-1 text-label-sm text-on-surface"
                          >
                            <option value="BEGINNER">BEGINNER</option>
                            <option value="INTERMEDIATE">INTERMEDIATE</option>
                            <option value="ADVANCED">ADVANCED</option>
                          </select>
                        </article>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-outline-variant">
                  <h3 className="font-label text-label-md text-on-primary-container mb-2.5">
                    Skills I Want to Learn ({learningSkills.length})
                  </h3>
                  {learningSkills.length === 0 ? (
                    <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
                      No learning skills listed yet.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {learningSkills.map((skill) => (
                        <article
                          key={skill.id}
                          className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="font-headline text-title-md text-on-surface">
                              {skill.name}
                            </h4>
                            <button
                              type="button"
                              aria-label={`Remove ${skill.name}`}
                              onClick={() => handleRemoveSkill(skill.id)}
                              className="text-on-surface-variant hover:text-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                          <span className="font-mono text-label-sm text-cyan">
                            {skill.proficiencyLevel} · {skill.category}
                          </span>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Learning Goals */}
              <section className="lg:col-span-5 bg-surface-container border border-outline-variant rounded-lg p-6 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-title-lg text-on-surface">Learning Goals</h2>
                  <button
                    type="button"
                    onClick={() => setShowAddGoal((prev) => !prev)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-secondary text-on-secondary font-label text-label-sm"
                  >
                    <span className="material-symbols-outlined text-[16px]">add</span>
                    <span>Add Goal</span>
                  </button>
                </div>

                {showAddGoal && (
                  <form
                    onSubmit={handleAddGoal}
                    className="p-4 rounded-lg bg-surface-container-low border border-cyan/40 flex flex-col gap-3"
                  >
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Target Skill
                      </span>
                      <select
                        value={goalSkillId}
                        onChange={(e) => setGoalSkillId(e.target.value)}
                        className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-body-sm text-on-surface"
                      >
                        {catalogSkills.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Target Level
                      </span>
                      <select
                        value={goalTargetLevel}
                        onChange={(e) => setGoalTargetLevel(e.target.value as ProficiencyLevel)}
                        className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-body-sm text-on-surface"
                      >
                        <option value="BEGINNER">Beginner</option>
                        <option value="INTERMEDIATE">Intermediate</option>
                        <option value="ADVANCED">Advanced</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="font-label text-label-sm text-on-surface-variant">
                        Goal Description
                      </span>
                      <input
                        type="text"
                        value={goalDescription}
                        onChange={(e) => setGoalDescription(e.target.value)}
                        placeholder="e.g. Build accessible UI kit for winter hackathon"
                        className="rounded bg-surface-container border border-outline-variant px-2.5 py-2 text-body-sm text-on-surface"
                      />
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={submittingGoal}
                        className="px-3.5 py-1.5 rounded bg-primary text-on-primary font-label text-label-sm"
                      >
                        {submittingGoal ? 'Saving...' : 'Save Goal'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowAddGoal(false)}
                        className="px-3 py-1.5 rounded bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}

                {bundle.learningGoals.length === 0 ? (
                  <div className="p-4 rounded-lg bg-surface-container-low border border-outline-variant text-body-sm text-on-surface-variant">
                    No learning goals set yet. Add a target skill to guide your AI matches.
                  </div>
                ) : (
                  <div className="flex flex-col gap-3.5">
                    {bundle.learningGoals.map((goal) => (
                      <div
                        key={goal.id}
                        className="bg-surface-container-low border border-outline-variant rounded-lg p-4 flex flex-col gap-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-headline text-title-md text-on-surface">
                            {goal.skillName}
                          </h3>
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-full bg-secondary-container text-on-secondary-container font-label text-label-sm">
                              Target: {goal.targetLevel}
                            </span>
                            <button
                              type="button"
                              aria-label={`Delete goal ${goal.skillName}`}
                              onClick={() => handleRemoveGoal(goal.id)}
                              className="text-on-surface-variant hover:text-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                        </div>
                        {goal.description && (
                          <p className="font-body text-body-sm text-on-surface-variant">
                            {goal.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Portfolio Projects */}
            <section className="bg-surface-container border border-outline-variant rounded-lg p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    Portfolio Projects
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Showcase real builds with repository and demo URLs.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateProject}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Add Project</span>
                </button>
              </div>

              {showProjectForm && (
                <form
                  onSubmit={handleSaveProject}
                  className="p-4 rounded-lg bg-surface-container-low border border-electric-violet/40 grid grid-cols-1 md:grid-cols-2 gap-3"
                >
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">Project Title</span>
                    <input
                      type="text"
                      required
                      value={projTitle}
                      onChange={(e) => setProjTitle(e.target.value)}
                      placeholder="CampusGrid Telemetry"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">
                      Technologies (comma-separated)
                    </span>
                    <input
                      type="text"
                      value={projTech}
                      onChange={(e) => setProjTech(e.target.value)}
                      placeholder="React, TypeScript, FastAPI"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1 md:col-span-2">
                    <span className="font-label text-label-sm text-on-surface">Description</span>
                    <textarea
                      rows={2}
                      required
                      value={projDesc}
                      onChange={(e) => setProjDesc(e.target.value)}
                      placeholder="Describe what you built and your technical contribution..."
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">
                      Repository URL (optional)
                    </span>
                    <input
                      type="url"
                      value={projRepoUrl}
                      onChange={(e) => setProjRepoUrl(e.target.value)}
                      placeholder="https://github.com/username/repo"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">
                      Live Demo URL (optional)
                    </span>
                    <input
                      type="url"
                      value={projUrl}
                      onChange={(e) => setProjUrl(e.target.value)}
                      placeholder="https://demo.example.com"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <div className="md:col-span-2 flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={submittingProject}
                      className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-sm"
                    >
                      {submittingProject
                        ? 'Saving...'
                        : editingProjectId
                          ? 'Update Project'
                          : 'Save Project'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowProjectForm(false)}
                      className="px-3.5 py-2 rounded bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {bundle.projects.length === 0 ? (
                <div className="p-6 rounded-lg bg-surface-container-low border border-outline-variant text-center text-body-sm text-on-surface-variant">
                  No portfolio projects added yet. Add your first project to share your work.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {bundle.projects.map((project) => (
                    <article
                      key={project.id}
                      className="bg-surface-container-low border border-outline-variant rounded-lg p-5 flex flex-col justify-between gap-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h3 className="font-headline text-title-lg text-on-surface">
                            {project.title}
                          </h3>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              aria-label={`Edit ${project.title}`}
                              onClick={() => openEditProject(project)}
                              className="text-on-surface-variant hover:text-cyan"
                            >
                              <span className="material-symbols-outlined text-[18px]">edit</span>
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${project.title}`}
                              onClick={() => handleDeleteProject(project.id)}
                              className="text-on-surface-variant hover:text-error"
                            >
                              <span className="material-symbols-outlined text-[18px]">delete</span>
                            </button>
                          </div>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant mb-3">
                          {project.description}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {project.technologies.map((tech) => (
                            <span
                              key={tech}
                              className="px-2 py-0.5 rounded bg-surface-container font-label text-label-sm text-on-surface-variant"
                            >
                              {tech}
                            </span>
                          ))}
                        </div>
                      </div>
                      <div className="pt-3 border-t border-outline-variant flex items-center justify-between gap-2 text-body-sm">
                        <span className="font-mono text-label-sm text-on-surface-variant">
                          Student Portfolio
                        </span>
                        <div className="flex items-center gap-3">
                          {project.repositoryUrl && (
                            <a
                              href={project.repositoryUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-label text-label-sm text-on-primary-container hover:underline"
                            >
                              Repository
                            </a>
                          )}
                          {project.projectUrl && (
                            <a
                              href={project.projectUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-label text-label-sm text-cyan hover:underline"
                            >
                              Live Demo
                            </a>
                          )}
                        </div>
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>

            {/* Achievements & Milestones */}
            <section className="bg-surface-container border border-outline-variant rounded-lg p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="font-headline text-title-lg text-on-surface">
                    Achievements &amp; Milestones
                  </h2>
                  <p className="font-body text-body-sm text-on-surface-variant">
                    Student-submitted certificates and awards are labeled Self-Reported until reviewed.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openCreateAchievement}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded bg-primary text-on-primary font-label text-label-sm hover:bg-electric-violet"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  <span>Add Achievement</span>
                </button>
              </div>

              {showAchievementForm && (
                <form
                  onSubmit={handleSaveAchievement}
                  className="p-4 rounded-lg bg-surface-container-low border border-cyan/40 grid grid-cols-1 md:grid-cols-2 gap-3"
                >
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">Title</span>
                    <input
                      type="text"
                      required
                      value={achTitle}
                      onChange={(e) => setAchTitle(e.target.value)}
                      placeholder="AWS Cloud Practitioner Certificate"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="font-label text-label-sm text-on-surface">Type</span>
                    <select
                      value={achType}
                      onChange={(e) => setAchType(e.target.value as AchievementType)}
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    >
                      <option value="HACKATHON">Hackathon</option>
                      <option value="CERTIFICATION">Certification</option>
                      <option value="COMPETITION">Competition</option>
                      <option value="PUBLICATION">Publication</option>
                      <option value="MILESTONE">Milestone</option>
                    </select>
                  </label>
                  <label className="flex flex-col gap-1 md:col-span-2">
                    <span className="font-label text-label-sm text-on-surface">Description</span>
                    <input
                      type="text"
                      required
                      value={achDesc}
                      onChange={(e) => setAchDesc(e.target.value)}
                      placeholder="Summary of achievement or credential details"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <label className="flex flex-col gap-1 md:col-span-2">
                    <span className="font-label text-label-sm text-on-surface">
                      Evidence / Credential URL (optional)
                    </span>
                    <input
                      type="url"
                      value={achEvidenceUrl}
                      onChange={(e) => setAchEvidenceUrl(e.target.value)}
                      placeholder="https://credentials.example.com/123"
                      className="rounded bg-surface-container border border-outline-variant px-3 py-2 text-body-sm text-on-surface"
                    />
                  </label>
                  <div className="md:col-span-2 flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={submittingAchievement}
                      className="px-4 py-2 rounded bg-secondary text-on-secondary font-label text-label-sm"
                    >
                      {submittingAchievement
                        ? 'Saving...'
                        : editingAchievementId
                          ? 'Update Achievement'
                          : 'Save Achievement'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowAchievementForm(false)}
                      className="px-3.5 py-2 rounded bg-surface-container border border-outline-variant text-on-surface-variant font-label text-label-sm"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}

              {bundle.achievements.length === 0 ? (
                <div className="p-6 rounded-lg bg-surface-container-low border border-outline-variant text-center text-body-sm text-on-surface-variant">
                  No achievements added yet.
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {bundle.achievements.map((ach) => (
                    <div
                      key={ach.id}
                      className="p-4 rounded bg-surface-container-low border border-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-headline text-title-md text-on-surface">{ach.title}</p>
                          <span className="px-2 py-0.5 rounded bg-primary-container text-on-primary-container font-mono text-[11px]">
                            {ach.achievementType}
                          </span>
                        </div>
                        <p className="font-body text-body-sm text-on-surface-variant mt-0.5">
                          {ach.description}
                        </p>
                        {ach.evidenceUrl && (
                          <a
                            href={ach.evidenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-block mt-1 font-label text-label-sm text-cyan hover:underline"
                          >
                            View Submitted Evidence
                          </a>
                        )}
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0">
                        <span className="px-2.5 py-0.5 rounded-full bg-surface-container-high text-on-surface-variant font-label text-label-sm">
                          {ach.verificationStatus === 'SELF_REPORTED'
                            ? 'Self-Reported'
                            : ach.verificationStatus}
                        </span>
                        <button
                          type="button"
                          aria-label={`Edit ${ach.title}`}
                          onClick={() => openEditAchievement(ach)}
                          className="text-on-surface-variant hover:text-cyan"
                        >
                          <span className="material-symbols-outlined text-[18px]">edit</span>
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${ach.title}`}
                          onClick={() => handleDeleteAchievement(ach.id)}
                          className="text-on-surface-variant hover:text-error"
                        >
                          <span className="material-symbols-outlined text-[18px]">delete</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {toast && (
        <div
          role="status"
          className={`fixed bottom-16 right-6 z-50 bg-surface-container rounded-lg px-4 py-3 flex items-center gap-2.5 border ${
            toast.type === 'error' ? 'border-error' : 'border-cyan'
          }`}
        >
          <span
            className={`material-symbols-outlined text-[18px] ${
              toast.type === 'error' ? 'text-error' : 'text-cyan'
            }`}
          >
            {toast.type === 'error' ? 'error' : 'check_circle'}
          </span>
          <span className="font-body text-body-sm text-on-surface">{toast.message}</span>
        </div>
      )}
    </StudentShell>
  );
};
