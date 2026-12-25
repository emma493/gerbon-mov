import { LayoutDashboard, UploadCloud, Users, Clapperboard, UserRound, Radio, ChartNoAxesColumn,
  Globe, Smartphone, Share2, Film, Repeat, Link2, Monitor, Layers, Globe as GlobeIcon, Smartphone as SmartphoneIcon } from 'lucide-react';

export const NAV = [
  { title: 'Manage', items: [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/creators', label: 'Creators', icon: Users },
    { to: '/videos', label: 'Videos', icon: Clapperboard },
    { to: '/upload', label: 'Upload', icon: UploadCloud },
    { to: '/users', label: 'Users', icon: UserRound },
  ] },
  { title: 'Analytics', items: [
    { to: '/countries', label: 'Countries', icon: Globe },
    { to: '/cities', label: 'Cities', icon: Smartphone },
    { to: '/referrers', label: 'Referrers', icon: Share2 },
    { to: '/devices', label: 'Devices', icon: Monitor },
    { to: '/browsers', label: 'Browsers', icon: Film },
    { to: '/os', label: 'Operating Systems', icon: Layers },
  ] },
];
