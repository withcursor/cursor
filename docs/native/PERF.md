# Native performance

Targets: cold start under 2s, idle RSS under 250MB, 10k-event transcript interaction without materializing all rows. Measurements are produced by `flotilla-desktop bench` and must be labelled `VM, software GPU`. Initial implementation uses indexed visible ranges rather than materializing 10k rows; device numbers are filled by the final exit run.
