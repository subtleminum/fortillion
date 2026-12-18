// One Google AdSense banner at the bottom of the start screen. The AdSense
// script itself is in index.html (Google checks for it there). The banner
// uses the "banner" ad unit (VITE_ADSENSE_SLOT overrides it). It is kept
// to horizontal shapes so it never covers the game. `?adpreview` shows an
// empty grey box for layout checks.

const CLIENT = (import.meta.env.VITE_ADSENSE_CLIENT as string | undefined)?.trim() || "ca-pub-7867852228962200";
const SLOT = (import.meta.env.VITE_ADSENSE_SLOT as string | undefined)?.trim() || "9294448697"; // "banner" unit

declare global { interface Window { adsbygoogle?: unknown[] } }

// The start screen banner is off by default: AdSense rejects ads on screens
// that are mostly navigation. Ads run on the content pages instead (see
// scripts/build_pages.mjs). VITE_HOME_AD=1 turns the start-screen banner back on.
const HOME_AD = (import.meta.env.VITE_HOME_AD as string | undefined)?.trim() === "1";

export function startAds(): void {
  const box = document.getElementById("ad");
  if (!box) return;
  const preview = new URLSearchParams(location.search).has("adpreview");
  if (!HOME_AD && !preview) return;
  const ready = /^ca-pub-\d+$/.test(CLIENT) && /^\d+$/.test(SLOT);
  if (!ready && !preview) return;
  box.hidden = false;
  if (!ready) {
    box.querySelector(".ad-fill")!.classList.add("ad-dummy");
    return;
  }
  const ins = document.createElement("ins");
  ins.className = "adsbygoogle";
  ins.style.display = "block";
  ins.dataset.adClient = CLIENT;
  ins.dataset.adSlot = SLOT;
  ins.dataset.adFormat = "horizontal";
  ins.dataset.fullWidthResponsive = "true";
  box.querySelector(".ad-fill")!.append(ins);
  try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch { /* blocked */ }
}
