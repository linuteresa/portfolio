// Small shared helpers.
(function () {
  "use strict";

  // Footer year.
  var year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  // Links to a section on the same page (like Experience on the homepage) glide there.
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest("a[href*='#']");
    if (!link || link.classList.contains("skip-link")) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    if (link.origin !== location.origin || link.pathname !== location.pathname || !link.hash) return;
    var target = document.getElementById(link.hash.slice(1));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    if (history.pushState) history.pushState(null, "", link.hash);
  });
})();
