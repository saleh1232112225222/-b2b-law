import { createRouter, createWebHashHistory } from 'vue-router'
import { isSuperAdmin } from '../../../admin/middleware/adminGuard'

const routes = [
  { path: '/maintenance', name: 'Maintenance', component: () => import('../views/MaintenanceView.vue') },
  { path: '/login', name: 'Login', component: () => import('../views/Login.vue') },
  { path: '/register', name: 'Register', component: () => import('../views/Register.vue') },
  {
    path: '/force-password-change',
    name: 'ForcePasswordChange',
    component: () => import('../views/ForcePasswordChange.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/dev-console',
    name: 'DevConsole',
    component: () => import('../views/DevConsole.vue'),
    meta: { requiresAuth: true, requiresSuperAdmin: true }
  },
  {
    path: '/lock',
    name: 'LockScreen',
    component: () => import('../views/LockScreen.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/vault-setup',
    name: 'OfficeVaultSetup',
    component: () => import('../views/OfficeVaultSetup.vue'),
    meta: { requiresAuth: true }
  },
  { path: '/', redirect: '/dashboard' },
  {
    path: '/dashboard',
    name: 'Dashboard',
    component: () => import('../views/Dashboard.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/briefing',
    name: 'Briefing',
    component: () => import('../views/BriefingDashboard.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/session-room',
    name: 'SessionRoom',
    component: () => import('../views/SessionRoom.vue'),
    meta: { requiresAuth: true, permissions: ['view_sessions'] }
  },
  {
    path: '/clients',
    name: 'Clients',
    component: () => import('../views/Clients.vue'),
    meta: { requiresAuth: true, permissions: ['view_clients'] }
  },
  {
    path: '/defendants',
    name: 'Defendants',
    component: () => import('../views/Defendants.vue'),
    meta: { requiresAuth: true, permissions: ['view_defendants'] }
  },
  {
    path: '/clients/:id',
    name: 'ClientProfile',
    component: () => import('../views/ClientProfile.vue'),
    props: true,
    meta: { requiresAuth: true, permissions: ['view_clients'] }
  },
  {
    path: '/poa',
    name: 'POA',
    component: () => import('../views/POA.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/cases',
    name: 'Cases',
    component: () => import('../views/Cases.vue'),
    meta: { requiresAuth: true, permissions: ['view_cases'] }
  },
  {
    path: '/cases/:id',
    name: 'CaseDetails',
    component: () => import('../views/CaseDetails.vue'),
    props: true,
    meta: { requiresAuth: true, permissions: ['view_cases'] }
  },
  {
    path: '/sessions',
    name: 'Sessions',
    component: () => import('../views/Sessions.vue'),
    meta: { requiresAuth: true, permissions: ['view_sessions'] }
  },
  {
    path: '/tasks',
    name: 'Tasks',
    component: () => import('../views/Tasks.vue'),
    meta: { requiresAuth: true, permissions: ['view_tasks'] }
  },
  {
    path: '/documents',
    name: 'Documents',
    component: () => import('../views/Documents.vue'),
    meta: { requiresAuth: true, permissions: ['view_documents'] }
  },
  {
    path: '/drafting',
    name: 'Drafting',
    component: () => import('../views/Drafting.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/memoranda',
    name: 'Memoranda',
    component: () => import('../views/Memoranda.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/experts',
    name: 'Experts',
    component: () => import('../views/Experts.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/finance',
    name: 'Finance',
    component: () => import('../views/Finance.vue'),
    meta: { requiresAuth: true, permissions: ['view_finances'] }
  },
  {
    path: '/contracts',
    name: 'Contracts',
    component: () => import('../views/Contracts.vue'),
    meta: { requiresAuth: true, permissions: ['view_contracts'] }
  },
  {
    path: '/enforcement',
    name: 'Enforcement',
    component: () => import('../views/Enforcement.vue'),
    meta: { requiresAuth: true, permissions: ['view_enforcement'] }
  },
  {
    path: '/communications',
    name: 'Communications',
    component: () => import('../views/Communications.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/legal-services',
    name: 'LegalServices',
    component: () => import('../views/LegalServices.vue'),
    meta: { requiresAuth: true, permissions: ['view_legal_services'] }
  },
  {
    path: '/legal-engagements/:id',
    name: 'LegalEngagementDetails',
    component: () => import('../views/LegalEngagementDetails.vue'),
    props: true,
    meta: { requiresAuth: true, permissions: ['view_legal_services'] }
  },
  {
    path: '/firm',
    name: 'Firm',
    component: () => import('../views/Firm.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/employees',
    name: 'Employees',
    component: () => import('../views/Employees.vue'),
    meta: { requiresAuth: true, permissions: ['view_employees'] }
  },
  {
    path: '/hr/performance/:id',
    name: 'EmployeePerformance',
    component: () => import('../views/EmployeePerformance.vue'),
    meta: { requiresAuth: true, permissions: ['view_hr_performance'] }
  },
  {
    path: '/settings',
    name: 'Settings',
    component: () => import('../views/Settings.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/time-tracking',
    name: 'TimeTracking',
    component: () => import('../views/TimeTracking.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/subscription',
    name: 'Subscription',
    component: () => import('../views/SubscriptionPlans.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/admin/subscriptions',
    name: 'AdminSubscriptions',
    component: () => import('../../../admin/views/AdminSubscriptions.vue'),
    meta: { requiresAuth: true, permissions: ['manage_settings'] }
  },
  {
    path: '/admin/recycle-bin',
    name: 'AdminRecycleBin',
    component: () => import('../../../admin/views/AdminRecycleBin.vue'),
    meta: { requiresAuth: true, permissions: ['manage_settings'] }
  },
  {
    path: '/admin/subscriber/:userId',
    name: 'SubscriberDetail',
    component: () => import('../../../admin/views/SubscriberDetail.vue'),
    meta: { requiresAuth: true, permissions: ['manage_settings'] }
  },
  {
    path: '/admin/dashboard',
    name: 'AdminDashboard',
    component: () => import('../../../admin/views/AdminDashboard.vue'),
    meta: { requiresAuth: true, permissions: ['manage_settings'] }
  },
  {
    path: '/search',
    name: 'Search',
    component: () => import('../views/Search.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/archive',
    name: 'Archive',
    component: () => import('../views/Archive.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/activity-log',
    name: 'ActivityLog',
    component: () => import('../views/ActivityLog.vue'),
    meta: { requiresAuth: true, permissions: ['view_activity_logs'] }
  },
  {
    path: '/users',
    name: 'UsersManagement',
    component: () => import('../views/UsersManagement.vue'),
    meta: { requiresAuth: true, permissions: ['manage_users'] }
  },
  {
    path: '/reports',
    name: 'ReportsDashboard',
    component: () => import('../views/ReportsDashboard.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/case',
    name: 'CaseReport',
    component: () => import('../views/CaseReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/case-sessions',
    name: 'CaseSessionsReport',
    component: () => import('../views/CaseSessionsReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'], title: 'تقرير جلسات القضية' }
  },
  {
    path: '/reports/attendance-letter',
    name: 'AttendanceCertificateLetter',
    component: () => import('../views/AttendanceCertificateLetter.vue'),
    meta: {
      requiresAuth: true,
      permissions: ['export_reports'],
      title: 'خطاب طلب مشهد حضور الجلسات (المحكمة المتخصصة)'
    }
  },
  {
    path: '/reports/court-cases',
    name: 'CourtCasesReport',
    component: () => import('../views/CourtCasesReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/legal-services',
    name: 'LegalServicesReport',
    component: () => import('../views/LegalServicesReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/sessions',
    name: 'SessionsReport',
    component: () => import('../views/SessionsReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/finance',
    name: 'FinancialReport',
    component: () => import('../views/FinancialReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/user-activity',
    name: 'UserActivityReport',
    component: () => import('../views/UserActivityReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/evidence',
    name: 'EvidenceReport',
    component: () => import('../views/EvidenceReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/memoranda',
    name: 'MemorandaReport',
    component: () => import('../views/MemorandaReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/documents',
    name: 'DocumentsReport',
    component: () => import('../views/DocumentsReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/operations',
    name: 'OperationsReport',
    component: () => import('../views/OperationsReport.vue'),
    meta: { requiresAuth: true, permissions: ['manage_settings'] }
  },
  {
    path: '/reports/case-success',
    name: 'CaseSuccessReport',
    component: () => import('../views/CaseSuccessReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/users',
    name: 'UsersPermissionsReport',
    component: () => import('../views/UsersPermissionsReport.vue'),
    meta: { requiresAuth: true, permissions: ['manage_users'] }
  },
  {
    path: '/reports/detailed-inquiry',
    name: 'DetailedCaseInquiry',
    component: () => import('../views/DetailedCaseInquiry.vue'),
    meta: {
      requiresAuth: true,
      permissions: ['export_reports', 'view_cases'],
      permissionMode: 'any'
    }
  },
  {
    path: '/reports/judgments',
    name: 'JudgmentsReport',
    component: () => import('../views/JudgmentsReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/client-financial/:clientId?',
    name: 'ClientFinancialReport',
    component: () => import('../views/ClientFinancialReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/reports/partner-budget',
    name: 'PartnerBudgetReport',
    component: () => import('../views/PartnerBudgetReport.vue'),
    meta: { requiresAuth: true, permissions: ['export_reports'] }
  },
  {
    path: '/vault',
    name: 'FileVault',
    component: () => import('../views/FileVault.vue'),
    meta: { requiresAuth: true, permissions: ['view_files'] }
  },
  {
    path: '/forbidden',
    name: 'Forbidden',
    component: () => import('../views/Forbidden.vue'),
    meta: { requiresAuth: true }
  },
  {
    path: '/profile',
    name: 'Profile',
    component: () => import('../views/Profile.vue'),
    meta: { requiresAuth: true }
  }
]

const router = createRouter({
  history: createWebHashHistory(),
  routes
})

router.beforeEach(async (to) => {
  const isAppPubliclyEnabled = import.meta.env.VITE_PUBLIC_APP_ENABLED !== 'false'
  const isLoggedIn = localStorage.getItem('web_isLoggedIn') === 'true'

  // If public portal is temporarily disabled, redirect unauthenticated public visitors to maintenance (except login)
  if (!isAppPubliclyEnabled && !isLoggedIn) {
    if (to.path !== '/maintenance' && to.path !== '/login') {
      return '/maintenance'
    }
  }
  if (to.meta.requiresAuth && !isLoggedIn) {
    return '/login'
  }

  // Parse session ONCE for all checks
  let session: any = null
  if (to.meta.requiresAuth && isLoggedIn) {
    try {
      const raw = localStorage.getItem('web_currentUserSession')
      if (raw) session = JSON.parse(raw)
    } catch {}
  }

  // Force password change guard — block all navigation except the force-password-change page
  if (session?.mustChangePassword && to.path !== '/force-password-change') {
    return '/force-password-change'
  }

  // Subscription status check (web mode)
  if (session && typeof __IS_WEB__ !== 'undefined' && __IS_WEB__) {
    if (
      session.trialExpired &&
      session.subscriptionStatus !== 'active' &&
      session.subscriptionStatus !== 'lifetime'
    ) {
      sessionStorage.setItem('app_readonly', 'true')
    } else {
      sessionStorage.removeItem('app_readonly')
    }
  }

  // SuperAdmin Routes Guard
  if ((to.meta as any).requiresSuperAdmin) {
    if (!session || !isSuperAdmin(session)) {
      return '/forbidden'
    }
  }

  // Admin Routes Guard
  if (to.path.startsWith('/admin')) {
    if (!session || !isSuperAdmin(session)) {
      return '/dashboard'
    }
  }

  // Permission check
  const requiredPermissions = (
    (to.meta as any).permissions
      ? (to.meta as any).permissions
      : (to.meta as any).permission
        ? [(to.meta as any).permission]
        : []
  ) as string[]

  if (to.meta.requiresAuth && requiredPermissions.length > 0) {
    if (!session) {
      try {
        session = await (window as any)?.api?.auth?.getSession?.()
        if (session) {
          localStorage.setItem('web_currentUserSession', JSON.stringify(session))
          localStorage.setItem(
            'web_currentUser',
            JSON.stringify({ username: session.username, roleKey: session.roleKey })
          )
          window.dispatchEvent(new Event('auth-changed'))
        }
      } catch {}
    }

    const can = (k: string) =>
      Boolean(session) &&
      (session.roleKey === 'admin' ||
        (Array.isArray(session.permissions) && session.permissions.includes(k)))

    const ok =
      (to.meta as any).permissionMode === 'any'
        ? requiredPermissions.some(can)
        : requiredPermissions.every(can)
    if (!ok) return '/forbidden'
  }

  return true
})

export default router
