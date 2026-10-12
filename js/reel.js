// Project reel.
//
// Two modes:
//  - Pinned (computer with a mouse, wide window, GSAP ScrollTrigger loaded, motion allowed):
//    the section holds at the top of the screen and scrolling the page moves the projects
//    sideways. The page's scroll position is the single source of truth; drag, buttons,
//    keys and trackpad swipes all move the page, and the reel follows.
//  - Native (phones, narrow windows, reduced motion, or no GSAP): a horizontal scroller with
//    swipe, mouse drag with momentum, buttons and arrow keys.
// Both modes share the counter, progress bar and the "Drag" circle.
(function () {
  "use strict";

  var reel = document.querySelector("[data-reel]");
  if (!reel) return;

  var work = reel.closest(".work") || reel;
  var track = reel.querySelector(".reel__track");
  var panels = Array.prototype.slice.call(track.querySelectorAll(".panel"));
  var bar = reel.querySelector(".reel-progress__bar");
  var count = document.querySelector(".reel-count");
  var hint = document.querySelector(".reel-hint");
  var prevBtn = document.querySelector("[data-reel-prev]");
  var nextBtn = document.querySelector("[data-reel-next]");
  var cursor = document.querySelector(".reel-cursor");
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (!panels.length) return;

  var pinned = false;
  var trigger = null; // ScrollTrigger instance while pinned

  // ----- geometry -----

  function maxScroll() {
    return Math.max(0, track.scrollWidth - track.clientWidth);
  }

  // Scroll offset that puts panel i at the left edge (respecting the track's padding).
  function offsetOf(i) {
    var pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
    return Math.min(maxScroll(), Math.max(0, panels[i].offsetLeft - pad));
  }

  // Distinct places the reel can rest. The last few panels can't all reach the left edge,
  // so several of them share the final stop; listing each stop once is what makes
  // "previous" work from the end.
  function stops() {
    var list = [];
    for (var i = 0; i < panels.length; i++) {
      var o = offsetOf(i);
      if (!list.length || o - list[list.length - 1] > 2) list.push(o);
    }
    return list;
  }

  function nearestStop(x) {
    var s = stops();
    var best = s[0];
    for (var i = 1; i < s.length; i++) if (Math.abs(s[i] - x) < Math.abs(best - x)) best = s[i];
    return best;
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

  // Where the reel is heading (the pinned mode animates toward it), else where it is.
  var targetX = null;
  function position() {
    return targetX !== null ? targetX : track.scrollLeft;
  }

  // ----- moving the reel -----

  // Page scroll position that shows reel offset x, while pinned.
  function pageYFor(x) {
    var max = maxScroll() || 1;
    return trigger.start + (x / max) * (trigger.end - trigger.start);
  }

  function setX(x, smooth) {
    x = Math.max(0, Math.min(maxScroll(), x));
    if (pinned && trigger) {
      window.scrollTo({ top: pageYFor(x), behavior: smooth && !reduce ? "smooth" : "auto" });
    } else {
      track.scrollTo({ left: x, behavior: smooth && !reduce ? "smooth" : "auto" });
    }
  }

  function step(direction) {
    var x = position();
    var s = stops();
    var target = null;
    if (direction > 0) {
      for (var i = 0; i < s.length; i++) if (s[i] > x + 2) { target = s[i]; break; }
    } else {
      for (var j = s.length - 1; j >= 0; j--) if (s[j] < x - 2) { target = s[j]; break; }
    }
    if (target !== null) setX(target, true);
  }

  function goToPanel(i) {
    setX(offsetOf(Math.max(0, Math.min(panels.length - 1, i))), true);
  }

  // ----- counter, buttons, progress -----

  var ticking = false;
  function update() {
    ticking = false;
    var max = maxScroll();
    var x = track.scrollLeft;
    var ratio = max > 0 ? x / max : 0;
    var visible = max > 0 ? track.clientWidth / track.scrollWidth : 1;
    if (bar) bar.style.transform = "scaleX(" + (visible + (1 - visible) * ratio).toFixed(4) + ")";
    if (count) count.textContent = currentIndex() + 1 + " / " + panels.length;
    var at = position();
    if (prevBtn) prevBtn.disabled = at <= 2;
    if (nextBtn) nextBtn.disabled = at >= max - 2;
  }

  function requestUpdate() {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  }

  track.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  if (prevBtn) prevBtn.addEventListener("click", function () { step(-1); });
  if (nextBtn) nextBtn.addEventListener("click", function () { step(1); });

  // ----- keyboard (focused reel) -----

  track.addEventListener("keydown", function (e) {
    if (e.target !== track) return;
    var keys = { ArrowRight: 1, ArrowLeft: -1, PageDown: 1, PageUp: -1 };
    if (e.key in keys) {
      e.preventDefault();
      step(keys[e.key]);
    } else if (e.key === "Home") {
      e.preventDefault();
      setX(0, true);
    } else if (e.key === "End") {
      e.preventDefault();
      setX(maxScroll(), true);
    }
  });

  // Tabbing to a link in a panel that's off to the side brings that panel into view.
  track.addEventListener("focusin", function (e) {
    var panel = e.target.closest && e.target.closest(".panel");
    if (!panel || !pinned) return;
    var i = panels.indexOf(panel);
    requestAnimationFrame(function () {
      // the browser may have nudged the hidden overflow; put it back in line with the page
      goToPanel(i);
    });
  });

  // ----- mouse drag -----

  var down = false;
  var dragged = false;
  var startX = 0;
  var startScroll = 0;
  var lastX = 0;
  var lastT = 0;
  var velocity = 0; // px per ms, positive = content moving left
  var glideFrame = 0;

  function settleNative() {
    track.classList.remove("is-dragging");
    setX(nearestStop(track.scrollLeft), true);
  }

  function glideNative() {
    var v = velocity * 16; // px per frame
    if (reduce || Math.abs(v) < 1) return settleNative();
    (function frame() {
      var before = track.scrollLeft;
      track.scrollLeft = before + v;
      v *= 0.93;
      if (Math.abs(v) < 0.6 || track.scrollLeft === before) return settleNative();
      glideFrame = requestAnimationFrame(frame);
    })();
  }

  track.addEventListener("pointerdown", function (e) {
    if (e.pointerType !== "mouse" || e.button !== 0) return; // touch uses native scrolling
    cancelAnimationFrame(glideFrame);
    down = true;
    dragged = false;
    startX = lastX = e.clientX;
    startScroll = position();
    lastT = performance.now();
    velocity = 0;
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
    if (pinned) setX(startScroll - dx, false);
    else track.scrollLeft = startScroll - dx;
    var now = performance.now();
    var dt = now - lastT;
    if (dt > 0) velocity = 0.7 * ((lastX - e.clientX) / dt) + 0.3 * velocity;
    lastX = e.clientX;
    lastT = now;
  });

  function release() {
    if (!down) return;
    down = false;
    if (!dragged) return;
    if (performance.now() - lastT > 80) velocity = 0; // paused before letting go: no throw
    if (pinned) {
      track.classList.remove("is-dragging");
      var thrown = position() + velocity * 260;
      setX(nearestStop(thrown), true);
    } else {
      glideNative();
    }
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

  track.addEventListener("dragstart", function (e) {
    e.preventDefault();
  });

  // ----- pinned mode: page scroll drives the reel -----

  if (window.gsap && window.ScrollTrigger && !reduce) {
    gsap.registerPlugin(ScrollTrigger);
    var mm = gsap.matchMedia();

    mm.add("(min-width: 56em) and (pointer: fine)", function () {
      pinned = true;
      work.classList.add("is-pinned");
      track.classList.add("is-pinned");
      if (hint) hint.textContent = "Scroll, drag or use the arrows";

      trigger = ScrollTrigger.create({
        trigger: work,
        start: "top top",
        end: function () {
          return "+=" + Math.max(1, maxScroll());
        },
        pin: true,
        anticipatePin: 1,
        invalidateOnRefresh: true,
        onUpdate: function (self) {
          targetX = self.progress * maxScroll();
          gsap.to(track, {
            scrollLeft: targetX,
            duration: down && dragged ? 0.12 : 0.5,
            ease: "power3.out",
            overwrite: true,
            onComplete: function () {
              targetX = null;
              requestUpdate();
            },
          });
          requestUpdate();
        },
        snap: {
          snapTo: function (progress) {
            var max = maxScroll();
            if (!max || down) return progress;
            return nearestStop(progress * max) / max;
          },
          duration: { min: 0.2, max: 0.6 },
          delay: 0.15,
          ease: "power1.inOut",
        },
      });

      // Sideways trackpad swipes over the reel move the page instead of fighting it.
      function onWheel(e) {
        if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
          e.preventDefault();
          window.scrollBy(0, e.deltaX);
        }
      }
      track.addEventListener("wheel", onWheel, { passive: false });

      requestUpdate();

      return function () {
        pinned = false;
        targetX = null;
        trigger = null;
        work.classList.remove("is-pinned");
        track.classList.remove("is-pinned");
        track.removeEventListener("wheel", onWheel);
        if (hint) hint.textContent = "Drag, swipe or use the arrows";
        requestUpdate();
      };
    });

    // Arriving at index.html#experience: the pinned section adds height after the browser
    // has already jumped, so jump again once the layout is final.
    window.addEventListener("load", function () {
      ScrollTrigger.refresh();
      if (location.hash) {
        var target = document.getElementById(location.hash.slice(1));
        if (target) target.scrollIntoView({ block: "start" });
      }
    });
  }

  update();

  // ----- the "Drag" circle that follows the mouse -----

  if (cursor && window.matchMedia("(pointer: fine)").matches && !reduce) {
    var cx = -200;
    var cy = -200;
    var tx = -200;
    var ty = -200;
    var scale = 0.4;
    var targetScale = 0.4;
    var running = false;

    var frame = function () {
      cx += (tx - cx) * 0.22;
      cy += (ty - cy) * 0.22;
      scale += (targetScale - scale) * 0.2;
      cursor.style.transform =
        "translate3d(" + cx.toFixed(1) + "px," + cy.toFixed(1) + "px,0) scale(" + scale.toFixed(3) + ")";
      if (Math.abs(tx - cx) > 0.3 || Math.abs(ty - cy) > 0.3 || Math.abs(targetScale - scale) > 0.005) {
        requestAnimationFrame(frame);
      } else {
        running = false;
      }
    };

    var kick = function () {
      if (!running) {
        running = true;
        requestAnimationFrame(frame);
      }
    };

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
