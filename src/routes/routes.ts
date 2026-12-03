export interface StitchRouteDef {
  id: string;
  path: string;
  title: string;
  category: string;
  legacyPaths: string[];
}

export const STITCH_ROUTES: StitchRouteDef[] = [
  // Public & Authentication
  {
    id: 'skillforge_ai_public_landing_page',
    path: '/',
    title: 'Public Landing Page',
    category: 'Public & Auth',
    legacyPaths: ['../landing-page/PublicLandingPage.html', 'PublicLandingPage.html'],
  },
  {
    id: 'skillforge_ai_student_login',
    path: '/login',
    title: 'Student Login',
    category: 'Public & Auth',
    legacyPaths: ['../student-login/StudentLogin.html', 'StudentLogin.html'],
  },
  {
    id: 'skillforge_ai_student_registration',
    path: '/register',
    title: 'Student Registration',
    category: 'Public & Auth',
    legacyPaths: ['../student-register/StudentRegistration.html', 'StudentRegistration.html'],
  },

  // Student Core, Networking & Messaging
  {
    id: 'skillforge_ai_student_dashboard',
    path: '/student/dashboard',
    title: 'Student Dashboard',
    category: 'Student Core',
    legacyPaths: ['../student-dashboard/StudentDashboard.html', 'StudentDashboard.html'],
  },
  {
    id: 'skillforge_ai_student_profile',
    path: '/student/profile',
    title: 'Student Profile',
    category: 'Student Core',
    legacyPaths: ['../student-profile/StudentProfile.html', 'StudentProfile.html'],
  },
  {
    id: 'skillforge_ai_explore_students',
    path: '/explore-students',
    title: 'Explore Students',
    category: 'Student Core',
    legacyPaths: ['../explore-students/ExploreStudents.html', 'ExploreStudents.html'],
  },
  {
    id: 'skillforge_ai_connections',
    path: '/connections',
    title: 'Connections',
    category: 'Student Core',
    legacyPaths: ['../connections/Connections.html', 'Connections.html'],
  },
  {
    id: 'skillforge_ai_mentorship',
    path: '/mentorship',
    title: 'Mentorship Network',
    category: 'Student Core',
    legacyPaths: ['../mentorship/Mentorship.html', 'Mentorship.html'],
  },
  {
    id: 'skillforge_ai_safeconnect_messaging',
    path: '/messaging',
    title: 'SafeConnect Messaging',
    category: 'Student Core',
    legacyPaths: ['../messaging/SafeMessaging.html', 'SafeMessaging.html'],
  },

  // AI Matching & Skill Exchange
  {
    id: 'skillforge_ai_ai_skill_matching',
    path: '/ai-matching',
    title: 'AI Skill Matching',
    category: 'AI Matching & Exchange',
    legacyPaths: ['../ai-matching/AISkillMatching.html', 'AISkillMatching.html'],
  },
  {
    id: 'skillforge_ai_skill_exchange',
    path: '/skill-exchange',
    title: 'Skill Exchange',
    category: 'AI Matching & Exchange',
    legacyPaths: ['../skill-exchange/SkillExchange.html', 'SkillExchange.html'],
  },

  // TeamForge & Collaboration
  {
    id: 'skillforge_ai_teamforge_overview',
    path: '/teamforge',
    title: 'TeamForge Overview',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TeamForgeOverview.html', 'TeamForgeOverview.html'],
  },
  {
    id: 'skillforge_ai_create_new_team',
    path: '/teamforge/create',
    title: 'Create New Team',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/CreateNewTeam.html', 'CreateNewTeam.html'],
  },
  {
    id: 'skillforge_ai_select_team_members',
    path: '/teamforge/select-members',
    title: 'Select Team Members',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/SelectTeamMembers.html', 'SelectTeamMembers.html'],
  },
  {
    id: 'skillforge_ai_team_invitations',
    path: '/teamforge/invitations',
    title: 'Team Invitations',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TeamInvitations.html', 'TeamInvitations.html'],
  },
  {
    id: 'skillforge_ai_team_workspace_overview',
    path: '/teamforge/workspace',
    title: 'Team Workspace Overview',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TeamWorkspaceOverview.html', 'TeamWorkspaceOverview.html'],
  },
  {
    id: 'skillforge_ai_team_activity',
    path: '/teamforge/activity',
    title: 'Team Activity',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TeamActivity.html', 'TeamActivity.html'],
  },
  {
    id: 'skillforge_ai_team_chat',
    path: '/teamforge/chat',
    title: 'Team Chat',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TeamChat.html', 'TeamChat.html'],
  },
  {
    id: 'skillforge_ai_task_management',
    path: '/teamforge/tasks',
    title: 'Task Management',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TaskManagement.html', 'TaskManagement.html'],
  },
  {
    id: 'skillforge_ai_task_details_submission',
    path: '/teamforge/tasks/details',
    title: 'Task Details & Submission',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TaskDetails.html', 'TaskDetails.html'],
  },
  {
    id: 'skillforge_ai_shared_resources',
    path: '/teamforge/resources',
    title: 'Shared Resources',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/SharedResources.html', 'SharedResources.html'],
  },
  {
    id: 'skillforge_ai_team_settings',
    path: '/teamforge/settings',
    title: 'Team Settings',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/TeamSettings.html', 'TeamSettings.html'],
  },
  {
    id: 'skillforge_ai_leadership_assessment',
    path: '/teamforge/leadership-assessment',
    title: 'Leadership Candidate Assessment',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/LeadershipAssessment.html', 'LeadershipAssessment.html'],
  },
  {
    id: 'skillforge_ai_project_completion_publishing',
    path: '/teamforge/project-completion',
    title: 'Project Completion & Publishing',
    category: 'TeamForge',
    legacyPaths: ['../teamforge/ProjectCompletion.html', 'ProjectCompletion.html'],
  },

  // Project Hub
  {
    id: 'skillforge_ai_project_hub',
    path: '/projects',
    title: 'Project Hub',
    category: 'Project Hub',
    legacyPaths: ['../project-hub/ProjectHubLanding.html', 'ProjectHubLanding.html'],
  },
  {
    id: 'skillforge_ai_project_search_filters',
    path: '/projects/search',
    title: 'Project Search & Filters',
    category: 'Project Hub',
    legacyPaths: ['../project-hub/ProjectSearch.html', 'ProjectSearch.html'],
  },
  {
    id: 'skillforge_ai_project_details',
    path: '/projects/details',
    title: 'Project Details',
    category: 'Project Hub',
    legacyPaths: ['../project-hub/ProjectDetails.html', 'ProjectDetails.html'],
  },
  {
    id: 'skillforge_ai_team_contributor_details',
    path: '/projects/contributors',
    title: 'Team Contributor Details',
    category: 'Project Hub',
    legacyPaths: ['../project-hub/TeamContributorDetails.html', 'TeamContributorDetails.html'],
  },
  {
    id: 'skillforge_ai_publish_project_form',
    path: '/projects/publish',
    title: 'Publish Project Form',
    category: 'Project Hub',
    legacyPaths: ['../project-hub/PublishProjectForm.html', 'PublishProjectForm.html'],
  },
  {
    id: 'skillforge_ai_project_preview',
    path: '/projects/preview',
    title: 'Project Preview',
    category: 'Project Hub',
    legacyPaths: ['../project-hub/ProjectPreview.html', 'ProjectPreview.html'],
  },

  // Proof-of-Work & Portfolio
  {
    id: 'skillforge_ai_proof_of_work_dashboard',
    path: '/proof-of-work',
    title: 'Proof-of-Work Dashboard',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/ProofOfWorkDashboard.html', 'ProofOfWorkDashboard.html'],
  },
  {
    id: 'skillforge_ai_evidence_submission',
    path: '/proof-of-work/submit',
    title: 'Evidence Submission',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/EvidenceSubmission.html', 'EvidenceSubmission.html'],
  },
  {
    id: 'skillforge_ai_evidence_details_status',
    path: '/proof-of-work/evidence',
    title: 'Evidence Details & Status',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/EvidenceDetails.html', 'EvidenceDetails.html'],
  },
  {
    id: 'skillforge_ai_peer_mentor_review',
    path: '/proof-of-work/review',
    title: 'Peer & Mentor Review',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/PeerMentorReview.html', 'PeerMentorReview.html'],
  },
  {
    id: 'skillforge_ai_contribution_timeline',
    path: '/proof-of-work/timeline',
    title: 'Contribution Timeline',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/ContributionTimeline.html', 'ContributionTimeline.html'],
  },
  {
    id: 'skillforge_ai_individual_contribution_profile',
    path: '/proof-of-work/profile',
    title: 'Individual Contribution Profile',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/ContributionProfile.html', 'ContributionProfile.html'],
  },
  {
    id: 'skillforge_ai_portfolio_privacy_settings',
    path: '/proof-of-work/privacy',
    title: 'Portfolio Privacy Settings',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/PortfolioPrivacy.html', 'PortfolioPrivacy.html'],
  },
  {
    id: 'skillforge_ai_shareable_student_portfolio',
    path: '/portfolio',
    title: 'Shareable Student Portfolio',
    category: 'Proof-of-Work',
    legacyPaths: ['../proof-of-work/ShareablePortfolio.html', 'ShareablePortfolio.html'],
  },

  // Resource Library & AI Safety Scanner
  {
    id: 'skillforge_ai_resource_library',
    path: '/resources',
    title: 'Resource Library',
    category: 'Resource Library & Safety',
    legacyPaths: ['../resource-library/ResourceLibraryDashboard.html', 'ResourceLibraryDashboard.html'],
  },
  {
    id: 'skillforge_ai_resource_search_categories',
    path: '/resources/search',
    title: 'Resource Search & Categories',
    category: 'Resource Library & Safety',
    legacyPaths: ['../resource-library/ResourceSearch.html', 'ResourceSearch.html'],
  },
  {
    id: 'skillforge_ai_resource_details',
    path: '/resources/details',
    title: 'Resource Details',
    category: 'Resource Library & Safety',
    legacyPaths: ['../resource-library/ResourceDetails.html', 'ResourceDetails.html'],
  },
  {
    id: 'skillforge_ai_upload_resource',
    path: '/resources/upload',
    title: 'Upload Resource',
    category: 'Resource Library & Safety',
    legacyPaths: ['../resource-library/UploadResource.html', 'UploadResource.html'],
  },
  {
    id: 'skillforge_ai_my_uploaded_resources',
    path: '/resources/my-uploads',
    title: 'My Uploaded Resources',
    category: 'Resource Library & Safety',
    legacyPaths: ['../resource-library/MyUploadedResources.html', 'MyUploadedResources.html'],
  },
  {
    id: 'skillforge_ai_saved_resources',
    path: '/resources/saved',
    title: 'Saved Resources',
    category: 'Resource Library & Safety',
    legacyPaths: ['../resource-library/SavedResources.html', 'SavedResources.html'],
  },
  {
    id: 'skillforge_ai_ai_safety_scanner',
    path: '/safety-scanner',
    title: 'AI Safety Scanner',
    category: 'Resource Library & Safety',
    legacyPaths: ['../safety-scanner/SafetyScannerDashboard.html', 'SafetyScannerDashboard.html'],
  },
  {
    id: 'skillforge_ai_scanning_results',
    path: '/safety-scanner/results',
    title: 'Scanning Results',
    category: 'Resource Library & Safety',
    legacyPaths: ['../safety-scanner/ScanningResults.html', 'ScanningResults.html'],
  },
  {
    id: 'skillforge_ai_resource_moderation_1',
    path: '/safety-scanner/moderation',
    title: 'Resource Moderation Dashboard',
    category: 'Resource Library & Safety',
    legacyPaths: ['../safety-scanner/ResourceModerationDashboard.html', 'ResourceModerationDashboard.html'],
  },

  // Events & Registrations (Student)
  {
    id: 'skillforge_ai_student_events_hub',
    path: '/events',
    title: 'Student Events Hub',
    category: 'Events & Registrations',
    legacyPaths: ['../events/EventsHub.html', 'EventsHub.html'],
  },
  {
    id: 'skillforge_ai_event_search_filters',
    path: '/events/search',
    title: 'Event Search & Filters',
    category: 'Events & Registrations',
    legacyPaths: ['../events/EventSearch.html', 'EventSearch.html'],
  },
  {
    id: 'skillforge_ai_event_details',
    path: '/events/details',
    title: 'Event Details',
    category: 'Events & Registrations',
    legacyPaths: ['../events/EventDetails.html', 'EventDetails.html'],
  },
  {
    id: 'skillforge_ai_individual_registration',
    path: '/events/register/individual',
    title: 'Individual Registration',
    category: 'Events & Registrations',
    legacyPaths: ['../events/IndividualRegistration.html', 'IndividualRegistration.html'],
  },
  {
    id: 'skillforge_ai_team_registration',
    path: '/events/register/team',
    title: 'Team Registration',
    category: 'Events & Registrations',
    legacyPaths: ['../events/TeamRegistration.html', 'TeamRegistration.html'],
  },
  {
    id: 'skillforge_ai_team_member_confirmation',
    path: '/events/register/confirm',
    title: 'Team Member Confirmation',
    category: 'Events & Registrations',
    legacyPaths: ['../events/MemberConfirmation.html', 'MemberConfirmation.html'],
  },
  {
    id: 'skillforge_ai_registration_success',
    path: '/events/register/success',
    title: 'Registration Success',
    category: 'Events & Registrations',
    legacyPaths: ['../events/RegistrationSuccess.html', 'RegistrationSuccess.html'],
  },
  {
    id: 'skillforge_ai_my_registrations',
    path: '/events/my-registrations',
    title: 'My Registrations',
    category: 'Events & Registrations',
    legacyPaths: ['../events/MyRegistrations.html', 'MyRegistrations.html'],
  },
  {
    id: 'skillforge_ai_team_registration_status',
    path: '/events/team-status',
    title: 'Team Registration Status',
    category: 'Events & Registrations',
    legacyPaths: ['../events/TeamRegistrationStatus.html', 'TeamRegistrationStatus.html'],
  },

  // Broadcasts & Notifications
  {
    id: 'skillforge_ai_broadcast_announcements',
    path: '/broadcasts',
    title: 'Broadcast Announcements',
    category: 'Broadcasts & Notifications',
    legacyPaths: ['../broadcast/AnnouncementFeed.html', 'AnnouncementFeed.html'],
  },
  {
    id: 'skillforge_ai_announcement_details',
    path: '/broadcasts/details',
    title: 'Announcement Details',
    category: 'Broadcasts & Notifications',
    legacyPaths: ['../broadcast/AnnouncementDetails.html', 'AnnouncementDetails.html'],
  },
  {
    id: 'skillforge_ai_notification_center',
    path: '/notifications',
    title: 'Notification Center',
    category: 'Broadcasts & Notifications',
    legacyPaths: ['../broadcast/NotificationCenter.html', 'NotificationCenter.html'],
  },
  {
    id: 'skillforge_ai_admin_broadcast_management',
    path: '/admin/broadcasts',
    title: 'Admin Broadcast Management',
    category: 'Broadcasts & Notifications',
    legacyPaths: ['../broadcast/AdminBroadcastManagement.html', 'AdminBroadcastManagement.html'],
  },
  {
    id: 'skillforge_ai_create_announcement',
    path: '/admin/broadcasts/create',
    title: 'Create Announcement',
    category: 'Broadcasts & Notifications',
    legacyPaths: ['../broadcast/CreateAnnouncement.html', 'CreateAnnouncement.html'],
  },
  {
    id: 'skillforge_ai_edit_schedule_announcement',
    path: '/admin/broadcasts/edit',
    title: 'Edit & Schedule Announcement',
    category: 'Broadcasts & Notifications',
    legacyPaths: ['../broadcast/EditScheduleAnnouncement.html', 'EditScheduleAnnouncement.html'],
  },

  // Admin Events & Participants
  {
    id: 'skillforge_ai_admin_events_dashboard',
    path: '/admin/events-dashboard',
    title: 'Admin Events Dashboard',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/AdminEventsDashboard.html', 'AdminEventsDashboard.html'],
  },
  {
    id: 'skillforge_ai_create_event',
    path: '/admin/events/create',
    title: 'Create Event',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/CreateEvent.html', 'CreateEvent.html'],
  },
  {
    id: 'skillforge_ai_edit_event',
    path: '/admin/events/edit',
    title: 'Edit Event',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/EditEvent.html', 'EditEvent.html'],
  },
  {
    id: 'skillforge_ai_registration_management',
    path: '/admin/registrations',
    title: 'Registration Management',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/RegistrationManagement.html', 'RegistrationManagement.html'],
  },
  {
    id: 'skillforge_ai_participant_list',
    path: '/admin/participants/list',
    title: 'Participant List',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/ParticipantList.html', 'ParticipantList.html'],
  },
  {
    id: 'skillforge_ai_participant_details',
    path: '/admin/participants/details',
    title: 'Participant Details',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/ParticipantDetails.html', 'ParticipantDetails.html'],
  },
  {
    id: 'skillforge_ai_export_participants',
    path: '/admin/participants/export',
    title: 'Export Participants',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/ExportParticipants.html', 'ExportParticipants.html'],
  },
  {
    id: 'skillforge_ai_export_preview',
    path: '/admin/participants/export-preview',
    title: 'Export Preview',
    category: 'Admin Events & Exports',
    legacyPaths: ['ExportPreview.html'],
  },
  {
    id: 'skillforge_ai_export_success',
    path: '/admin/participants/export-success',
    title: 'Export Success',
    category: 'Admin Events & Exports',
    legacyPaths: ['../admin-events/ExportSuccess.html', 'ExportSuccess.html'],
  },

  // Admin Command Center, Moderation, Analytics & Exports
  {
    id: 'skillforge_ai_admin_dashboard',
    path: '/admin/dashboard',
    title: 'Admin Dashboard',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-dashboard/AdminDashboard.html', 'AdminDashboard.html'],
  },
  {
    id: 'skillforge_ai_admin_command_center_overview',
    path: '/admin/overview',
    title: 'Admin Command Center Overview',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/AdminOverview.html', 'AdminOverview.html'],
  },
  {
    id: 'skillforge_ai_student_management',
    path: '/admin/students',
    title: 'Student Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/StudentManagement.html', 'StudentManagement.html'],
  },
  {
    id: 'skillforge_ai_student_profile_administration',
    path: '/admin/students/profile',
    title: 'Student Profile Administration',
    category: 'Admin Command Center',
    legacyPaths: ['StudentProfileAdmin.html'],
  },
  {
    id: 'skillforge_ai_team_management',
    path: '/admin/teams',
    title: 'Team Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/TeamManagement.html', 'TeamManagement.html'],
  },
  {
    id: 'skillforge_ai_project_management',
    path: '/admin/projects',
    title: 'Project Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/ProjectManagement.html', 'ProjectManagement.html'],
  },
  {
    id: 'skillforge_ai_events_management',
    path: '/admin/events',
    title: 'Events Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/EventsManagement.html', 'EventsManagement.html'],
  },
  {
    id: 'skillforge_ai_participant_management',
    path: '/admin/participants',
    title: 'Participant Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/ParticipantManagement.html', 'ParticipantManagement.html'],
  },
  {
    id: 'skillforge_ai_resource_management',
    path: '/admin/resources',
    title: 'Resource Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/ResourceManagement.html', 'ResourceManagement.html'],
  },
  {
    id: 'skillforge_ai_resource_moderation_2',
    path: '/admin/moderation',
    title: 'Resource Moderation',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/ResourceModeration.html', 'ResourceModeration.html'],
  },
  {
    id: 'skillforge_ai_announcement_management',
    path: '/admin/announcements',
    title: 'Announcement Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/AnnouncementManagement.html', 'AnnouncementManagement.html'],
  },
  {
    id: 'skillforge_ai_role_permission_management',
    path: '/admin/roles',
    title: 'Role & Permission Management',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/RolePermissionManagement.html', 'RolePermissionManagement.html'],
  },
  {
    id: 'skillforge_ai_permission_matrix',
    path: '/admin/permissions',
    title: 'Permission Matrix',
    category: 'Admin Command Center',
    legacyPaths: ['PermissionMatrix.html'],
  },
  {
    id: 'skillforge_ai_platform_analytics',
    path: '/admin/analytics',
    title: 'Platform Analytics',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/PlatformAnalytics.html', 'PlatformAnalytics.html'],
  },
  {
    id: 'skillforge_ai_skill_reports',
    path: '/admin/reports/skills',
    title: 'Skill Reports',
    category: 'Admin Command Center',
    legacyPaths: ['SkillReports.html'],
  },
  {
    id: 'skillforge_ai_project_reports',
    path: '/admin/reports/projects',
    title: 'Project Reports',
    category: 'Admin Command Center',
    legacyPaths: ['ProjectReports.html'],
  },
  {
    id: 'skillforge_ai_event_reports',
    path: '/admin/reports/events',
    title: 'Event Reports',
    category: 'Admin Command Center',
    legacyPaths: ['EventReports.html'],
  },
  {
    id: 'skillforge_ai_student_reports',
    path: '/admin/reports/students',
    title: 'Student Reports',
    category: 'Admin Command Center',
    legacyPaths: ['StudentReports.html'],
  },
  {
    id: 'skillforge_ai_export_center',
    path: '/admin/exports',
    title: 'Export Center',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/ExportCenter.html', 'ExportCenter.html'],
  },
  {
    id: 'skillforge_ai_admin_export_preview',
    path: '/admin/exports/preview',
    title: 'Admin Export Preview',
    category: 'Admin Command Center',
    legacyPaths: ['AdminExportPreview.html'],
  },
  {
    id: 'skillforge_ai_platform_settings',
    path: '/admin/settings',
    title: 'Platform Settings',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/PlatformSettings.html', 'PlatformSettings.html'],
  },
  {
    id: 'skillforge_ai_admin_audit_logs',
    path: '/admin/audit-logs',
    title: 'Audit Logs',
    category: 'Admin Command Center',
    legacyPaths: ['../admin-control/AuditLogs.html', 'AuditLogs.html'],
  },
];

export const MISSING_SCREENS = [
  { path: '/forgot-password', title: 'Forgot Password / Reset Flow', reason: 'Not exported in Stitch project' },
  { path: '/admin/login', title: 'Admin / Mentor Login', reason: 'Only Student Login was exported' },
  { path: '/student/settings', title: 'Student Account Settings', reason: 'Only Portfolio Privacy & Admin Platform Settings were exported' },
  { path: '/terms', title: 'Terms of Service', reason: 'Not exported in Stitch project' },
  { path: '/privacy', title: 'Privacy Policy', reason: 'Not exported in Stitch project' },
];

const legacyLookup = new Map<string, string>();
for (const route of STITCH_ROUTES) {
  for (const legacy of route.legacyPaths) {
    legacyLookup.set(legacy, route.path);
  }
}

export function resolveLegacyHref(href: string): string | null {
  if (!href) return null;
  const [cleanPath, hash] = href.split('#');
  if (!cleanPath) return null;
  const matched = legacyLookup.get(cleanPath);
  if (!matched) return null;
  return hash ? `${matched}#${hash}` : matched;
}
