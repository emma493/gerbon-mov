import { LayoutDashboard, UploadCloud, Users, Clapperboard, UserRound, Radio, ChartNoAxesColumn,
  Globe, Smartphone, Share2, Film, Repeat, Link2 } from 'lucide-react';

export const NAV = [
  { title: 'Manage', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/creators', label: 'Creators', icon: Users },
    { to: '/videos', label: 'Videos', icon: Clapperboard },
    { to: '/upload', label: 'Upload', icon: UploadCloud },
    { to: '/users', label: 'Users', icon: UserRound },
  ] },
  { title: 'Analytics', items: [
    { to: '/live', label: 'Live', icon: Radio },
    { to: '/audience', label: 'Audience', icon: ChartNoAxesColumn },
    { to: '/countries', label: 'Countries', icon: Globe },
    { to: '/devices', label: 'Devices', icon: Smartphone },
    { to: '/sources', label: 'Traffic Sources', icon: Share2 },
    { to: '/content', label: 'Content', icon: Film },
    { to: '/retention', label: 'Retention', icon: Repeat },
    { to: '/links', label: 'Tracked Links', icon: Link2 },
  ] },
];
