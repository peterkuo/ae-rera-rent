# Dubai RERA Rent Cap Calc

**Dubai RERA Rent Cap Calc** (`ae-rera-rent`) is a fast, 100% offline-capable Dubai tenancy renewal calculator covering:

- **Dubai Decree No. 43 of 2013 (RERA Rent Increase Index Slabs)**:
  - Up to 10% below RERA average (or above): **0%** max increase
  - 11% to 20% below average: **5%** max increase
  - 21% to 30% below average: **10%** max increase
  - 31% to 40% below average: **15%** max increase
  - More than 40% below average: **20%** max increase
- **90-Day Written Notice Check (Law No. 26 of 2007 as amended by Law No. 33 of 2008, Art. 14)**: Exact `Date.UTC()` deadline calculation (`Ejari Expiry − 90 days`), timely vs. late notice enforceability check, and an optional collapsed contract-exception override.
- **Landlord Offer Check & Ejari Cheque Split**: Compare the landlord's proposed rent against the legal cap and split the renewal total across `1 / 2 / 4 / 6 / 12` cheques in integer fils with zero rounding discrepancy.

- **Live site (pending GH release)**: `https://peterkuo.github.io/ae-rera-rent/`
- **Public directory**: [TaiOne Web Apps](https://peterkuo.github.io/webApps/)

## Platforms & Offline Use

- Works in modern browsers on iPhone, iPad, Android, and desktop, with full `@media print` A4 summary support.
- Add to Home Screen via Safari (Share → Add to Home Screen) or Chrome (⋮ → Install / Add to Home screen).
- Download `offline.html` from the `?` Help dialog (or press `Ctrl+S` / `⌘S`) for a zero-dependency single-file copy that runs offline without CDN requests.

## Languages & Region

- **Applicable region**: Dubai, United Arab Emirates (`AE`) only.
- **Beta UI languages**: Arabic (`ar`, full RTL layout) and English (`en`), with unsupported primary browser languages falling back to English.

## Privacy & Disclaimer

- All calculations run locally in your browser. Settings are stored only in local browser `localStorage`; nothing is uploaded.
- Online page views on the official GitHub Pages host are counted anonymously via GoatCounter without URL query parameters or user inputs.
- **Disclaimer**: Local estimate only based on Dubai Decree 43/2013 and Law 33/2008 (DLD / RERA 2025–2026). Not official legal, RERA Rental Dispute Center (RDC), or tax advice.

## Development

```sh
node tools/icons.mjs
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```
