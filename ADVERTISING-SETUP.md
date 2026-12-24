# KerjaMudah advertising setup

## Website (Google AdSense)
- Website loader is intentionally disabled until the real publisher ID is supplied.
- After AdSense approves the site, set `publisherId` in `frontend/adsense-config.js` to the account's `ca-pub-...` ID and keep Auto ads enabled.
- Copy the exact seller declaration supplied by AdSense into `frontend/ads.txt`; do not guess the publisher/seller line.
- Keep ads off login, registration, chat composition, payment, and other task-critical screens. Do not place ads so they resemble navigation or download buttons.

## Android (Google AdMob)
- The native AdMob SDK and ad units require the AdMob App ID and per-format Ad Unit IDs from the KerjaMudah AdMob account.
- Do not ship demo/test ad unit IDs in a production APK. Use Google's official test IDs only during development and register test devices.
- Configure consent/privacy messaging before requesting personalized ads. App Open and interstitial ads must be frequency-capped and shown only at natural breaks.
- Native feed ads should be visually distinguishable as "Iklan" and spaced between organic posts; never inflate organic post view/like/comment/share counters.

## Needed to activate revenue
1. AdSense publisher ID and site approval for the official domain.
2. AdMob Android App ID plus Banner, Native, Interstitial, and App Open Ad Unit IDs.
3. The verified `ads.txt` seller line from AdSense.
Never commit private account credentials or use made-up IDs. IDs are identifiers, not passwords; share only the IDs needed for configuration.
