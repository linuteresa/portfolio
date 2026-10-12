// Draggable project reel.
//
// The track is a native horizontal scroller, so touch swipe, trackpads and arrow keys work
// out of the box. On top of that: mouse drag with momentum, previous/next buttons, a position
// counter, a progress bar, and a "Drag" circle that follows the mouse.
(function () {
  "use strict";

  var reel = document.querySelector("[data-reel]");
  if (!reel) return;

  var track = reel.querySelector(".reel__track");
  var panels = Array.prototype.slice.call(track.querySelectorAll(".panel"));
  var bar = reel.querySelector(".reel-progress__bar");
  var count = document.querySelector(".reel-count");
  var prevBtn = document.querySelector("[data-reel-prev]");
  var nextBtn = document.querySelector("[data-reel-next]");
  var cursor = document.querySelector(".reel-cursor");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!panels.length) return;

  // ----- position helpers -----

  function maxScroll() {
    return Math.max(0, track.scrollWidth - track.clientWidth);
  }

  // Scroll offset that puts panel i at the left edge (respecting the track's padding).
  function offsetOf(i) {
    var pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    return Math.min(maxScroll(), Math.max(0, panels[i].offsetLeft - pad));
  }

  function currentIndex() {
    var x = track.scrollLeft;
    if (x >= maxScroll() - 2) return panels.length - 1;
    var best = 0;
    var bestDist = Infinity;
    for (var i = 0; i < panels.length; i++) {
      var d = Math.abs(offsetOf(i) - x);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  function goTo(i) {
    i = Math.max(0, Math.min(panels.length - 1, i));
    track.scrollTo({ left: offsetOf(i), behavior: reduce ? "auto" : "smooth" });
  }

  // ----- counter, buttons, progress -----

  var ticking = false;
  function update() {
    ticking = false;
    var max = maxScroll();
    var ratio = max > 0 ? track.scrollLeft / max : 0;
    var visible = max > 0 ? track.clientWidth / track.scrollWidth : 1;
    if (bar) bar.style.transform = "scaleX(" + (visible + (1 - visible) * ratio).toFixed(4) + ")";
    if (count) count.textContent = currentIndex() + 1 + " / " + panels.length;
    if (prevBtn) prevBtn.disabled = track.scrollLeft <= 2;
    if (nextBtn) nextBtn.disabled = track.scrollLeft >= max - 2;
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  track.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  if (prevBtn) prevBtn.addEventListener("click", function () { goTo(currentIndex() - 1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { goTo(currentIndex() + 1); });
  update();

  // ----- mouse drag with momentum -----

  var down = false;
  var dragged = false;
  var startX = 0;
  var startScroll = 0;
  var lastX = 0;
  var lastT = 0;
  var velocity = 0; // px per ms, positive = moving content left
  var glideFrame = 0;

  function settle() {
    track.classList.remove("is-dragging");
    goTo(currentIndex());
  }

  function glide() {
    var v = velocity * 16; // px per frame
    if (reduce || Math.abs(v) < 1) return settle();
    (function step() {
      var before = track.scrollLeft;
      track.scrollLeft = before + v;
      v *= 0.93;
      var stuck = track.scrollLeft === before;
      if (Math.abs(v) < 0.6 || stuck) return settle();
      glideFrame = requestAnimationFrame(step);
    })();
  }

  track.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return; // touch uses native scrolling
    cancelAnimationFrame(glideFrame);
    down = true;
    dragged = false;
    startX = lastX = e.clientX;
    startScroll = track.scrollLeft;
    lastT = performance.now();
    velocity = 0;
    if (cursor) cursor.classList.add("is-pressed");
  });

  window.addEventListener("pointermove", function (e) {
    if (!down) return;
    var dx = e.clientX - startX;
    if (!dragged && Math.abs(dx) > 5) {
      dragged = true;
      track.classList.add("is-dragging");
    }
    if (!dragged) return;
    e.preventDefault();
    track.scrollLeft = startScroll - dx;
    var now = performance.now();
    var dt = now - lastT;
    if (dt > 0) velocity = 0.7 * ((lastX - e.clientX) / dt) + 0.3 * velocity;
    lastX = e.clientX;
    lastT = now;
  });

  function release() {
    if (!down) return;
    down = false;
    if (cursor) cursor.classList.remove("is-pressed");
    if (!dragged) return;
    // a pause before letting go means no throw
    if (performance.now() - lastT > 80) velocity = 0;
    glide();
  }

  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);

  // A drag must not count as a click on a link inside a panel.
  track.addEventListener(
    "click",
    function (e) {
      if (dragged) {
        e.preventDefault();
        e.stopPropagation();
        dragged = false;
      }
    },
    true
  );

  // Stop the browser's own image/link dragging from hijacking the gesture.
  track.addEventListener("dragstart", function (e) {
    e.preventDefault();
  });

  // ----- the "Drag" circle that follows the mouse -----

  if (cursor && window.matchMedia("(pointer: fine)").matches && !reduce) {
    var cx = -200;
    var cy = -200;
    var tx = -200;
    var ty = -200;
    var scale = 0.4;
    var targetScale = 0.4;
    var running = false;

    function frame() {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      scale += (targetScale - scale) * 0.2;
      cursor.style.transform = "translate3d(" + cx.toFixed(1) + "px," + cy.toFixed(1) + "px,0) scale(" + scale.toFixed(3) + ")";
      if (Math.abs(tx - cx) > 0.3 || Math.abs(ty - cy) > 0.3 || Math.abs(targetScale - scale) > 0.005) {
        requestAnimationFrame(frame);
      } else {
        running = false;
      }
    }

    function kick() {
      if (!running) {
        running = true;
        requestAnimationFrame(frame);
      }
    }

    track.addEventListener("pointermove", function (e) {
      if (e.pointerType !== "mouse") return;
      tx = e.clientX;
      ty = e.clientY;
      var overLink = !down && e.target.closest && e.target.closest("a");
      targetScale = overLink ? 0 : down ? 0.8 : 1;
      if (!cursor.classList.contains("is-visible")) {
        cx = tx;
        cy = ty;
        cursor.classList.add("is-visible");
      }
      kick();
    });

    track.addEventListener("pointerleave", function () {
      if (down) return;
      cursor.classList.remove("is-visible");
      targetScale = 0.4;
      kick();
    });

    window.addEventListener("pointerup", function () {
      targetScale = 1;
      kick();
    });
  }
})();
