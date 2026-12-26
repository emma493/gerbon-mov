import {
  siAndroid, siApple, siDuckduckgo, siFacebook, siFirefox, siGoogle, siGooglechrome, siInstagram, siLinux, siOpera,
  siReddit, siSafari, siSamsung, siTelegram, siTiktok, siWhatsapp, siX, siYoutube,
} from 'simple-icons';

const ICONS: Record<string, { path: string; hex: string }> = {
  google: siGoogle, duckduckgo: siDuckduckgo, facebook: siFacebook, facebook_app: siFacebook, instagram: siInstagram,
  instagram_app: siInstagram, x: siX, youtube: siYoutube, tiktok: siTiktok, tiktok_app: siTiktok, whatsapp: siWhatsapp,
  telegram: siTelegram, reddit: siReddit, chrome: siGooglechrome, safari: siSafari, firefox: siFirefox, opera: siOpera,
  samsung: siSamsung, android: siAndroid, ios: siApple, macos: siApple, linux: siLinux,
};

export function Brand({ name }: { name: string }) {
  const icon = ICONS[name];
  const text = (name || 'unknown').replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
  // Near-black logos would vanish on the dark background
  const color = icon && parseInt(icon.hex, 16) > 0x333333 ? `#${icon.hex}` : '#fff';
  return (
    <span className="inline-flex items-center gap-2">
      {icon ? (
        <svg viewBox="0 0 24 24" width="14" height="14" fill={color} aria-hidden="true"><path d={icon.path} /></svg>
      ) : (
        <span className="w-[14px] text-center text-[11px] text-[#8B8B94]">{text[0]}</span>
      )}
      {text}
    </span>
  );
}
