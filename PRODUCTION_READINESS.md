# Production Readiness

This checklist is the minimum bar before treating CommentBridge as production-ready.

## P0: Must Be Done Before Release

- [ ] Lock product scope for v1: Facebook comment extraction plus copy/JSON/CSV export only.
- [ ] Run a fixed regression set of at least 20 Facebook posts.
- [ ] Record extraction quality for each post: visible count, extracted count, obvious misses, obvious duplicates.
- [ ] Define acceptance threshold for release, for example `>= 85%` of visible comments on the regression set.
- [ ] Verify popup actions on every tested post: Get comments, Copy for Clipboard, Download JSON, Download CSV.
- [ ] Confirm extension behavior on both Chrome and Edge.
- [ ] Verify extension reload and update flow so users can safely upgrade without losing core settings.

## P0: Data, Privacy, and Compliance

- [ ] Decide what personal data is stored, for how long, and by whom.
- [ ] Document whether exported files may contain personal data and how users should handle them.
- [ ] Review Facebook platform terms and internal usage policy for this extraction workflow.
- [ ] Remove any unnecessary secrets, demo tokens, or internal endpoints from the shipped package.
- [ ] Minimize extension permissions in `manifest.json` to only what is actually needed.

## P1: Product Hardening

- [ ] Add visible extension version info in the popup.
- [ ] Add a small Help/Report issue link in the popup or README.
- [ ] Add a clear empty/error state when extraction returns zero comments.
- [ ] Add a small success message for JSON and CSV export completion.
- [ ] Verify clipboard copy behavior after repeated extractions in the same browser session.
- [ ] Test long threads to ensure Kampanjpuls copy text remains within its input limits.

## P1: QA Matrix

- [ ] Test public Facebook post with short thread.
- [ ] Test public Facebook post with long thread and many replies.
- [ ] Test Swedish-language thread.
- [ ] Test English-language thread.
- [ ] Test post with many repeated short comments.
- [ ] Test post with hidden/revealed reply chains.
- [ ] Test post where Facebook shows a stale or low visible comment count.

## P1: Release Operations

- [ ] Define extension versioning scheme.
- [ ] Prepare store listing assets: icon set, screenshots, short description, privacy text.
- [ ] Create a reproducible packaging step for Chrome and Edge release bundles.
- [ ] Add a short changelog entry for every release.
- [ ] Keep a rollback-ready previous package for the last stable version.

## P2: Nice To Have After First Release

- [ ] Add `Strict` / `Loose` extraction mode toggle.
- [ ] Add optional auto-copy after successful extraction.
- [ ] Add lightweight debug export with extraction metadata.
- [ ] Add additional platform connectors only after Facebook baseline quality is stable.

## Release Decision

Do not ship if any of these are true:

- Extraction quality is inconsistent across the regression set.
- Duplicate comments are common in normal posts.
- Zero-result extractions are unexplained.
- Required permissions are broader than necessary.
- The team has no documented privacy/data-handling position.