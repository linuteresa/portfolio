# Portfolio redesign: design spec

Date: 2026-10-11
Repo: linuteresa/portfolio (served at https://linuteresa.github.io/portfolio/)

## Intent

Rebuild Linu Teresa's portfolio in the editorial, multi-page style of manjush.info/work, with a page-transition wipe like the one on that site, and add a separate Photography page for her hobby.

- Audience: recruiters and hiring managers for AI/ML, software engineering and data science roles, plus anyone who follows the link to see her photography.
- Success: a visitor understands what she built and did within a minute on the Work page; clicking any nav link plays a smooth wipe; the Photography page shows her photos large and is clearly separate from the professional pages; the site stays on GitHub Pages at the same URL with no build step.
- Stated by Linu: model the site on manjush.info/work; she particularly wants the wipe effect on nav clicks; photography is a hobby and lives on its own page; light base, abandon dark variants.
- Assumptions: static hosting only; existing content is accurate and carries over; project write-ups will be redrafted in a first-person "what I actually did" voice and reviewed by Linu before publishing.

## Scope

In scope: four pages (Work, About, Photography, Contact), shared styles and scripts, the wipe transition, a photo gallery with lightbox, content migration from the current site, accessibility and mobile layout.

Out of scope: a CMS, a blog, a build toolchain (Next.js, bundlers), dark mode, analytics.

## Architecture (approach A: static multi-page)

Plain HTML, CSS and vanilla JavaScript. GSAP is loaded from a CDN (cdnjs). No build step, so GitHub Pages serves the repo as it is.

```
index.html          Work (landing page)
about.html
photography.html
contact.html
css/site.css        tokens, type, layout, components
js/site.js          nav state, year, small helpers
js/transition.js    wipe overlay and two-phase navigation
js/gallery.js       photo grid and lightbox
photos/photos.json  list of photos (file, alt text, optional caption)
photos/*.jpg        optimized images
assets/             existing resume PDF
```

Shared header (name, nav) and footer are repeated in each page. Four pages are few enough that duplication is cheaper than an include mechanism.

The existing Three.js canvas, Bootstrap Icons dependency, `styles.css` and `script.js` are removed. The old `images/` assets are kept only if still referenced.

## Pages and content

**Work (index.html).** Large two-sentence intro. Then the projects, in chronological order and numbered because the order is meaningful. Each entry: title, a short story of what Linu did and why (3-4 lines), tech as plain comma-separated text, link to the GitHub repo. Below the projects, a plain list of other work: IEEE RASSE 2023 paper (first author), courses, research internship. Projects come from the curated list in the current `script.js`. Stories are rewritten for readability and reviewed by Linu.

**About (about.html).** Her background (UMD M.S. Data Science, Accenture software engineering, Vitreous State Laboratory research internship), what she is looking for, skills grouped as plain lists, and a short note that she paints and photographs, linking to the Photography page. Existing photo (images/about/1.png) is reused.

**Photography (photography.html).** Photos in staggered columns using CSS columns, no captions unless provided in `photos.json`. Images lazy-load. Clicking a photo opens a full-screen lightbox with keyboard (arrows, Escape), swipe and button controls, focus trapping, and an accessible label. An empty `photos.json` shows a short placeholder message rather than a broken page.

**Contact (contact.html).** Email, LinkedIn, GitHub, resume PDF. Plain links, no form.

## Visual design

Palette
- Paper `#EEF1F6` background
- Ink `#1B2033` text
- Cobalt `#2446F0` accent and wipe colour
- Mist `#D5DBE8` rules and quiet surfaces
- Flash `#F5C84B` accent for the Photography page only, including its wipe

Type
- Bricolage Grotesque for headlines and project titles, set large and tight.
- Newsreader for body text, generous line height, lines under about 70 characters.
- Both loaded from Google Fonts with `display=swap`.

Layout: left-aligned throughout. Projects are ruled rows: number and title on the left, story on the right on wide screens, stacked on phones.

Principles
- The wipe is the single bold element; everything else is quiet.
- No cards with shadows, no gradients, no pill tags, no small all-caps labels above headings.
- Numbers appear only on the chronological project list.
- Photos get the space; the Photography page has almost no text.

## Wipe transition

Mechanism (adapted from observing manjush.info, with original artwork): a fixed, full-screen, non-interactive SVG overlay holds two thick, round-capped squiggle paths drawn with `stroke-dasharray` and `stroke-dashoffset`. Linu's version uses its own path shapes, drawn for this site.

Two-phase navigation across real page loads:
1. Click on an internal nav link: `transition.js` prevents the default navigation, sets `sessionStorage.wipe = 1` and the destination's accent, animates both strokes on (dashoffset to 0 while stroke width grows from 200 to 700 in SVG units) until the screen is covered, then sets `location.href`.
2. The new page loads with the overlay already covering the screen (a tiny inline script in `<head>` adds a class when the flag is set, avoiding a flash of the new page). It clears the flag and animates the strokes off their far ends, uncovering the page.

Timing and easing: about 0.7 seconds per phase, `power1.inOut`. Stroke colours: Cobalt plus Paper on Work, About and Contact; Flash plus Paper when the destination is Photography.

Fallbacks and safety: skipped when `prefers-reduced-motion` is set; if GSAP fails to load, links navigate normally; modified clicks (ctrl/cmd/middle), external links, `target=_blank`, and same-page anchors are not intercepted; a timeout ensures navigation proceeds if the animation stalls; the back/forward cache (`pageshow` persisted) resets the overlay.

## Accessibility and quality floor

Responsive from 360px wide; visible keyboard focus; text contrast meeting WCAG AA on Paper and Cobalt; alt text for every photo; lightbox traps focus and restores it on close; overlay is `aria-hidden` and never captures pointer events; reduced motion respected; semantic landmarks and one `h1` per page; per-page titles and meta descriptions; Open Graph tags.

## Deployment

Static files committed to the repo and served by GitHub Pages from the existing source. All asset paths are relative so the `/portfolio/` base path works. Photos are resized (long edge about 2000px) and compressed before commit.

## Testing

Manual checks in a browser at desktop and phone widths: every nav link wipes and lands on the right page; back and forward buttons behave; reduced-motion skips the wipe; keyboard-only navigation of nav and lightbox; no console errors; Lighthouse accessibility check; all links resolve.

## Inputs still needed from Linu

- Photos for the gallery. The Drive folder "Photos" is owned by another account and could not be listed with the connected Drive, so images must be attached in chat or provided from a connected local folder. The gallery is data-driven, so photos can also be added later by editing `photos/photos.json`.
- Review of the rewritten project stories before they go live.
