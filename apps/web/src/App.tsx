/*
 * The list of pages and their addresses. Each feature adds its page here.
 * Phase 1 has one page, which checks that the API is running.
 */
import { Route, Routes } from 'react-router-dom';
import { HealthPage } from './features/health/HealthPage';

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<HealthPage />} />
      <Route path="*" element={<HealthPage />} />
    </Routes>
  );
}
