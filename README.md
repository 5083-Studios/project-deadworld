# Project Deadworld

Earthwalk is an Earth-scale browser simulation with desktop and WebXR controls. The application uses native JavaScript modules and runs directly from static files.

## Run locally

From the repository root, run `python -m http.server 8000` and open http://localhost:8000/. For headset testing, serve the repository root over HTTPS and open it in the Quest browser.

## Project layout

| Location | Responsibility |
| --- | --- |
| `index.html`, `styles/` | Page structure and presentation |
| `src/main.js` | Browser entry point |
| `src/world.js` | Simulation loop, movement, desktop input and XR sessions |
| `src/simulation/` | Sky coordinates and simulation clock |
| `src/rendering/` | WebGL renderer, Canvas fallback and shared asset URLs |
| `src/ui/` | Desktop controls and coordinate entry |
| `assets/` | Ground textures and astronomical catalogs with their license |

## Contributing

Use relative ES module imports with explicit file extensions. Keep sky calculations shared between renderers. Group new assets by type and keep attribution with the files. When changing movement or time controls, check desktop and immersive input paths. For rendering changes, exercise both WebGL and the Canvas fallback.
