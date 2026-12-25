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
const VisitorsPage = lazy(() => import('./pages/VisitorsPage'));
const CreatorsPage = lazy(() => import('./pages/CreatorsPage'));
const VideosPage = lazy(() => import('./pages/VideosPage'));
const UploadPage = lazy(() => import('./pages/UploadPage'));

// Analytics pages
const CountriesPage = lazy(() => import('./pages/reports/CountriesPage'));
const CitiesPage = lazy(() => import('./pages/reports/CitiesPage'));
const ReferrersPage = lazy(() => import('./pages/reports/ReferrersPage'));
const DevicesPage = lazy(() => import('./pages/reports/DevicesPage'));
const BrowsersPage = lazy(() => import('./pages/reports/BrowsersPage'));
const OsPage = lazy(() => import('./pages/reports/OsPage'));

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
                <Route path="/" element={<VisitorsPage />} />
                <Route path="/creators" element={<CreatorsPage />} />
                <Route path="/videos" element={<VideosPage />} />
                <Route path="/upload" element={<UploadPage />} />
                <Route path="/countries" element={<CountriesPage />} />
                <Route path="/cities" element={<CitiesPage />} />
                <Route path="/referrers" element={<ReferrersPage />} />
                <Route path="/devices" element={<DevicesPage />} />
                <Route path="/browsers" element={<BrowsersPage />} />
                <Route path="/os" element={<OsPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </main>
        </div>
      </div>
    </BrowserRouter>
  );
}
