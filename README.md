# CommentBridge

CommentBridge is a Manifest V3 browser extension for Chrome and Edge.
It extracts comments from social media pages (starting with Facebook), normalizes them to a shared payload, and lets you copy or export the result for downstream use.

## Current MVP

- Extract comments from the active Facebook tab
- Optional auto-expand of visible replies/comments before extraction
- Normalize comments to a shared schema (`schemaVersion: 1.0.0`)
- Copy bounded plain text for Kampanjpuls
- Download payload as JSON
- Download payload as CSV
- Minimal popup focused on extraction and export

## Local Setup

1. Open Chrome or Edge and go to extensions page.
2. Enable Developer mode.
3. Click "Load unpacked".
4. Select this folder (`CommentBridge`).
5. Open a Facebook post page.
6. Click the extension icon and run Get comments.

## Popup Workflow

Inside popup:

- Click Get comments
- Copy text for Kampanjpuls paste flow
- Or export the extracted payload as JSON or CSV
- Use the preview panel only when you need to inspect the normalized payload
- Use Help in the popup for a quick usage and troubleshooting reference

## Release

Minimal release flow:

1. Reload the unpacked extension and run the regression set from [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).
2. Verify `Get comments`, `Copy text`, `Export JSON`, and `Export CSV` on Chrome.
3. Verify the same flow on Edge.
4. Bump the version in [manifest.json](manifest.json).
5. Zip the extension contents for store submission, excluding local OS junk files.
6. Keep the previous stable package so rollback is immediate if extraction quality regresses.

For a more explicit step-by-step packaging flow, see [RELEASE.md](RELEASE.md).

## Production Readiness

See [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md) for the release checklist.

## Next Steps

- Add repeatable test set for extraction quality checks
- Reduce extension permissions to minimum required scope
- Add release packaging steps for Chrome Web Store and Edge Add-ons
- Add a lightweight store-assets checklist before submission


