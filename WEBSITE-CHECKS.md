# Website fixes — review build

Preview: http://localhost:3187 — branch `fix/website-palate`.

Implemented the concrete work in Phases 0–2 of `PLAN-website-palate-fixes.md`, plus the requested phone isometric animation. The separate visual redesign remains deferred. Nothing has been published or deployed.

## Changes

- Static robots and sitemap exports, covering all 12 indexable pages.
- A distinct canonical, title, description and social preview for every page; shared 1200 × 630 image.
- Organization and WebSite structured data, using the existing logo and company profile.
- Readable inactive grid steps and footer text, larger touch targets and stronger focus outlines.
- The EN/ES toggle has a sliding selected highlight and colour transitions, with immediate selection under reduced motion. Clicking the selected blue button switches to the other language; clicking the inactive label selects it.
- Correct comparison-list markup. The original staggered hero entrance is restored using CSS so it starts before JavaScript loads. The map is positioned before its first frame and fades in when scene data is ready; the finished still appears only for reduced motion, failed data or disabled JavaScript.
- Phones animate from the flat map into the isometric stack. The map pins after the headline; depth and position adjust to fit short screens. Reduced motion, unavailable scene data and disabled JavaScript retain the still image.
- The demo dialog keeps keyboard focus inside, closes with Escape, restores focus, scrolls on short screens and announces success/errors. Submission, the 15-second timeout, Firestore rules and the Gmail notification backend are unchanged.

## Verification

- `npm run build`: passed.
- `npm run check:export`: passed for every exported page, including self-referencing canonicals, page-specific Open Graph/Twitter metadata, schema, crawler rules and image dimensions.
- Axe accessibility: zero violations on the homepage at 390 and 1440 px, English and Spanish, at all three screening-grid states. The open demo dialog also passed in both languages.
- Chromium: demo opening, focus trapping, Escape and focus restoration on all 12 pages at phone and desktop widths. Native email validation and offline handling passed in both languages.
- Component regression checks: success, rejected writes, offline and timeout paths passed in English and Spanish. Payload fields and server timestamp are checked; pending requests cannot close the dialog. These tests mock Firestore, so they create no leads or emails.
- WebKit: animation, overflow, demo opening, native validation and Escape passed at 390 × 844, 320 × 568 and 844 × 390. Reduced-motion fallback passed. These are browser emulations, not physical-device tests.
- No-JavaScript and failed-data fallbacks passed. Phone map and noise markers clear the header, including short screens.
- Refresh regression: Chromium and WebKit, desktop and phone, both initial load and reload, with scene data deliberately delayed. Frame captures confirm the text enters before the map, the finished still never flashes, and the first scene frame is flat with upper layers hidden. Reduced-motion users bypass the entrance.
- Full-page scroll recordings and before/after screenshots are saved with the reports.
- Language-toggle checks passed on desktop and phone layouts in Chromium and WebKit, including normal/reduced motion, keyboard use, translation, storage, accessibility and demo opening. Highlight alignment also passed with larger text. The unchanged original export has the same reduced-motion hydration warning; see `/home/amol-kodange/dev/polisense-mockups/palate/toggle/NOTES.md`.
- No new lint errors. Full-repository lint has the same seven existing errors: six CommonJS import-rule errors in `functions/` and one effect/state rule error in `lib/i18n/context.tsx`.

## Performance and evidence

See [the complete results](/home/amol-kodange/dev/polisense-mockups/palate/RESULTS.md) at `/home/amol-kodange/dev/polisense-mockups/palate/RESULTS.md` for the measured results and report locations. The refresh follow-up measures **3.6 s mobile largest paint** with throttling applied directly, and **100/100 accessibility**. The entrance keeps its original timing while starting before hydration. Reports and frame captures are saved under `/home/amol-kodange/dev/polisense-mockups/palate/refresh/`.

The default Lighthouse simulation varied substantially between mobile runs, so the final comparison applies mobile network and CPU throttling directly in DevTools. Before and after use the existing and updated static exports on this machine, with the same Lighthouse settings. Results are lab measurements; production hosting and physical phones can differ.

The preview uses the same public Firebase configuration as the deployed website. Browser checks intercept writes or exercise offline handling; success/error/timeout tests mock Firestore. Actual production email delivery was not exercised.

After deployment, check the public URLs in Google's Rich Results Test and LinkedIn Post Inspector, then rerun Palate. Those services cannot inspect this local preview.

## Repeat the export check

```sh
npm run build
npm run check:export
```

The preview serves `out/`; rebuilding refreshes its content. Audit scripts and raw regression evidence are saved under `/home/amol-kodange/dev/polisense-mockups/palate/checks/`.
