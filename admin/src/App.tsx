/**
 * Shortxx Admin — Beta rebuild.
 *
 * CORE LOGIC KEPT (do not delete):
 * - src/lib/firebase.ts — Firestore CRUD + subscriptions
 * - src/lib/creators.ts — creators collection + avatar Storage upload
 * - src/lib/videoUtils.ts — extractLinksFromString, verifyVideoLink
 * - src/lib/utils.ts — formatters, date-range helpers
 * - src/types.ts — VideoDocument, CreatorDocument, TelemetryEvent, Analytics
 * - firebase-applet-config.json, firestore.rules, storage.rules,
 *   functions/src/transcodeVideo.js pipeline
 *
 * Beta palette (uniform, from shortxx.live side menu):
 * app #0F1014 · sidebar #16171D · surface #1E1F27 · accent #FF2B55
 */

import { Suspense, lazy } from 'react';
import { BrowserRouter, NavLink, Route, Routes, Navigate } from 'react-router-dom';
import { NAV } from './nav';
import Sidebar from './components/Sidebar';

// Lazy routes — app shell renders without waiting for page bundles.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const CreatorsPage = lazy(() => import('./pages/CreatorsPage'));
const VideosPage = lazy(() => import('./pages/VideosPage'));
const UploadPage = lazy(() => import('./pages/UploadPage'));
const UsersPage = lazy(() => import('./pages/UsersPage'));
const LivePage = lazy(() => import('./pages/reports/LivePage'));
const AudiencePage = lazy(() => import('./pages/reports/AudiencePage'));
const CountriesPage = lazy(() => import('./pages/reports/CountriesPage'));
const DevicesPage = lazy(() => import('./pages/reports/DevicesPage'));
const SourcesPage = lazy(() => import('./pages/reports/SourcesPage'));
const ContentPage = lazy(() => import('./pages/reports/ContentPage'));
const RetentionPage = lazy(() => import('./pages/reports/RetentionPage'));
const LinksPage = lazy(() => import('./pages/reports/LinksPage'));

function PageFallback() {
  return (
    <div className="rounded-[14px] min-h-[240px] animate-pulse" style={{ background: '#1E1F27' }} />
  );
}


export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>
      <div className="min-h-screen flex" style={{ background: '#0F1014' }}>
        <Sidebar />
        <div className="flex-1 min-w-0">
          <div className="lg:hidden flex items-center gap-2 px-4 py-3 overflow-x-auto" style={{ background: '#16171D', borderBottom: '1px solid rgba(255,255,255,0.08)' }}>
            <span className="text-white font-black mr-2 shrink-0">Gerbon Movies</span>
            {NAV.flatMap((g) => g.items).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) =>
                  `shrink-0 flex items-center gap-1.5 px-3 py-2 rounded-[8px] text-[13px] font-bold no-underline ${isActive ? 'text-white bg-[#FF2B55]/[0.14]' : 'text-[#A1A2A7]'}`}
              >
                <Icon size={15} /> {label}
              </NavLink>
            ))}
          </div>
          <main className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full">
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<DashboardPage />} />
                <Route path="/creators" element={<CreatorsPage />} />
                <Route path="/videos" element={<VideosPage />} />
                <Route path="/upload" element={<UploadPage />} />
                <Route path="/users" element={<UsersPage />} />
                <Route path="/live" element={<LivePage />} />
                <Route path="/audience" element={<AudiencePage />} />
                <Route path="/countries" element={<CountriesPage />} />
                <Route path="/devices" element={<DevicesPage />} />
                <Route path="/sources" element={<SourcesPage />} />
                <Route path="/content" element={<ContentPage />} />
                <Route path="/retention" element={<RetentionPage />} />
                <Route path="/links" element={<LinksPage />} />
                <Route path="/analytics" element={<Navigate to="/audience" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
