import { createRouter, createWebHistory, type RouteLocationNormalized, type RouterScrollBehavior } from 'vue-router'
import { useAuthStore } from '@/stores/useAuthStore'
import { useCapabilityStore } from '@/stores/useCapabilityStore'
import LoginView from '@/views/LoginView.vue'
import { getSafePostLoginTarget } from './authRedirect'

/**
 * Back and forward restore the old position. An anchor (/privacy#cookies)
 * scrolls into view natively, so the target's scroll-margin clears the sticky
 * site header. A new public site page opens at the top. Other navigation keeps
 * the scroll position, as before.
 */
const scrollBehavior: RouterScrollBehavior = (to, from, savedPosition) => {
  if (savedPosition) return savedPosition
  if (to.hash) {
    document.getElementById(decodeURIComponent(to.hash.slice(1)))?.scrollIntoView()
    return false
  }
  if (to.meta.themeAuto && to.path !== from.path) return { top: 0 }
  return false
}

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior,
  routes: [
    {
      path: '/',
      name: 'landing',
      component: () => import('@/views/LandingView.vue'),
      meta: { requiresAuth: false, themeAuto: true, title: 'nav.home', description: 'nav.subtitle' }
    },
    {
      path: '/privacy',
      name: 'privacy',
      component: () => import('@/views/legal/PrivacyView.vue'),
      meta: { requiresAuth: false, themeAuto: true, title: 'legal.privacy.title', description: 'legal.privacy.description' }
    },
    {
      path: '/terms',
      name: 'terms',
      component: () => import('@/views/legal/TermsView.vue'),
      meta: { requiresAuth: false, themeAuto: true, title: 'legal.terms.title', description: 'legal.terms.description' }
    },
    {
      path: '/accessibility',
      name: 'accessibility',
      component: () => import('@/views/legal/AccessibilityView.vue'),
      meta: { requiresAuth: false, themeAuto: true, title: 'legal.accessibility.title', description: 'legal.accessibility.description' }
    },
    {
      path: '/login',
      name: 'login',
      component: LoginView,
      meta: { themeAuto: true, title: 'nav.login', description: 'nav.subtitle' }
    },
    {
      path: '/account-disabled',
      name: 'account-disabled',
      component: () => import('@/views/AccountDisabledView.vue'),
      meta: { title: 'auth.account_disabled_title', description: 'nav.subtitle' }
    },
    {
      path: '/oauth/consent',
      name: 'oauth-consent',
      component: () => import('@/views/OutboundOAuthConsentView.vue'),
      meta: { requiresAuth: true, title: 'oauthServer.consent_title' }
    },
    {
      path: '/account-pending',
      name: 'account-pending',
      component: () => import('@/views/AccountPendingView.vue'),
      meta: { requiresAuth: true, title: 'auth.account_pending_title', description: 'nav.subtitle' }
    },
    {
      path: '/forgot-password',
      name: 'forgot-password',
      component: () => import('@/views/ForgotPasswordView.vue'),
      meta: { title: 'auth.forgot_title', description: 'nav.subtitle' }
    },
    {
      path: '/auth/set-password',
      name: 'set-password',
      component: () => import('@/views/SetPasswordView.vue'),
      meta: { requiresAuth: true, title: 'auth.set_password_title', description: 'nav.subtitle' }
    },
    {
      path: '/dashboard',
      component: () => import('@/layouts/MainLayout.vue'),
      meta: { requiresAuth: true },
      children: [
        {
          path: '',
          name: 'dashboard',
          component: () => import('@/views/HomeView.vue'),
          meta: { capability: 'teaching.dashboard.access', title: 'nav.dashboard', description: 'nav.description.dashboard' }
        },
        {
          path: 'student/:id',
          name: 'student-profile',
          component: () => import('@/views/StudentProfileView.vue'),
          meta: { title: 'nav.student_profile', description: 'nav.description.students' }
        },
        {
          path: 'courses',
          name: 'courses',
          component: () => import('@/views/CourseManagementView.vue'),
          meta: { capability: 'teaching.courses.access', title: 'nav.courses', description: 'nav.description.courses' }
        },
        {
          path: 'students',
          name: 'students',
          component: () => import('@/views/StudentManagementView.vue'),
          meta: { capability: 'teaching.students.access', title: 'nav.students', description: 'nav.description.students' }
        },
        {
          path: 'classrooms',
          name: 'classrooms',
          component: () => import('@/views/ClassroomManagementView.vue'),
          meta: { capability: 'teaching.classrooms.access', title: 'nav.classrooms', description: 'nav.description.classrooms' }
        },
        {
          path: 'classrooms/session/:id',
          name: 'session-details',
          component: () => import('@/views/SessionDetailsView.vue'),
          meta: { title: 'nav.session_details', description: 'nav.description.classrooms' }
        },
        {
          path: 'student/:id/reports',
          name: 'student-all-reports',
          component: () => import('@/views/StudentAllReportsView.vue'),
          meta: { title: 'nav.historical_reports', description: 'nav.description.reports' }
        },
        {
          path: 'reports/:enrollmentId',
          name: 'lesson-reports',
          component: () => import('@/views/StudentReportsView.vue'),
          meta: { title: 'nav.report_editor', description: 'nav.description.reports' }
        },
        {
          path: 'reports/incomplete',
          name: 'incomplete-reports',
          component: () => import('@/views/GlobalIncompleteReportsView.vue'),
          meta: { capability: 'teaching.reports.access', title: 'nav.incomplete_reports', description: 'nav.description.incomplete' }
        },
        {
          path: 'holidays',
          name: 'holidays',
          component: () => import('@/views/HolidayManagementView.vue'),
          meta: { capability: 'teaching.holidays.access', title: 'nav.holidays', description: 'nav.description.holidays' }
        },
        {
          path: 'teachers',
          name: 'teachers',
          component: () => import('@/views/TeacherManagementView.vue'),
          meta: { capability: 'teaching.teachers.list', title: 'nav.teachers', description: 'nav.description.teachers' }
        },
        {
          path: 'settings',
          name: 'settings',
          component: () => import('@/views/SettingsView.vue'),
          meta: { title: 'nav.settings', description: 'nav.description.settings' }
        },
        {
          path: 'tutorials',
          name: 'tutorials',
          component: () => import('@/views/TutorialCenterView.vue'),
          meta: { title: 'tour.center.title', description: 'tour.center.subtitle' }
        },
        {
          path: 'about',
          name: 'about',
          component: () => import('@/views/AboutView.vue'),
          meta: { title: 'nav.about', description: 'nav.about' }
        },
        {
          path: 'about/changelog',
          name: 'changelog',
          component: () => import('@/views/ChangelogView.vue'),
          meta: { title: 'about.changelog', description: 'about.changelog_subtitle' }
        }
      ]
    },
    {
      path: '/:pathMatch(.*)*',
      name: 'not-found',
      component: () => import('@/views/NotFoundView.vue'),
      meta: { themeAuto: true, noindex: true, title: 'legal.not_found.title', description: 'legal.not_found.body' }
    }
  ]
})

/** Public pages an account waiting for approval may still open. */
const PENDING_ALLOWED = new Set(['account-pending', 'set-password', 'landing', 'privacy', 'terms', 'accessibility', 'not-found'])

// Navigation Guard
router.beforeEach(async (to: RouteLocationNormalized) => {
  const authStore = useAuthStore()
  
  // Wait for auth init if not ready
  if (authStore.loading) {
    await authStore.initialize()
  }

  if (authStore.accountDisabled && to.name !== 'account-disabled') {
    return { name: 'account-disabled' }
  }

  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } }
  }
  
  // An account waiting for approval sees only its waiting page (and may set a
  // password from an email link, sign out from the waiting page, or read the
  // public pages).
  if (authStore.accountPending) {
    return PENDING_ALLOWED.has(String(to.name)) ? true : { name: 'account-pending' }
  }
  if (to.name === 'account-pending' && authStore.isAuthenticated) return { name: 'dashboard' }

  if (to.path === '/login' && authStore.isAuthenticated) {
    return getSafePostLoginTarget(to.query.redirect, router)
  }

  // Pages the user cannot open in any scope go back to the dashboard instead
  // of rendering a page full of permission errors. Without dashboard access
  // the personal settings page (which needs no teaching role) is the fallback.
  const capability = to.meta.capability
  if (typeof capability === 'string' && authStore.isAuthenticated) {
    const capabilities = useCapabilityStore()
    await capabilities.ensureLoaded()
    if (!capabilities.can(capability)) {
      if (to.name !== 'dashboard' && capabilities.can('teaching.dashboard.access')) return { name: 'dashboard' }
      return { name: 'settings' }
    }
  }

  return true
})

export default router
