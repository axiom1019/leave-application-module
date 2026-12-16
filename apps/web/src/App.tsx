/*
 * The list of pages and their addresses. Each feature adds its page here.
 * /login is open to everyone; every other page sits inside <ProtectedRoute>. /health checks the API.
 * Who may use a page is decided by the API; the menu (AppShell) only hides pages a person can't use.
 */
import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AuditPage } from './features/admin/AuditPage';
import { DivisionsPage } from './features/admin/DivisionsPage';
import { EmployeesPage } from './features/admin/EmployeesPage';
import { HolidaysPage } from './features/admin/HolidaysPage';
import { OicPage } from './features/admin/OicPage';
import { SettingsPage } from './features/admin/SettingsPage';
import { ApplicationDetailPage } from './features/applications/ApplicationDetailPage';
import { FileLeavePage } from './features/applications/FileLeavePage';
import { HrApplicationsPage } from './features/applications/HrApplicationsPage';
import { InboxPage } from './features/applications/InboxPage';
import { StartPage } from './features/home/StartPage';
import { CreditsPage } from './features/credits/CreditsPage';
import { MyCreditsPage } from './features/credits/MyCreditsPage';
import { PersonCreditsPage } from './features/credits/PersonCreditsPage';
import { SchedulesPage } from './features/credits/SchedulesPage';
import { LoginPage } from './features/auth/LoginPage';
import { ProtectedRoute } from './features/auth/ProtectedRoute';
import { HealthPage } from './features/health/HealthPage';
import { HomePage } from './features/home/HomePage';
import { ProfilePage } from './features/profile/ProfilePage';
import { SignaturePage } from './features/signatures/SignaturePage';
import { LeaveCalendarPage } from './features/calendar/LeaveCalendarPage';
import { ImportStaffPage } from './features/import/ImportStaffPage';
import { GasImportPage } from './features/import/GasImportPage';
import { BiometricUploadPage } from './features/attendance/BiometricUploadPage';
import { DtrPage } from './features/attendance/DtrPage';
import { AttendanceSummaryPage } from './features/attendance/AttendanceSummaryPage';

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
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/health" element={<HealthPage />} />
      {PAGES.map(([path, page]) => (
        <Route key={path} path={path} element={<ProtectedRoute>{page}</ProtectedRoute>} />
      ))}
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
