// Homepage entrance: the headline words rise in, the squiggle draws itself, the intro fades up.
// The hidden start state comes from the `hero-pending` class set in <head>; a CSS failsafe
// reveals everything after 2.5s if this script or GSAP never runs.
(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("hero-pending")) return; // reduced motion: nothing to play

  var words = document.querySelectorAll(".hero__title .w > span");
  var squiggle = document.querySelector(".hero__squiggle path");
  var foot = document.querySelector(".hero__foot");

  if (!window.gsap) {
    root.classList.remove("hero-pending");
    return;
  }

  // If we arrived through the page wipe, wait for it to start clearing first.
  var delay = root.classList.contains("wipe-cover") ? 0.55 : 0.1;
  var length = squiggle ? squiggle.getTotalLength() : 0;

  // Hand the start state from CSS to GSAP in the same frame, so nothing flashes.
  // The class goes first so GSAP doesn't read the CSS offset as a permanent position.
  root.classList.remove("hero-pending");
  if (squiggle) gsap.set(squiggle, { strokeDasharray: length, strokeDashoffset: length });
  gsap.set(words, { y: 0, yPercent: 105 });
  if (foot) gsap.set(foot, { opacity: 0, y: 18 });

  // With the silk cover on, hold the entrance until the silk starts leaving (silk.js fires
  // `silk:reveal`, or sets window.__silkDone if it bailed). The timeout is a last-resort failsafe.
  var silkWait = root.classList.contains("silk-on") && !window.__silkDone;
  var tl = gsap.timeline({ delay: delay, paused: silkWait });
  if (silkWait) {
    var go = function () { tl.play(); };
    document.addEventListener("silk:reveal", go, { once: true });
    setTimeout(go, 9000);
  }
  tl.to(words, { yPercent: 0, duration: 0.95, ease: "power3.out", stagger: 0.05 });
  if (squiggle) {
    tl.to(squiggle, { strokeDashoffset: 0, duration: 1.2, ease: "power2.inOut" }, 0.45);
  }
  if (foot) {
    tl.to(foot, { opacity: 1, y: 0, duration: 0.7, ease: "power2.out", clearProps: "transform" }, 0.7);
  }
})();
