# L1 landing preview acceptance

Date: 2026-12-01
Status: Technical online preview accepted; public launch pending.
Deployed source commit: 1ddc7fb7b62176331743f1ad32b874ee92eadd82
Preview URL: https://zrihtan-landing-preview.onrender.com/

## Deployment

- Render Static Site: zrihtan-landing-preview.
- Project/environment: ZRIHTAN / Staging.
- Branch: development.
- Root directory: landing.
- Build: node --test tests/*.test.mjs && node scripts/build.mjs
- Publish directory: dist.
- Node.js: 24.22.1.
- Auto-Deploy: Off, confirmed by operator.
- Render build: 18 tests passed; 11 HTML pages generated.

## Confirmed checks

Evidence: operator-provided build logs, HTTP outputs and visual checks.

- Local frontend build passed.
- Optimized brand assets passed size checks.
- Logo, brand dot and favicon visually accepted.
- Mobile layout accepted locally and online.
- Croatian and English navigation passed.
- Article loading and browser refresh passed.
- Contact action opens an email draft to info@zrihtan.com.
- GET / returns 200 with text/html.
- GET /en/ returns 200 with text/html.
- GET /provjera-404 returns 404 with text/html.
- All three GET responses include X-Robots-Tag: noindex, nofollow.
- robots.txt contains User-agent: * and Disallow: /.
- Custom 404 page visually confirmed.

The earlier HEAD response differed from GET. The subsequent GET checks
confirmed the HTML error page and expected robots header.

## Release boundaries

- This acceptance covers the online preview, not the commercial launch.
- Preview is publicly reachable; noindex is not access control.
- Main-domain connection and indexing activation are not part of this acceptance.
- Provider identity and legal/information pages remain pending in L2.
- No database migrations or application API changes were required.
- No payment activation or automated message sending was performed.
- The 404 return-to-home button has not been separately confirmed in the report.

## Next planned work

Proceed to L2: provider information and documentation.
Keep unresolved provider details explicitly pending.
Retain preview indexing restrictions until the public-release review.
