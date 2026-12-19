# Cadence collection: design

Date: 2026-12-19
Status: draft, awaiting review

## 1. Purpose

A growing collection of short harmonic passages (cadences, sequences, bass patterns; 1 to 4 bars each) taken from pieces the owner is learning on piano and organ. Each passage is practised in all keys by transposing at the instrument. The collection is built into one PDF for a Kobo Sage.

The collection starts with 3 or 4 entries and grows one entry at a time. Adding an entry must not require manual typesetting.

## 2. Scope

In scope:

- a private GitHub repository `ranacrocando/kadenzen`
- an entry format (metadata, C version, original quote, analysis)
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

### 3.1 `entry.yaml`

First line: `# yaml-language-server: $schema=../../../../schema/entry.schema.json`, so editors validate and autocomplete.

| Field | Required | Meaning |
|---|---|---|
| `epoch` | yes | one of a fixed list (initially `barock`, `klassik`, `romantik`, `spaetromantik`, `moderne`); must equal the folder name |
| `composer` | yes | display name, e.g. `César Franck` |
| `piece` | yes | title with opus or catalogue number |
| `bars` | yes | `from` and `to`, integers, at most 4 bars apart; plus optional `upbeat: true` |
| `original_key` | yes | e.g. `a-moll`, from a fixed list of 24 keys |
| `mode` | yes | `dur` or `moll`; decides whether the normalized version is in C major or A minor |
| `types` | yes | one or more cadence types from a fixed list |
| `analysis` | yes | prose, e.g. "V with the 7 in the top voice and the 3 in the bass; the 7 resolves down" |
| `source` | yes | edition photographed, and IMSLP link if one was used for checking |
| `issue` | no | number of the intake issue |
| `simplified` | no | `true` if the C version deliberately differs from the original (default `false`) |
| `order` | no | integer for ordering several entries of one piece; default is `bars.from` |

Unknown keys are rejected. New epochs or cadence types are added in the schema only.

### 3.2 `normalized.ly`

The passage in C major or A minor. Under the staff: figured bass always; Roman numerals where the passage is functional. The file defines named variables (music, figures, numerals) and no `\book` or `\paper` block; layout belongs to the build.

### 3.3 `original.ly`

The literal quote in its original key, notes and essential markings only. Same variable convention.

## 4. Book

One PDF for the Kobo Sage:

1. title page
2. legend: one page explaining figured bass and Roman numerals as used in the book
3. chapters by epoch, then composer, then piece (`order`)
4. index by cadence type

One entry per screen:

```
Franck · Choral Nr. 3 a-Moll · T. 12–15          [Neapolitaner]
C version with figures and numerals
analysis prose
Original (a-Moll)
```

If an entry does not fit one screen, the original moves to the next screen. The PDF has an outline (epoch, composer, entry).

## 5. Intake

1. At the instrument: open a GitHub issue from the phone using an issue template with composer, piece, bars, photo(s), and an optional note. The template adds the label `cadence-intake`.
2. At the computer: the owner asks Claude Code to process the open intake issues. For each issue Claude downloads the photos, transcribes the bars, writes the three files, and opens one pull request per entry that closes the issue.
3. Where the piece is on IMSLP, the transcription is checked against that score. The PR names the edition compared and lists differences between the photo and IMSLP for the owner to decide.
4. CI builds a preview PDF for the PR. The owner compares it with the printed score and merges.

Photos stay in issues and are never committed to the repository.

## 6. Build

A Node script (`scripts/build.mjs`):

1. reads all `entry.yaml` files and validates them against the schema
2. sorts entries by epoch (schema order), composer, piece, `order`
3. generates one LilyPond book file that includes each entry's two `.ly` files and places the metadata and prose as markup
4. converts it with `lily-on-eink` (device `kobo-sage`, profile chosen per entry: `organ` or `piano`)

`lily-on-eink` is pinned to a release tarball as described in its README.

### 6.1 Dependency on lily-on-eink

`lily-on-eink` was built for single pieces. The first implementation step is a test of whether it handles one book with many short scores, markup blocks, a table of contents and per-score profiles. If it does not, `lily-on-eink` is extended (own spec, own release) and this repository pins the new version. This repository gets no workaround.

## 7. CI

All checks are required for merging to `main`.

Metadata:

- every `entry.yaml` validates against `schema/entry.schema.json`; errors name file and field
- `epoch` equals the epoch folder; every entry folder has exactly the three files

LilyPond:

- both files of every entry compile; any LilyPond warning fails the build (this includes bar-check failures)
- every bar is complete; the number of bars equals the `bars` range
- `normalized.ly` is in C major or A minor, matching `mode`
- `original.ly` is in `original_key`
- `original.ly` transposed to C equals `normalized.ly` note by note, unless `simplified: true`
- the whole book builds; the preview PDF is uploaded as a PR artifact

On merge to `main`: build the book and attach the PDF to the latest GitHub release. The owner downloads it and copies it to the Kobo over USB.

The check scripts have unit tests with fixture entries: one valid, and one per failure case above.

## 8. Repository rules

- private repository under the account `ranacrocando`; all git and `gh` actions use that account
- `main` accepts pull requests only; squash merge

## 9. Open points to verify during implementation

1. `lily-on-eink` and books (section 6.1).
2. Whether the Kobo Sage shows the PDF outline as navigation. If not, the printed table of contents and index carry page numbers.
3. How the note-by-note comparison is implemented (candidates: LilyPond MIDI output of both files compared after transposition, or a Scheme function inside LilyPond).
4. Whether photos attached to issues in a private repository can be downloaded with `gh` credentials.
5. The initial list of cadence types in the schema.
