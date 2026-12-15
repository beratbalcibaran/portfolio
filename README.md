# Berat Baran Balcı · portfolio

Static site, no build step. Open `index.html` through any static server, e.g.

```bash
python3 -m http.server 8765    # then http://localhost:8765
```

| Path | What |
|---|---|
| `index.html` | Portfolio / CV page: projects, experience, publications (EN + TR, WebGL hero) |
| `kelo/index.html` | KELO Robile project page |
| `kelo/sim.html` | Browser simulator of the KELO navigation stack (3D + RViz-style map) |
| `seravip/index.html` | SERAVIP greenhouse sensor dashboard and signal chain |
| `assets/` | CSS, scripts, images, video, CV, 3D model |

Both languages live in the same pages: English is the markup, Turkish comes from the
`window.TR` table at the bottom of each page and is swapped in by `assets/site.js`.
Project cards and their detail dialogs are data in `assets/projects.js`.

## Publish for free on GitHub Pages

1. Create a public repository named `<github-user>.github.io` (or any name).
2. Push the contents of this folder to its `main` branch.
3. Repository → Settings → Pages → Source: *Deploy from a branch*, `main`, `/ (root)`.
4. The site is live at `https://<github-user>.github.io/` after a minute.

three.js, Chart.js and the fonts load from public CDNs (jsDelivr, Google Fonts).
