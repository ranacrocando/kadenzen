# Kadenzen

A collection of short music passages (cadences, sequences, bass patterns) from pieces learnt on piano and organ. Each entry has a normalized version with figured bass and Roman numerals, the original quote and a short analysis. All entries are built into one PDF for a Kobo Sage.

## How a cadence gets in

A request is opened as an issue in the private intake repository `ranacrocando/kadenzen-intake`, with photos of the printed score. An AI assistant then transcribes it and opens a pull request here; after review and merge the entry is part of the next book.

## The PDF

The book is attached to each release: <https://github.com/ranacrocando/kadenzen/releases>. The newest one is always at <https://github.com/ranacrocando/kadenzen/releases/latest/download/kadenzen-kobo-sage.pdf>. Releases are cut manually by the owner and use semantic versions (`vMAJOR.MINOR.PATCH`); the version is printed on the title page. To read it on a Kobo, connect the Kobo to the computer over USB and copy `kadenzen-kobo-sage.pdf` into the Kobo's drive.

## Commands

```
npm test          # unit tests
npm run check     # check all entries
npm run build     # build out/kadenzen-kobo-sage.pdf
```

## Licence

Each entry is licensed as stated in its `entry.yaml` and printed in the book. The licence of the code is still to be chosen by the owner.
