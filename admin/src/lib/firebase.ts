/**
 * Admin data layer — backed by the Cloudflare Worker → Turso API
 * (worker/api.js). Every write goes through `api()`; every real-time
 * subscription is replaced by `poll()` from ./api.
 *
 * Function signatures are identical to the old Firebase versions so that
 * all admin pages keep working unchanged.
 */

import {
  UserDocument,
  DailyAnalyticsDocument,
  AdminAnalyticsDocument,
  DeviceType,
  UserStatus,
  AppType,
  ReferralGroup,
  AuthProvider,
  VideoDocument,
  TelemetryEventDocument,
} from '../types';
import { getFormattedDate } from './utils';
import { api, poll } from './api';

// ---------------------------------------------------------------------------
// Error handling helpers (kept for creators.ts / sitePreview.ts compatibility)
// ---------------------------------------------------------------------------

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: null;
  };
}

export function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: { userId: null, email: null, emailVerified: null, isAnonymous: null },
    operationType,
    path,
  };
  console.warn('Turso API Notice: ', errInfo.error);
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

export function subscribeToUsers(
  onData: (users: UserDocument[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<UserDocument[]>('users', 60_000, (rows) => {
    const users: UserDocument[] = (rows || []).map((r) => ({
      id: r.id,
      userId: r.userId || r.id,
      country: r.country || 'ZZ',
      deviceType: (r.deviceType as DeviceType) || 'Mobile',
      trafficSource: r.trafficSource || 'Direct',
      status: (r.status as UserStatus) || 'Offline',
      totalDurationSeconds: typeof r.totalDurationSeconds === 'number' ? r.totalDurationSeconds : 0,
      lastActive: r.lastActive || new Date(),
      firstSeen: r.firstSeen || new Date(),
      currentPage: r.currentPage || '/',
      notificationsSubscribed: typeof r.notificationsSubscribed === 'boolean' ? r.notificationsSubscribed : true,
      totalDownloads: typeof r.totalDownloads === 'number' ? r.totalDownloads : 0,
      appType: (r.appType as AppType) || (r.isPWA === true ? 'PWA' : 'Browser'),
      isPWA: typeof r.isPWA === 'boolean' ? r.isPWA : r.appType === 'PWA',
      referralGroup: (r.referralGroup as ReferralGroup) || 'Direct',
      referrerHost: r.referrerHost || r.referrer_host || '',
      utmSource: r.utmSource || r.utm_source || '',
      utmMedium: r.utmMedium || r.utm_medium || '',
      utmCampaign: r.utmCampaign || r.utm_campaign || '',
      landingPage: r.landingPage || r.landing_page || r.currentPage || '/',
      countrySource: r.countrySource || 'manual',
      videosWatched: typeof r.videosWatched === 'number' ? r.videosWatched : 0,
      totalSaves: typeof r.totalSaves === 'number' ? r.totalSaves : 0,
      authProvider: (r.authProvider as AuthProvider) || 'guest',
    }));
    onData(users);
  }, onError);
}

// ---------------------------------------------------------------------------
// Daily analytics
// ---------------------------------------------------------------------------

export function subscribeToDailyAnalytics(
  dateStr: string,
  onData: (analytics: DailyAnalyticsDocument | null) => void,
  onError?: (err: Error) => void,
) {
  return poll<DailyAnalyticsDocument | null>(`kv/daily_analytics/${dateStr}`, 300_000, (data) => {
    if (!data) { onData(null); return; }
    onData({
      id: dateStr,
      date: data.date || dateStr,
      uniqueVisitors: Array.isArray(data.uniqueVisitors) ? data.uniqueVisitors : [],
      pageViews: typeof data.pageViews === 'number' ? data.pageViews : 0,
      appInstalls: typeof data.appInstalls === 'number' ? data.appInstalls : 0,
      hourlyTraffic: data.hourlyTraffic || {},
      trafficSources: data.trafficSources || {},
      deviceTypes: data.deviceTypes || {},
      countries: data.countries || {},
    });
  }, onError);
}

export function subscribeToAllDailyAnalytics(
  onData: (analyticsList: DailyAnalyticsDocument[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<DailyAnalyticsDocument[]>('kvlist/daily_analytics', 300_000, (rows) => {
    const list: DailyAnalyticsDocument[] = rows.map((r) => ({
      id: r.id,
      date: r.date || r.id,
      uniqueVisitors: Array.isArray(r.uniqueVisitors) ? r.uniqueVisitors : [],
      pageViews: typeof r.pageViews === 'number' ? r.pageViews : 0,
      appInstalls: typeof r.appInstalls === 'number' ? r.appInstalls : 0,
      hourlyTraffic: r.hourlyTraffic || {},
      trafficSources: r.trafficSources || {},
      deviceTypes: r.deviceTypes || {},
      countries: r.countries || {},
    }));
    list.sort((a, b) => b.date.localeCompare(a.date));
    onData(list);
  }, onError);
}

// ---------------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------------

export function subscribeToVideos(
  onData: (videos: VideoDocument[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<VideoDocument[]>('videos', 60_000, (rows) => {
    const items: VideoDocument[] = (rows || []).map((r) => ({
      id: r.id,
      page_url: r.page_url || r.source_webpage || '',
      source_webpage: r.source_webpage || r.page_url || '',
      direct_url: r.direct_url || '',
      is_active: typeof r.is_active === 'boolean' ? r.is_active : true,
      created_at: r.created_at || new Date(),
      views: typeof r.views === 'number' ? r.views : 0,
      likes: typeof r.likes === 'number' ? r.likes : 0,
      creatorId: r.creatorId || undefined,
      category: r.category || undefined,
      caption: r.caption || undefined,
      hashtags: Array.isArray(r.hashtags) ? r.hashtags : (typeof r.hashtags === 'string' ? JSON.parse(r.hashtags || '[]') : undefined),
      status: r.status || undefined,
      status_error: r.status_error || undefined,
      hls_url: r.hls_url || undefined,
      poster_url: r.poster_url || undefined,
    }));
    onData(items);
  }, onError);
}

export async function saveVideoDoc(videoData: Omit<VideoDocument, 'id'> & { id?: string }): Promise<string> {
  try {
    const isUpdate = !!videoData.id;
    const sourceWebpage = videoData.source_webpage || videoData.page_url || '';

    const payload: Record<string, any> = {
      direct_url: videoData.direct_url || '',
      source_webpage: sourceWebpage,
      page_url: sourceWebpage,
      is_active: typeof videoData.is_active === 'boolean' ? videoData.is_active : true,
    };

    if (typeof videoData.views === 'number') payload.views = videoData.views;
    if (videoData.created_at) payload.created_at = videoData.created_at;

    if (videoData.creatorId) payload.creatorId = videoData.creatorId;
    if (videoData.category) payload.category = videoData.category;
    if (typeof videoData.caption === 'string' && videoData.caption) payload.caption = videoData.caption;
    if (Array.isArray(videoData.hashtags) && videoData.hashtags.length > 0) payload.hashtags = videoData.hashtags;

    const rowId = isUpdate ? videoData.id! : crypto.randomUUID();
    await api(`videos/${rowId}`, 'POST', payload);
    return rowId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'videos');
    throw err;
  }
}

export async function updateVideoCreator(videoId: string, creatorId: string | null): Promise<void> {
  if (!videoId) return;
  try {
    await api(`videos/${videoId}`, 'PATCH', { creatorId });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${videoId}`);
    throw err;
  }
}

export async function updateVideoCategory(videoId: string, category: 'girls'): Promise<void> {
  if (!videoId) return;
  try {
    await api(`videos/${videoId}`, 'PATCH', { category });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${videoId}`);
    throw err;
  }
}

export async function deleteVideoDoc(id: string): Promise<void> {
  try {
    await api(`videos/${id}`, 'DELETE');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/${id}`);
    throw err;
  }
}

export async function deleteVideoDocs(ids: string[]): Promise<void> {
  if (!ids.length) return;
  try {
    await api('videos', 'DELETE', { ids });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `videos/bulk(${ids.length})`);
    throw err;
  }
}

export async function toggleVideoStatus(id: string, currentIsActive: boolean): Promise<void> {
  try {
    await api(`videos/${id}`, 'PATCH', { is_active: !currentIsActive });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `videos/${id}`);
    throw err;
  }
}

// ---------------------------------------------------------------------------
// Admin analytics
// ---------------------------------------------------------------------------

export function subscribeToAdminAnalytics(
  onData: (data: AdminAnalyticsDocument) => void,
  onError?: (err: Error) => void,
) {
  return poll<AdminAnalyticsDocument>('kv/admin_analytics/app_stats', 300_000, (data) => {
    onData({
      totalAppInstalls: typeof data?.totalAppInstalls === 'number' ? data.totalAppInstalls : 0,
      totalGetAppClicks: typeof data?.totalGetAppClicks === 'number' ? data.totalGetAppClicks : 0,
      totalUnmutes: typeof data?.totalUnmutes === 'number' ? data.totalUnmutes : 0,
      totalHearts: typeof data?.totalHearts === 'number' ? data.totalHearts : 0,
      totalProgressDrags: typeof data?.totalProgressDrags === 'number' ? data.totalProgressDrags : 0,
    });
  }, onError);
}

// ---------------------------------------------------------------------------
// Events
// ---------------------------------------------------------------------------

export function subscribeToEvents(
  onData: (events: TelemetryEventDocument[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<TelemetryEventDocument[]>('events', 300_000, (rows) => {
    const items: TelemetryEventDocument[] = (rows || []).map((r) => ({
      id: r.id,
      event_type: r.event_type || 'page_view',
      userId: r.userId || 'ANONYMOUS',
      timestamp: r.timestamp || new Date(),
      user_agent: r.user_agent || '',
      device_type: (r.device_type as DeviceType) || 'Mobile',
      app_type: (r.app_type as AppType) || undefined,
      video_id: r.video_id || '',
      referrer: r.referrer || 'Direct',
      referral_group: (r.referral_group as ReferralGroup) || undefined,
      referrer_host: r.referrer_host || r.referrerHost || '',
      utm_source: r.utm_source || r.utmSource || '',
      utm_medium: r.utm_medium || r.utmMedium || '',
      utm_campaign: r.utm_campaign || r.utmCampaign || '',
      landing_page: r.landing_page || r.landingPage || '',
      country: r.country || 'ZZ',
      country_source: r.country_source || r.countrySource || '',
      details: r.details || '',
    }));
    items.sort((a, b) => {
      const tA = new Date(a.timestamp).getTime();
      const tB = new Date(b.timestamp).getTime();
      return tB - tA;
    });
    onData(items);
  }, onError);
}

export function subscribeToRecentEvents(
  count: number,
  onData: (events: TelemetryEventDocument[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<TelemetryEventDocument[]>(`events?limit=${Math.max(1, Math.min(count, 100))}`, 60_000, (rows) => {
    const items: TelemetryEventDocument[] = (rows || []).map((r) => ({
      id: r.id,
      event_type: r.event_type || 'page_view',
      userId: r.userId || 'ANONYMOUS',
      timestamp: r.timestamp || new Date(),
      user_agent: r.user_agent || '',
      device_type: (r.device_type as DeviceType) || 'Mobile',
      app_type: (r.app_type as AppType) || undefined,
      video_id: r.video_id || '',
      referrer: r.referrer || 'Direct',
      referral_group: (r.referral_group as ReferralGroup) || undefined,
      referrer_host: r.referrer_host || r.referrerHost || '',
      utm_source: r.utm_source || r.utmSource || '',
      utm_medium: r.utm_medium || r.utmMedium || '',
      utm_campaign: r.utm_campaign || r.utmCampaign || '',
      landing_page: r.landing_page || r.landingPage || '',
      country: r.country || 'ZZ',
      country_source: r.country_source || r.countrySource || '',
      details: r.details || '',
    }));
    onData(items);
  }, onError);
}

export function subscribeToEventVisitors(
  onData: (visitors: { userId: string; timestamp: any }[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<{ userId: string; timestamp: any }[]>('events?type=video_view', 300_000, (rows) => {
    const visitors: { userId: string; timestamp: any }[] = [];
    for (const r of (rows || [])) {
      const uid = r.userId || '';
      if (!uid || uid === 'ANONYMOUS') continue;
      visitors.push({ userId: uid, timestamp: r.timestamp || new Date() });
    }
    onData(visitors);
  }, onError);
}

function hostFromReferrer(ref: string): string {
  if (!ref || ref === 'Direct') return 'Direct';
  try {
    return new URL(ref).hostname.toLowerCase();
  } catch {
    return ref.slice(0, 120).toLowerCase();
  }
}

export interface ReferrerEvent {
  userId: string;
  timestamp: any;
  referral_group: string;
  referrer_host: string;
  utm_source: string;
  utm_medium: string;
  utm_campaign: string;
  video_id: string;
  country: string;
  country_source: string;
}

export function subscribeToReferrerEvents(
  onData: (rows: ReferrerEvent[]) => void,
  onError?: (err: Error) => void,
) {
  return poll<ReferrerEvent[]>('events?type=video_view', 300_000, (rows) => {
    const out: ReferrerEvent[] = [];
    for (const r of (rows || [])) {
      const host = r.referrer_host || r.referrerHost || hostFromReferrer(r.referrer || '');
      out.push({
        userId: r.userId || 'ANONYMOUS',
        timestamp: r.timestamp || new Date(),
        referral_group: (r.referral_group as string) || (r.referralGroup as string) || 'Direct',
        referrer_host: host || 'Direct',
        utm_source: (r.utm_source as string) || (r.utmSource as string) || '',
        utm_medium: (r.utm_medium as string) || (r.utmMedium as string) || '',
        utm_campaign: (r.utm_campaign as string) || (r.utmCampaign as string) || '',
        video_id: (r.video_id as string) || '',
        country: (r.country as string) || 'GH',
        country_source: (r.country_source as string) || (r.countrySource as string) || '',
      });
    }
    onData(out);
  }, onError);
}

// ---------------------------------------------------------------------------
// Users (write)
// ---------------------------------------------------------------------------

export async function saveUserDoc(user: Partial<UserDocument> & { userId: string }): Promise<void> {
  try {
    const userDoc: Record<string, any> = {
      userId: user.userId,
      country: user.country || 'GH',
      deviceType: user.deviceType || 'Mobile',
      trafficSource: user.trafficSource || 'Direct',
      status: user.status || 'Online',
      lastActive: user.lastActive || new Date().toISOString(),
      currentPage: user.currentPage || '/',
    };
    if (typeof user.totalDurationSeconds === 'number') userDoc.totalDurationSeconds = user.totalDurationSeconds;
    if (user.appType) userDoc.appType = user.appType;
    if (typeof user.isPWA === 'boolean') userDoc.isPWA = user.isPWA;
    if (user.referralGroup) userDoc.referralGroup = user.referralGroup;
    if (user.countrySource) userDoc.countrySource = user.countrySource;
    if (typeof user.videosWatched === 'number') userDoc.videosWatched = user.videosWatched;
    if (typeof user.totalSaves === 'number') userDoc.totalSaves = user.totalSaves;
    if (typeof user.totalDownloads === 'number') userDoc.totalDownloads = user.totalDownloads;
    if (user.authProvider) userDoc.authProvider = user.authProvider;

    await api(`users/${user.userId}`, 'POST', userDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.userId}`);
    throw err;
  }
}

export async function toggleUserStatus(userId: string, newStatus: UserStatus): Promise<void> {
  try {
    await api(`users/${userId}`, 'PATCH', { status: newStatus, lastActive: new Date().toISOString() });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${userId}`);
    throw err;
  }
}

export async function deleteUserDoc(userId: string): Promise<void> {
  try {
    await api(`users/${userId}`, 'DELETE');
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${userId}`);
    throw err;
  }
}
