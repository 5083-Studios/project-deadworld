# Menu soundtrack (issues #23 and #24)

The bundled `assets/audio/menu-theme.mp3` is a tracked game asset. The release builder requires it and `assets/audio/LICENSE.md`, hashes both in the normal verified inventory, and packages them with the game rather than the launcher shell.

The game entry displays a Continue screen after launcher verification (or directly when using the source checkout). The menu and audio remain inactive until Continue; playback is attempted synchronously in that click, in the same document. If a browser still blocks playback, subsequent menu clicks or keypresses retry. The speaker icon toggles mute; the slider sets volume. Music repeats during setup with a four-second fade-in, six-second fade-out, and four seconds of silence between repetitions. Accepted final Play fades out over up to six seconds and cancels any pending repeat. The track is a placeholder to be replaced before public release (#23).

See [LICENSE.md](LICENSE.md) for provenance and usage terms. Do not add or distribute the superseded restricted Suno recording. Preserve updated provenance when replacing this asset.
