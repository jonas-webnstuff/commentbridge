# Release Guide

This file is the concrete release runbook for CommentBridge.

## Before You Start

- Work from a clean git state.
- Make sure the final popup labels and help text match the shipped product.
- Confirm the extension still loads unpacked in Chrome and Edge.

## Release Checklist

1. Run the regression set from [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md).
2. Verify the core user flow on Chrome:
   - `Get comments`
   - `Copy text`
   - `Export JSON`
   - `Export CSV`
   - `Help`
3. Verify the same flow on Edge.
4. Check that the popup footer shows the expected version.
5. Bump the version in [manifest.json](manifest.json).
6. Reload the unpacked extension and verify the new version is shown.
7. Create a clean release zip from the extension root.
8. Store the previous stable zip so rollback is immediate.

## Packaging

Create the zip from the `CommentBridge` root and exclude junk files.

Suggested contents:

- `manifest.json`
- `src/`
- `assets/`
- Any required root files used by the extension at runtime

Do not include:

- `.git/`
- `.DS_Store`
- editor temp files
- local test artifacts

## Store Submission Notes

- Chrome Web Store and Edge Add-ons should both use the same validated package contents.
- Keep screenshots and listing text aligned with the current popup labels.
- If the popup labels change, update the store screenshots before submission.

## Rollback

If extraction quality regresses after release:

1. Unpublish or pause rollout if possible.
2. Re-upload the last known stable package.
3. Record which post types regressed so the next fix can be tested against them.