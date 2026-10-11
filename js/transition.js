// Page-transition wipe.
//
// Two phases across real page loads:
//   1. Clicking an internal link draws two thick strokes over the page, then navigates.
//   2. The next page starts covered (see the inline script in each <head>) and the
//      strokes run off the far end to uncover it.
// Without GSAP, with reduced motion, or for any link we don't handle, navigation is normal.
(function () {
  "use strict";

  var root = document.documentElement;
  var wipe = document.querySelector(".wipe");
  var KEY = "wipe";
  var BASE = 90; // matches --wipe-base
  var FULL = 520; // matches --wipe-full
  var DURATION = 0.7;
  var STAGGER = 0.08;

  function store(value) {
    try {
      if (value === null) sessionStorage.removeItem(KEY);
      else sessionStorage.setItem(KEY, value);
    } catch (e) {
      /* storage unavailable: the wipe just won't continue on the next page */
    }
  }

  function reset() {
    root.classList.remove("wipe-cover");
    root.removeAttribute("data-wipe");
    if (wipe) {
      wipe.classList.remove("is-active");
      wipe.style.removeProperty("--wipe-accent");
      wipe.querySelectorAll("path").forEach(function (p) {
        p.style.strokeDashoffset = "";
        p.style.strokeWidth = "";
      });
    }
  }

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var canAnimate = !!(wipe && window.gsap && !reduce);

  // ----- phase 2: uncover the page we just arrived on -----
  var arrivedCovered = root.classList.contains("wipe-cover");
  if (arrivedCovered) {
    store(null);
    if (!canAnimate) {
      reset();
    } else {
      var paths = wipe.querySelectorAll("path");
      var settle = Promise.race([
        document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve(),
        new Promise(function (resolve) {
          setTimeout(resolve, 700);
        }),
      ]);
      settle.then(function () {
        gsap.set(paths, { strokeDashoffset: 0, strokeWidth: FULL });
        var lengths = Array.prototype.map.call(paths, function (p) {
          return p.getTotalLength();
        });
        if (root.getAttribute("data-wipe") === "photo") {
          wipe.style.setProperty("--wipe-accent", "var(--flash)");
        }
        wipe.classList.add("is-active");
        root.classList.remove("wipe-cover"); // the inline styles above now hold the cover
        var tl = gsap.timeline({ onComplete: reset });
        paths.forEach(function (p, i) {
          tl.to(
            p,
            { strokeDashoffset: -lengths[i], strokeWidth: BASE, duration: DURATION, ease: "power1.inOut" },
            i * STAGGER
          );
        });
      });
    }
  }

  // ----- phase 1: cover the page, then navigate -----
  var leaving = false;

  function shouldHandle(event, link) {
    if (event.defaultPrevented || event.button !== 0) return false;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
    if (link.target && link.target !== "_self") return false;
    if (link.hasAttribute("download")) return false;
    if (link.origin !== location.origin) return false;
    if (link.pathname === location.pathname && link.search === location.search) return false;
    return true;
  }

  function goTo(url) {
    window.location.href = url;
  }

  if (canAnimate) {
    document.addEventListener("click", function (event) {
      var link = event.target.closest && event.target.closest("a[href]");
      if (!link || leaving || !shouldHandle(event, link)) return;

      event.preventDefault();
      leaving = true;

      var toPhotos = /photography(\.html)?$/.test(link.pathname);
      store(toPhotos ? "photo" : "default");
      wipe.style.setProperty("--wipe-accent", toPhotos ? "var(--flash)" : "var(--cobalt)");

      var paths = wipe.querySelectorAll("path");
      var navigated = false;
      function finish() {
        if (navigated) return;
        navigated = true;
        goTo(link.href);
      }
      setTimeout(finish, (DURATION + STAGGER) * 1000 + 1200); // never get stuck

      wipe.classList.add("is-active");
      var tl = gsap.timeline({ onComplete: finish });
      paths.forEach(function (p, i) {
        tl.fromTo(
          p,
          { strokeDashoffset: p.getTotalLength(), strokeWidth: BASE },
          { strokeDashoffset: 0, strokeWidth: FULL, duration: DURATION, ease: "power1.inOut" },
          i * STAGGER
        );
      });
    });
  }

  // Coming back through the browser's back/forward cache: clear any leftover overlay.
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) {
      leaving = false;
      store(null);
      reset();
      wipe && wipe.style.removeProperty("--wipe-accent");
    }
  });
})();
