# Row icons (no team or league logos)

This load does not set `thumb_image_id` and does not add logo files, so the snapshot stays a small listing-pack delta.

On current main, `udxSlugIco` maps unknown families (including new `other/club` and `other/league`) to the generic `UdxIco.list` row icon. That already satisfies "no team logos; use a generic row icon."

Optional, same PR or a follow-up: add a generic sport SVG (not a club mark) and map the kinds, using the existing kind-family pattern in `app/public/app.js`:

```js
// next to the other UdxIco.* assignments
UdxIco.sport = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3c2.5 2.2 3.8 5.4 3.8 9S14.5 18.8 12 21M12 3C9.5 5.2 8.2 8.4 8.2 12S9.5 18.8 12 21M3.5 9.5h17M3.5 14.5h17"/></svg>';

// inside udxSlugIco, before `return UdxIco.list`:
if(fam==="other"&&(k==="club"||k==="league"))return UdxIco.sport;
```

Do not add an `ed`-style listing key; mapping by kind keeps pack size unchanged.
