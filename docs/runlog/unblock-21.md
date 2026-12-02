# unblock-21: viewers

Measured with local generated fixtures and ephemeral Postgres; no external document, media or CAD service was used.

- CAPY-435 done: the file viewer handles Markdown with Mermaid, CSV/XLSX sortable tables, sandboxed HTML, images, PDF page fixtures, native video/audio players, STL/STEP/G-code canvas projections, Source toggle and the 2 MB text cap. Tests use structurally valid local ZIP/XLSX and PDF fixtures.
- CAPY-504 done: DOCX page fixture renders as pages and Markdown rendered diff uses word-level insertions/deletions.
- CAPY-505 done: multi-track audio mode renders one waveform and Levels control per track; changing a level scales that track waveform.
- CAPY-507 done: clicking the 3D projection chooses the nearest model point and persists a pinned note through `/api/v1/viewer-notes`; reloading lists the same note.

Focused outputs: web viewer tests 5/5 passed; server viewer-notes test 1/1 passed. `pnpm -r typecheck` and `make check` results are recorded in the PR body.

Unverified: browser-native rendering fidelity for arbitrary large/commercial PDF, Office, CAD, video and audio files; no third-party renderer dependency was added.
