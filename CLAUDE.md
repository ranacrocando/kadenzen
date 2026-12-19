# Instructions for AI assistants in this repository

## Account

- Run every `gh` call and every `git push` as the GitHub account `ranacrocando`. Run `gh auth status` first and stop if the active account differs, because a wrong account would act under the wrong identity.
- Commit as `ranacrocando` with the address `179312672+ranacrocando@users.noreply.github.com`, so that no personal address enters the public history.

## Merging

- Never merge into `main` unless every check is green in `gh pr checks <n>`; never merge with failed, pending or missing checks, because `main` feeds the published book.
- Never merge into `main` unless an independent second reviewer has approved the pull request, because the author must not be the only judge of an entry.
- Always squash: `gh pr merge <n> --squash --delete-branch`. Never use a merge commit, a rebase merge or `--admin`, because the ruleset and the linear history depend on it.
- Pushing to a branch needs no reviewer.

## Releases

- Create a release only when the owner asks for one, because a release is a published edition of the book and the owner decides when it is ready.
- Name versions `vMAJOR.MINOR.PATCH`, because the workflow rejects any other tag and the title page prints the version:
  - MAJOR when the entry format or the book changes in a way that breaks existing entries or tools;
  - MINOR for new entries or new features of the checks or the book;
  - PATCH for corrections to existing entries, fixes and dependency updates.
- Confirm that `main` is green (`gh run list -R ranacrocando/kadenzen --branch main --limit 1`), because the release builds the tagged commit and a red `main` would publish a broken book.
- Create the release from `main`: `gh release create vX.Y.Z -R ranacrocando/kadenzen --target main --title vX.Y.Z --generate-notes`.
- Never move or reuse a tag, because readers and links rely on a version always meaning the same book.
- After creating the release, watch the workflow run (`gh run watch -R ranacrocando/kadenzen`) and confirm that `kadenzen-kobo-sage.pdf` is attached to the release (`gh release view vX.Y.Z -R ranacrocando/kadenzen`), because the upload happens in CI and may fail after the release exists.

## Photos

- Never commit, attach or link photos or scans from intake issues in this public repository, because the printed editions may be protected by copyright.
- Download photos only to a temporary folder outside both repositories, so they cannot be committed by accident.

## Intake procedure

Entries are requested as issues in the private repository `ranacrocando/kadenzen-intake`. Process them like this:

1. List the open requests: `gh issue list -R ranacrocando/kadenzen-intake --label cadence-intake --state open`.
2. Use one branch and one pull request in this repository per issue, so that each entry is reviewed on its own.
3. Transcribe the bars from the photos into the three entry files.
4. Cross-check the transcription against IMSLP where the piece is there, so that reading errors show up.
5. Read the licence from the copyright line of the specific IMSLP file on the work page, never from the publisher name or from a notice printed in the PDF, because only that line states the licence of that file. Fill `source`, `license` and `attribution` as described in spec section 3.5.
6. Use `cc-by-sa-4.0` as the licence of the entry when the source imposes nothing; this is the collection's convention.
7. Flag a source with a no-derivatives or unknown licence for the owner's decision in the pull request, because only the owner may decide on it.
8. Run `npm run check` and `npm run build` before opening the pull request, so that CI does not find what you could have found.
9. Name the intake issue in the pull request by number only, because a link would lead to the private photos.
10. If a photo is unreadable, comment on the intake issue what is missing, add the label `needs-photo` and skip it, so that the owner can send a better photo.
11. After the merge, close the intake issue with a comment linking the pull request, so that the request is visibly done.

## Switches the owner alone may set

- Never add `license_decision` to an entry, and never set `simplified: true`, unless the owner has stated that decision in their own words for that entry. Quote the owner's words in the pull request. Both fields switch a check off (the licence rule for no-derivatives and unknown sources, and the comparison of the normalized passage with the original), so an assistant that sets them itself would turn a failing check green without anyone having decided anything.
- When a check fails, fix the entry or ask the owner. Never switch the check off, and never edit the checks, the schema or the fixtures to make an entry pass.

## Entry format

The format is specified in `docs/superpowers/specs/2026-12-19-cadence-collection-design.md`, sections 3.1 to 3.5. Watch these traps:

- Files use `\language "deutsch"`: `h` is B and `b` is B flat, because the key names in `entry.yaml` are German.
- The figured-bass variable is `figuredBass`, because `figures` is a LilyPond keyword.
- Variable names consist of letters only, because LilyPond rejects digits in them.
- A passage that ends inside a bar is filled up with rests in both files, because the bar check requires complete bars.
- Both `.ly` files carry the comment lines `% <attribution>` and `% Lizenz: <license>`, so that the attribution travels with the source.

## New epoch or cadence type

Change `schema/entry.schema.json` (and the display-name table in `scripts/lib/book.mjs`) in the same pull request as the entry that needs it, so that the schema never lags behind the entries.

## Dependencies

When lily-on-eink lacks something, extend lily-on-eink (its own spec and release) rather than work around it here, because workarounds in this repository would hide the gap.

## Line endings

Use LF everywhere. `.gitattributes` enforces it and CI checks it, because CRLF breaks the LilyPond comparison and produces noisy diffs.
