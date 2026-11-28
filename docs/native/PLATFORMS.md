# Native platforms

Linux/X11 is the measured development target. Hyprland/Wayland should use the same window shell through GPUI; fractional scaling is delegated to GPUI. If neither DISPLAY nor WAYLAND_DISPLAY is present, the app must show the no-GPU screen rather than panic. `flotilla-desktop doctor` prints display, runtime, and Mesa software Vulkan facts. Windows zip and macOS `.app` packaging scripts are unsigned and `unverified` on this Linux VM.
