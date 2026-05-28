# engram-visor

![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white) ![Three.js](https://img.shields.io/badge/Three.js-000000?logo=threedotjs&logoColor=white) ![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white) ![Node.js](https://img.shields.io/badge/Node.js-339933?logo=nodedotjs&logoColor=white) ![OpenSpec](https://img.shields.io/badge/OpenSpec-enforced-blueviolet) ![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)

> A 3D galaxy/nebula visualizer for browsing the persistent AI-agent memory stored
> by **[engram](https://github.com/Gentleman-Programming/engram)** — observations
> as stars, topics as galaxies, sessions as orbital rings, conflicts as ley-lines.

`engram-visor` is a companion web UI for the **engram** project
(<https://github.com/Gentleman-Programming/engram>) — engram itself is the
persistent-memory backend for AI coding agents (Claude Code, Cursor, OpenCode,
etc.) that stores observations in SQLite + FTS5. This visualizer pulls that
data over engram's HTTP API and lets you fly through it in 3D in your browser.

---

## What it shows

Engram's memory model has four primary entities. The viz maps each to a
visual primitive:

| Engram entity | Visualizer mapping |
|---|---|
| **Observation** (a memory) | A glowing point — the basic "memory slot" |
| **Topic** (category) | A galaxy / nebula cluster in 3D space |
| **Session** (work unit) | A concentric orbital ring, colored by recency |
| **Conflict relation** | A bright edge between two conflicting observations |

Hover a point → see the observation's title and `what/why/where/learned`
metadata. Click → focus the camera and reveal its session + topic.

---

## Quick start

Requires **Node.js ≥ 20** and a running **engram** instance reachable over HTTP.

```bash
# 1. Clone and install
git clone https://github.com/arananet/engram-visor.git
cd engram-visor
bash setup.sh        # installs OpenSpec git hooks
npm install

# 2. Point at your engram HTTP API and launch the dev server
export VITE_ENGRAM_API_URL="http://localhost:8080"
npm run dev          # http://localhost:5173

# 3. (optional) production build
npm run build && npm run preview
```

If you don't have engram running yet, see the upstream
[engram README](https://github.com/Gentleman-Programming/engram) for install
and `engram serve` instructions.

---

## Usage

1. Open <http://localhost:5173>.
2. Enter your engram HTTP API URL in the top-right panel (defaults to
   `VITE_ENGRAM_API_URL`).
3. Click **Connect**. The scene populates with one nebula per topic and one
   star per observation.
4. **Mouse:** drag to orbit, scroll to zoom, right-drag to pan.
5. **Hover** a star to see its title and metadata.
6. **Click** a star to focus the camera; the side panel shows full
   observation content and links to its conflict-related siblings.
7. **Filter bar:** scope by topic, session window, or full-text search
   (passes through to engram's FTS5 index).

---

## Architecture

```mermaid
flowchart LR
    A[engram HTTP API<br/>SQLite + FTS5] -->|JSON| B[engramClient<br/>fetch wrapper]
    B --> C[layoutEngine<br/>topic clusters + session rings]
    C --> D[sceneBuilder<br/>Three.js Points/Lines/Sprites]
    D --> E[CanvasRenderer<br/>OrbitControls + raycaster]
    E --> F((User))
    F -->|hover/click| G[InfoPanel<br/>vanilla DOM]
    G -->|filter/search| B
```

---

## Contributing

This project uses **OpenSpec** for spec-driven development — every feature
or bugfix starts with a spec file under `.openspec/specs/`. See
[`docs/OPENSPEC.md`](docs/OPENSPEC.md) for the full workflow, or
[`CONTRIBUTING.md`](CONTRIBUTING.md) for the contributor checklist.

---

## Documentation

| Topic | Where |
|---|---|
| Spec-driven workflow | [`docs/OPENSPEC.md`](docs/OPENSPEC.md) |
| Branch protection setup | [`docs/BRANCH_PROTECTION.md`](docs/BRANCH_PROTECTION.md) |
| Architecture decisions | [`docs/adr/`](docs/adr/) |
| Security policy | [`SECURITY.md`](SECURITY.md) |
| Support channels | [`SUPPORT.md`](SUPPORT.md) |
| Release history | [`CHANGELOG.md`](CHANGELOG.md) |

---

## Credits

- **engram** memory backend by [Gentleman-Programming](https://github.com/Gentleman-Programming/engram).
- Visualizer built with [Three.js](https://threejs.org/) and [Vite](https://vitejs.dev/).

---

## License

[MIT](LICENSE)

---

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/H2H51MPWG)
