import { CONSENT_STORAGE_KEY } from "@/lib/consent";
import { whenDefined } from "@/lib/analytics";

/**
 * BacLab's Google tag and its Google Ads purchase conversion.
 *
 * BacLab only: these ids belong to BacLab's ad account, so nothing under
 * brands/, components/commerce/ or another brand's tree may import this.
 */
export const GOOGLE_TAG_ID = "GTM-TS5Z2745";
export const GOOGLE_ADS_PURCHASE = "AW-18605174946/ZD4yCL_k8sIdEKLh0adF";

declare global {
  interface Window {
    loadGoogleTag?: () => void;
    grantTrackingConsent?: () => void;
    denyTrackingConsent?: () => void;
  }
}

/**
 * The tag itself, inlined at the top of <head> on every storefront page.
 *
 * Google Consent Mode v2, Advanced (8 Dec 2026). The tag loads for EVERY
 * visitor with all four consent signals denied by default. While denied,
 * Google sets no cookie and reads none; it gets cookieless pings without an
 * ad click id, which it uses to model the sales it cannot see. Accept turns
 * the signals to granted; Reject, or withdrawing later, keeps them denied.
 * The Meta Pixel and GA4 are NOT part of this: they still wait for Accept
 * (components/Analytics.tsx).
 *
 * The default must be queued before gtm.js loads, so this runs first in
 * <head>. A returning visitor who accepted is granted here too, before the
 * tag's first event. The banner reaches the hooks through setConsent() in
 * components/consent/consent-core.ts; loadGoogleTag is the old name for
 * grantTrackingConsent, kept so nothing that still calls it breaks.
 */
export function googleTagHeadScript(): string {
  return `(function(w,d){
w.dataLayer=w.dataLayer||[];
w.gtag=w.gtag||function(){w.dataLayer.push(arguments)};
var G={ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'};
var D={ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied'};
w.gtag('consent','default',{ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',analytics_storage:'denied',wait_for_update:500});
w.gtag('set','ads_data_redaction',true);
try{var c=JSON.parse(w.localStorage.getItem('${CONSENT_STORAGE_KEY}'));
if(c&&c.choice==='granted')w.gtag('consent','update',G)}catch(e){}
if(!w.googleTagLoaded){w.googleTagLoaded=true;
w.gtag('js',new Date());
var s=d.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}';
d.head.appendChild(s)}
w.grantTrackingConsent=function(){w.gtag('consent','update',G)};
w.denyTrackingConsent=function(){w.gtag('consent','update',D)};
w.loadGoogleTag=w.grantTrackingConsent;
})(window,document);`;
}

/**
 * The Google Ads purchase conversion. transaction_id lets Google count one
 * order once, however often its page is reloaded or reopened.
 */
export function reportGoogleAdsPurchase(order: { orderId: string; valueMinor: number }): void {
  if (typeof window === "undefined") return;
  whenDefined("gtag", () => {
    try {
      window.gtag?.("event", "conversion", {
        send_to: GOOGLE_ADS_PURCHASE,
        value: order.valueMinor / 100,
        currency: "GBP",
        transaction_id: order.orderId,
      });
    } catch {
      // Analytics must never break a purchase.
    }
  });
}
