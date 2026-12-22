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
import { BrowserRouter, Route, Routes, Navigate } from 'react-router-dom';
import MobileNav from './components/MobileNav';
import './mobile.css';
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
          <MobileNav />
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
