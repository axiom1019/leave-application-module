/*
 * The list of pages and their addresses. Each feature adds its page here.
 * /login is open to everyone; every other page sits inside <ProtectedRoute>. /health checks the API.
 * Who may use a page is decided by the API; the menu (AppShell) only hides pages a person can't use.
 */
import { lazy, Suspense, type ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ApplicationDetailPage } from './features/applications/ApplicationDetailPage';
import { FileLeavePage } from './features/applications/FileLeavePage';
import { InboxPage } from './features/applications/InboxPage';
import { StartPage } from './features/home/StartPage';
import { MyCreditsPage } from './features/credits/MyCreditsPage';
import { LoginPage } from './features/auth/LoginPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { Loading } from './components/ui/Loading';
import { HealthPage } from './features/health/HealthPage';
import { HomePage } from './features/home/HomePage';
import { ProfilePage } from './features/profile/ProfilePage';
import { SignaturePage } from './features/signatures/SignaturePage';
import { LeaveCalendarPage } from './features/calendar/LeaveCalendarPage';
import { MyRecordPage } from './features/records/MyRecordPage';
import { DtrPage } from './features/attendance/DtrPage';

// HR and admin pages load only when someone opens them, so staff phones don't download them.
const AuditPage = lazy(() => import('./features/admin/AuditPage').then((m) => ({ default: m.AuditPage })));
const DivisionsPage = lazy(() =>
  import('./features/admin/DivisionsPage').then((m) => ({ default: m.DivisionsPage })),
);
const EmployeesPage = lazy(() =>
  import('./features/admin/EmployeesPage').then((m) => ({ default: m.EmployeesPage })),
);
const HolidaysPage = lazy(() =>
  import('./features/admin/HolidaysPage').then((m) => ({ default: m.HolidaysPage })),
);
const OicPage = lazy(() => import('./features/admin/OicPage').then((m) => ({ default: m.OicPage })));
const SettingsPage = lazy(() =>
  import('./features/admin/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);
const HrApplicationsPage = lazy(() =>
  import('./features/applications/HrApplicationsPage').then((m) => ({ default: m.HrApplicationsPage })),
);
const CreditsPage = lazy(() =>
  import('./features/credits/CreditsPage').then((m) => ({ default: m.CreditsPage })),
);
const PersonCreditsPage = lazy(() =>
  import('./features/credits/PersonCreditsPage').then((m) => ({ default: m.PersonCreditsPage })),
);
const SchedulesPage = lazy(() =>
  import('./features/credits/SchedulesPage').then((m) => ({ default: m.SchedulesPage })),
);
const ImportStaffPage = lazy(() =>
  import('./features/import/ImportStaffPage').then((m) => ({ default: m.ImportStaffPage })),
);
const GasImportPage = lazy(() =>
  import('./features/import/GasImportPage').then((m) => ({ default: m.GasImportPage })),
);
const BiometricUploadPage = lazy(() =>
  import('./features/attendance/BiometricUploadPage').then((m) => ({ default: m.BiometricUploadPage })),
);
const AttendanceSummaryPage = lazy(() =>
  import('./features/attendance/AttendanceSummaryPage').then((m) => ({ default: m.AttendanceSummaryPage })),
);
const RecordsPage = lazy(() =>
  import('./features/records/RecordsPage').then((m) => ({ default: m.RecordsPage })),
);
const PersonRecordPage = lazy(() =>
  import('./features/records/PersonRecordPage').then((m) => ({ default: m.PersonRecordPage })),
);

const PAGES: [string, ReactNode][] = [
  ['/', <StartPage />],
  ['/file', <FileLeavePage />],
  ['/mine', <HomePage />],
  ['/inbox', <InboxPage />],
  ['/applications/:id', <ApplicationDetailPage />],
  ['/hr/applications', <HrApplicationsPage />],
  ['/credits', <MyCreditsPage />],
  ['/hr/credits', <CreditsPage />],
  ['/hr/credits/:id', <PersonCreditsPage />],
  ['/hr/schedules', <SchedulesPage />],
  ['/hr/calendar', <LeaveCalendarPage />],
  ['/hr/import', <ImportStaffPage />],
  ['/hr/biometrics', <BiometricUploadPage />],
  ['/dtr', <DtrPage />],
  ['/hr/attendance', <AttendanceSummaryPage />],
  ['/records', <MyRecordPage />],
  ['/hr/records', <RecordsPage />],
  ['/hr/records/:id', <PersonRecordPage />],
  ['/admin/employees', <EmployeesPage />],
  ['/admin/divisions', <DivisionsPage />],
  ['/admin/holidays', <HolidaysPage />],
  ['/admin/oic', <OicPage />],
  ['/admin/settings', <SettingsPage />],
  ['/admin/audit', <AuditPage />],
  ['/admin/import-gas', <GasImportPage />],
  ['/profile', <ProfilePage />],
  ['/signature', <SignaturePage />],
];

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/health" element={<HealthPage />} />
        {PAGES.map(([path, page]) => (
          <Route key={path} path={path} element={<ProtectedRoute>{page}</ProtectedRoute>} />
        ))}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  );
}
