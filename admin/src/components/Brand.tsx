import {
  siAndroid, siApple, siDuckduckgo, siFacebook, siFirefox, siGoogle, siGooglechrome, siInstagram, siLinux, siOpera,
  siReddit, siSafari, siSamsung, siTelegram, siTiktok, siWhatsapp, siX, siYoutube,
} from 'simple-icons';
import { useState } from 'react';
import { Link2, Smartphone } from 'lucide-react';

const ICONS: Record<string, { path: string; hex: string }> = {
  google: siGoogle, duckduckgo: siDuckduckgo, facebook: siFacebook, facebook_app: siFacebook, instagram: siInstagram,
  instagram_app: siInstagram, x: siX, youtube: siYoutube, tiktok: siTiktok, tiktok_app: siTiktok, whatsapp: siWhatsapp,
  telegram: siTelegram, reddit: siReddit, chrome: siGooglechrome, safari: siSafari, firefox: siFirefox, opera: siOpera,
  samsung: siSamsung, android: siAndroid, ios: siApple, macos: siApple, linux: siLinux,
};

const FIXED: Record<string, typeof Link2> = { direct: Link2, pwa_app: Smartphone };

// The site's own icon, from DuckDuckGo. Shows the letter if there is none.
function Favicon({ host, letter }: { host?: string; letter: string }) {
  const [failed, setFailed] = useState('');
  if (!host || failed === host || !/^[a-z0-9.-]+\.[a-z0-9-]{2,}$/i.test(host)) {
    return <span className="w-[14px] shrink-0 text-center text-[11px] text-[#8B8B94]">{letter}</span>;
  }
  return (
    <img src={`https://icons.duckduckgo.com/ip3/${host}.ico`} alt="" width={14} height={14} loading="lazy"
      referrerPolicy="no-referrer" onError={() => setFailed(host)} onLoad={(e) => e.currentTarget.naturalWidth < 8 && setFailed(host)} className="w-[14px] h-[14px] shrink-0 rounded-[3px]" />
  );
}

export function Brand({ name, host }: { name: string; host?: string }) {
  const Fixed = FIXED[name];
  const text = (name || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  return (
    <span className="inline-flex items-center gap-2">
      {Fixed ? (
        <Fixed size={14} className="text-[#8B8B94]" aria-hidden="true" />
      ) : (
        <Favicon host={host} letter={text[0]} />
      )}
      {text}
    </span>
  );
}
