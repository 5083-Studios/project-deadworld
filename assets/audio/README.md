# Menu soundtrack (issues #23 and #24)

The bundled `assets/audio/menu-theme.mp3` is a tracked game asset. The release builder requires it and `assets/audio/LICENSE.md`, hashes both in the normal verified inventory, and packages them with the game rather than the launcher shell.

The menu attempts playback on initialization, after release verification when using the launcher. A browser may require a click or keyboard interaction before audible playback. The speaker icon toggles mute; the slider sets volume. Music repeats during setup with a four-second fade-in, six-second fade-out, and four seconds of silence between repetitions. Accepted final Play fades out over up to six seconds and cancels any pending repeat. The track is a placeholder to be replaced before public release (#23).

See [LICENSE.md](LICENSE.md) for provenance and usage terms. Do not add or distribute the superseded restricted Suno recording. Preserve updated provenance when replacing this asset.
