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
  }
}

/**
 * The tag itself, inlined at the top of <head> on every storefront page.
 *
 * A returning visitor who has accepted cookies gets it here, before anything
 * else runs. Nobody else gets it at all: like every tracker it waits for
 * Accept (lib/consent.ts, and the promise on /privacy), and components/
 * Analytics.tsx calls loadGoogleTag() when a visitor accepts mid-visit.
 *
 * gtag is not defined before consent, so no event can queue up beforehand and
 * be sent once the tag arrives. The consent command is Google's required UK
 * signal that advertising consent was given; it must precede `js`.
 */
export function googleTagHeadScript(): string {
  return `(function(w,d){
w.loadGoogleTag=function(){
if(w.googleTagLoaded)return;w.googleTagLoaded=true;
w.dataLayer=w.dataLayer||[];
w.gtag=function(){w.dataLayer.push(arguments)};
w.gtag('consent','default',{ad_storage:'granted',ad_user_data:'granted',ad_personalization:'granted',analytics_storage:'granted'});
w.gtag('js',new Date());
var s=d.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}';
d.head.appendChild(s)};
try{var c=JSON.parse(w.localStorage.getItem('${CONSENT_STORAGE_KEY}'));
if(c&&c.choice==='granted')w.loadGoogleTag()}catch(e){}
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
