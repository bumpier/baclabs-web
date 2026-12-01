/**
 * The Meta dataset (pixel) every brand reports to: BacLab's own, in the
 * Social Adverts portfolio. The owner's decision, 1 Dec 2026
 * (meta-pixel-setup.md): one dataset, told apart by each event's URL.
 * Profiles import it on the server only; a browser gets it from /api/pixel.
 *
 * To move one brand off it, give its profile another id and set
 * META_CAPI_ACCESS_TOKEN__<BRAND>, or save the Setting
 * `meta_pixel_id:<brand>` (empty turns it off).
 */
export const META_DATASET_ID = "1066231772791537";
