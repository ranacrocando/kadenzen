# Cadence collection: design

Date: 2026-12-19
Status: reviewed once, awaiting owner review

## 1. Purpose

A growing collection of short harmonic passages (cadences, sequences, bass patterns; 1 to 4 bars each) taken from pieces the owner is learning on piano and organ. Each passage is practised in all keys by transposing at the instrument. The collection is built into one PDF for a Kobo Sage.

The collection starts with 3 or 4 entries and grows one entry at a time. Adding an entry must not require manual typesetting.

## 2. Scope

In scope:

- a public GitHub repository `ranacrocando/kadenzen` with the entries, the checks, CI and the released PDF
- a private GitHub repository `ranacrocando/kadenzen-intake` that holds only the intake issues with photos of printed editions, which may be protected by copyright
- an entry format (metadata, normalized version, original quote, analysis)
- an intake path from a phone photo to a merged entry
- a build that produces one Kobo Sage PDF
- CI checks for metadata and LilyPond on every pull request

Out of scope (the entry format allows adding them later):

- printed all-keys versions; transposing is the exercise
- EPUB, an A4 print version, cloud sync to the Kobo
- MIDI input
- a second book ordered by cadence type

## 3. Entry format

One folder per entry:

```
entries/<epoch>/<composer>/<slug>/
  entry.yaml
  normalized.ly
  original.ly
```

Example: `entries/romantik/franck/choral-3-t12/`.

Folder names match `[a-z0-9]+(-[a-z0-9]+)*`. `<epoch>` is the `epoch` value. `<composer>` is the surname in ASCII (`franck`, `mendelssohn`). `<slug>` is a short piece name followed by `-t<first bar>`. Folder names serve as stable identifiers and as sort keys (section 6); display text comes from `entry.yaml`.

### 3.1 `entry.yaml`

First line: `# yaml-language-server: $schema=../../../../schema/entry.schema.json`, so editors validate and autocomplete.

| Field | Required | Meaning |
|---|---|---|
| `epoch` | yes | one of a fixed list (initially `barock`, `klassik`, `romantik`, `spaetromantik`, `moderne`); must equal the epoch folder |
| `composer` | yes | display name, e.g. `César Franck` |
| `piece` | yes | title with opus or catalogue number; entries with the same `piece` string under one composer are grouped |
| `instrument` | yes | `orgel` or `klavier`; shown on the entry page |
| `bars` | yes | `from` and `to`, integers, `0 <= to - from <= 3`; optional `upbeat: true` |
| `original_key` | yes | German name, e.g. `a-moll`, `b-dur` (B flat major), `h-moll` (B minor); one of the 30 keys with up to seven sharps or flats; the mode is derived from it |
| `types` | yes | one or more cadence types from a fixed list |
| `analysis` | yes | prose, e.g. "V with the 7 in the top voice and the 3 in the bass; the 7 resolves down" |
| `source` | yes | object, see section 3.5: the edition transcribed from, its IMSLP file and its licence |
| `license` | yes | licence of this excerpt, see section 3.5 |
| `attribution` | yes | the attribution line printed under the entry, e.g. `Nach der Ausgabe von Pierre Gouin, Les Éditions Outremontaises, Montréal 2007 (IMSLP #392128)` |
| `issue` | no | number of the intake issue |
| `simplified` | no | `true` if the normalized version deliberately differs from the original (default `false`) |
| `order` | no | integer for ordering several entries of one piece; default is `bars.from` |

Unknown keys are rejected. New epochs or cadence types are added in the schema only.

Upbeat: with `upbeat: true` the music starts with a partial bar (`\partial`) before bar `from`. That partial bar is not counted in the `bars` range and is exempt from the completeness check.

### 3.2 File contract for both `.ly` files

- First line: a `\version` statement naming the LilyPond version of the pinned lily-on-eink engine. Second line: `\language "deutsch"`. Note names are German: `h` is B, `b` is B flat, `es`, `as`, `fis`. They match the key names in `entry.yaml`. CI uses that engine; there is no separate LilyPond installation.
- The file defines variables only: no `\score`, `\book`, `\paper` or `\layout`. Layout belongs to the build.
- The file contains no Scheme code and no LilyPond-in-Scheme, because Scheme could redefine the helpers of the comparison and switch it off: outside comments and double-quoted strings, every `$` is rejected, and every `#` is rejected except `##t`, `##f`, `#'symbol` (letters and hyphens only) and `#` followed by a number. Each of these must be followed by whitespace, `}`, `>` or the end of the file; Scheme strings and quoted lists or pairs (`#'(`) are not allowed, because Guile's reader and our scanner would disagree about what they contain.
- Variables: `upper` and `lower` (required), `pedal` (optional; its presence gives a third staff).
- Each of these starts with `\clef`, `\key` and `\time`, in that order; with an upbeat, `\partial` follows.

A passage that ends inside a bar (for example the final chord of a section that began with an upbeat) is filled up with rests to the end of the bar, in both files.

The figured-bass variable is called `figuredBass` because `figures` is a LilyPond keyword. Variable names consist of letters only.

### 3.3 `normalized.ly`

The passage in C major (original in a major key) or A minor (original in a minor key). "In C major" means: the `\key` statement is `\key c \major`, and the pitches equal the transposed original (section 7).

Additional variables: `figuredBass` (required, `\figuremode`) and `numerals` (optional, `\lyricmode`, one syllable per chord; present where the passage is functional).

### 3.4 `original.ly`

The literal quote in its original key, notes and essential markings only. No `figuredBass` or `numerals`.

### 3.5 Sources and licences

Every entry states where it was transcribed from and under which licence it is published. Licences are attributed per entry; the collection as a whole has no single content licence.

`source` has these fields:

| Field | Required | Meaning |
|---|---|---|
| `edition` | yes | editor, publisher, place and year, or the printed edition photographed |
| `imslp` | no | URL of the IMSLP work page |
| `imslp_file` | with `imslp` | the IMSLP file number, e.g. `392128` |
| `license` | yes | licence of the source as stated on IMSLP for that file, or `all-rights-reserved` for a printed edition under copyright, or `public-domain` |

Licence identifiers (fixed list in the schema): `public-domain`, `cc0-1.0`, `cc-by-3.0`, `cc-by-4.0`, `cc-by-sa-3.0`, `cc-by-sa-4.0`, `cc-by-nc-3.0`, `cc-by-nc-4.0`, `cc-by-nc-sa-3.0`, `cc-by-nc-sa-4.0`, `cc-by-nd-3.0`, `cc-by-nd-4.0`, `cc-by-nc-nd-3.0`, `cc-by-nc-nd-4.0`, `all-rights-reserved`, `unknown`. The entry's own `license` is one of the `cc0` and `cc-by…` identifiers without `nd`.

Rules, checked in CI:

- a share-alike source (`…-sa-…`): the entry's `license` equals `source.license`
- a non-commercial source without share-alike: the entry's `license` contains `nc`
- a no-derivatives source (`…-nd-…`) or `unknown`: the entry fails unless it has the field `license_decision` with the owner's decision as text
- any other source (`public-domain`, `cc0-1.0`, `cc-by-…`, `all-rights-reserved`): the entry's `license` is free; the convention is `cc-by-sa-4.0`
- both `.ly` files contain the comment lines `% <attribution>` and `% Lizenz: <license>`, so that the attribution travels with the source

For an IMSLP source the licence is read from the copyright line of that specific file on the work page, never inferred from the publisher or from a notice printed in the PDF.

The book prints the attribution and the licence under each entry and lists all sources and licences on its last page.

## 4. Book

One PDF for the Kobo Sage:

1. title page
2. legend: one page explaining figured bass and Roman numerals as used in the book
3. chapters by epoch, then composer, then piece
4. index by cadence type
5. sources and licences

One entry per screen:

```
Franck · Choral Nr. 3 a-Moll · T. 12–15          [Neapolitaner]
normalized version with figures and numerals
analysis prose
Original (a-Moll)
```

If an entry does not fit one screen, the original moves to the next screen. The PDF has a flat outline with one item per entry ("Barock · Daquin · Noël X · T. 7–8"); LilyPond 2.26 in lily-on-eink does not nest outline items. The table of contents and the index print page numbers.

The PDF carries the LilyPond sources it was built from as embedded files (section 6.2).

## 5. Intake

1. At the instrument: open a GitHub issue in the private repository `kadenzen-intake` from the phone, using an issue template with composer, piece, bars, instrument, photo(s), and an optional note. The template adds the label `cadence-intake`.
2. At the computer: the owner asks Claude Code to process the open intake issues. The procedure is written down in the repository's `CLAUDE.md`. For each issue Claude downloads the photos, transcribes the bars, writes the three files, and opens one pull request per entry in `kadenzen`. The pull request names the intake issue by number only; it contains no photo and no link to one. After the merge Claude closes the intake issue with a comment linking the pull request.
3. Claude determines `epoch`, `original_key`, `types`, the analysis, and the source's licence (section 3.5), and states them in the PR description for the owner to confirm. A no-derivatives or unknown licence is flagged for the owner's decision.
4. Where the piece is on IMSLP, the transcription is checked against that score. The PR names the edition compared and lists differences between the photo and IMSLP for the owner to decide.
5. If a photo is unreadable or the bars cannot be identified, Claude comments on the issue saying what is missing, adds the label `needs-photo`, and skips it.
6. CI builds a preview PDF for the PR. The owner compares it with the printed score and merges.

Photos stay in the issues of the private repository. They are never committed, never attached to anything in the public repository, and downloaded only to a temporary folder outside both repositories.

## 6. Build

A Node script (`scripts/build.mjs`):

1. reads all `entry.yaml` files and validates them against the schema
2. sorts entries by epoch (schema order), composer folder name, `piece`, `order`
3. generates one LilyPond book file. For each entry it resets the optional variables, includes `normalized.ly`, emits that score, then does the same for `original.ly`. Scores are emitted before the next include, so equal variable names in different files do not collide. Metadata and prose are placed as markup.
4. converts it with lily-on-eink (device `kobo-sage`, profile `organ` for the whole book; lily-on-eink takes one profile per conversion, and its `organ` and `piano` profiles have the same staff size and margins)

lily-on-eink is pinned to a release tarball as described in its README.

### 6.2 Embedded sources

LilyPond's `embed-source-code` option has no effect in lily-on-eink's engine (measured: it uses the Cairo backend, which ignores the option). lily-on-eink therefore gets a conversion option that attaches the input files to the PDF after rendering. This is a change in lily-on-eink with its own spec and release; this repository then pins that release and turns the option on. Until then the book is built without embedded sources.

### 6.1 Dependency on lily-on-eink

lily-on-eink (v0.1.0, LilyPond 2.26.0) already handles `\book`, `\bookpart`, several scores and top-level markup in one file, according to its design spec. Measured in `docs/findings.md`: the outline works but is flat; Scheme output reaches the log; lily-on-eink disables `\pageBreak`, so each entry is a `\bookpart`; page references work. If it does not, lily-on-eink is extended (own spec, own release) and this repository pins the new version. This repository gets no workaround.

## 7. CI

Metadata:

- every `entry.yaml` validates against `schema/entry.schema.json`; errors name file and field
- folder names follow section 3; `epoch` equals the epoch folder; every entry folder has exactly the three files

LilyPond (the check script wraps each file in a minimal `\score` to compile it):

- both files of every entry compile; any LilyPond warning fails the build (this includes bar-check failures)
- every bar is complete except a declared upbeat; the number of full bars equals `to - from + 1`
- `normalized.ly` has `\key c \major` or `\key a \minor`, matching the mode of `original_key`
- `original.ly` has the `\key` of `original_key`
- `original.ly`, transposed to the normalized key, equals `normalized.ly` unless `simplified: true`. Equal means: per variable (`upper`, `lower`, `pedal`) the same sequence of notes and rests, comparing pitch name with spelling, octave and duration. A shift of the whole passage by octaves is allowed. Articulation, dynamics and slurs are not compared.
- the whole book builds; the preview PDF is uploaded as a PR artifact

Releases are cut manually by the owner and use semantic versions `vMAJOR.MINOR.PATCH`: MAJOR when the entry format or the book changes in a way that breaks existing entries or tools, MINOR for new entries or new features of the checks or the book, PATCH for corrections to existing entries, fixes and dependency updates. A release is created from `main` with `gh release create`. The workflow runs on `pull_request`, on pushes to `main` (job `check` only) and when a release is published. For a release event, `check` first rejects a tag that is not a semantic version, then builds the tagged commit with `KADENZEN_VERSION` set to the tag, which puts "Version vX.Y.Z" on the title page. A second job, which needs `check` and has write access only to contents, attaches `kadenzen-kobo-sage.pdf` to that release. The newest PDF is always at `https://github.com/ranacrocando/kadenzen/releases/latest/download/kadenzen-kobo-sage.pdf`; the owner downloads it and copies it to the Kobo over USB. Tags are never moved or reused.

The check scripts have unit tests with fixture entries: one valid, and one per failure case above.

## 8. Repository rules

- two repositories under the account `ranacrocando`; all git and `gh` actions use that account
- `kadenzen` is public. A ruleset on `main` (committed as `.github/rulesets/main.json`, modelled on lily-on-eink's) enforces: pull requests only, the `check` check required (the job `check` of the workflow `ci`), linear history, no force push, no deletion.
- squash merge is the only merge method: the repository settings disable merge commits and rebase merging
- the repository's `CLAUDE.md` also carries the rule: before merging any pull request, Claude runs `gh pr checks` and merges only if every check is green, with `--squash`
- `kadenzen-intake` is private and holds no code: the issue form, the labels and a README

## 9. Open points to verify during implementation

1. PDF outline and log output with lily-on-eink (section 6.1).
2. Whether the Kobo Sage shows the PDF outline as navigation. If not, the printed table of contents and index carry page numbers.
3. The mechanism of the note comparison. It must preserve enharmonic spelling, which rules out comparing MIDI output; a Scheme function inside LilyPond is the candidate.
4. Whether photos attached to issues in a private repository can be downloaded with `gh` credentials.
5. The list of cadence types starts with a general set (see the implementation plan) and is extended as entries need it.
