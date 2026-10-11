# Linu Teresa's portfolio

A static site: plain HTML, CSS and JavaScript (GSAP loads from a CDN). No build step. Served by GitHub Pages at https://linuteresa.github.io/portfolio/.

## Pages

- `index.html` – Work: intro, projects, experience
- `about.html` – background and skills
- `photography.html` – photo gallery with a lightbox
- `contact.html` – email, LinkedIn, GitHub, résumé

Shared code: `css/site.css` (colors, type and layout), `js/transition.js` (the wipe between pages), `js/gallery.js` (gallery and lightbox).

## Add photos

On a Mac, from this folder:

```
python3 tools/add_photos.py /path/to/your/photos
```

This converts HEIC, DNG, JPG and PNG files to web-sized JPEGs in `photos/` and lists them in `photos/photos.json`. Then open `photos/photos.json` and replace each placeholder `alt` with a short description of the photo, and add a `caption` if you like. The order in the file is the order on the page.

## Preview locally

```
python3 -m http.server 8000
```

Then open http://localhost:8000. Opening the files directly (file://) will not load the photo list.

## Changing the wipe

The two squiggle shapes live in the `<div class="wipe">` block at the bottom of each page. If you change their path data, update the matching `--len` values in `css/site.css` (the value is the path's `getTotalLength()`), and check the new shapes still cover the whole screen.
