# Meta Pixel setup: Gym Water, Luxe Vial, Beauty Bac, Bulk Bac

Install on: gymwater.co.uk, luxevial.co.uk, beautybac.co.uk, bulkbac.co.uk

Dataset / Pixel ID: **1066231772791537** (the same one baclab.co.uk uses)
Business portfolio: Social Adverts

---

## Option A: Shopify stores (recommended)

Don't paste code. Use the official app instead, which also sets up the Conversions API (server-side tracking):

1. In Shopify admin, install **Facebook & Instagram** (by Meta).
2. Connect it to the **Social Adverts** business portfolio.
3. When asked for a dataset/pixel, select the existing **Baclab (1066231772791537)**. Don't create a new one.
4. Set data sharing to **Maximum**. This turns on the Conversions API.
5. Do this on all 4 stores.

## Option B: Non-Shopify sites

### 1. Base code: paste in the `<head>` of every page

```html
<!-- Meta Pixel Code -->
<script>
!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;
t.src=v;s=b.getElementsByTagName(e)[0];
s.parentNode.insertBefore(t,s)}(window, document,'script',
'https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '1066231772791537');
fbq('track', 'PageView');
</script>
<noscript><img height="1" width="1" style="display:none"
src="https://www.facebook.com/tr?id=1066231772791537&ev=PageView&noscript=1"
/></noscript>
<!-- End Meta Pixel Code -->
```

### 2. Event code: fire on the matching pages/actions

Replace the `{{...}}` placeholders with the site's real values. Currency is GBP.

```js
// Product page load
fbq('track', 'ViewContent', {
  content_ids: ['{{product_sku}}'], content_type: 'product',
  value: {{product_price}}, currency: 'GBP'
});

// Add to basket click
fbq('track', 'AddToCart', {
  content_ids: ['{{product_sku}}'], content_type: 'product',
  value: {{product_price}}, currency: 'GBP'
});

// Checkout page load
fbq('track', 'InitiateCheckout', {
  value: {{cart_total}}, currency: 'GBP', num_items: {{item_count}}
});

// Order confirmation / thank-you page ONLY (once per order)
fbq('track', 'Purchase', {
  value: {{order_total}}, currency: 'GBP',
  content_ids: [{{list_of_skus}}], content_type: 'product'
}, { eventID: '{{order_id}}' });
```

The `eventID` on Purchase must be the order ID. If the Conversions API is added later, it must send the same ID so Meta doesn't count the sale twice.

### 3. Conversions API (strongly recommended)

Browser-only tracking misses a share of sales because of ad blockers and iOS. Use the platform's official Meta integration and select dataset 1066231772791537. For WooCommerce, that's **Meta for WooCommerce**.

---

## How to check it works

1. Install the **Meta Pixel Helper** Chrome extension and open each site. It should show pixel 1066231772791537 firing PageView.
2. Place one test order on each site.
3. In Events Manager → Baclab dataset → Overview, confirm **Purchase** shows up for each domain. Filter by URL to check each site separately.
