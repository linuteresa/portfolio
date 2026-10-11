// Photo gallery and lightbox. Photos are listed in photos/photos.json:
//   [{ "src": "photos/example.jpg", "alt": "What is in the photo",
//      "caption": "Optional", "width": 1600, "height": 1067 }]
(function () {
  "use strict";

  var grid = document.getElementById("gallery");
  var empty = document.getElementById("gallery-empty");
  var dialog = document.getElementById("lightbox");
  if (!grid || !dialog) return;

  var bigImg = dialog.querySelector(".lightbox__img");
  var caption = dialog.querySelector(".lightbox__caption");
  var btnClose = dialog.querySelector(".lightbox__close");
  var btnPrev = dialog.querySelector(".lightbox__prev");
  var btnNext = dialog.querySelector(".lightbox__next");

  var photos = [];
  var current = 0;
  var opener = null;

  function showEmpty() {
    if (empty) empty.hidden = false;
  }

  function build() {
    photos.forEach(function (photo, index) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "gallery__item";
      button.setAttribute("aria-label", "Open photo " + (index + 1) + " of " + photos.length + ": " + (photo.alt || ""));

      var img = document.createElement("img");
      img.src = photo.src;
      img.alt = photo.alt || "";
      img.loading = "lazy";
      img.decoding = "async";
      if (photo.width && photo.height) {
        img.width = photo.width;
        img.height = photo.height;
      }
      button.appendChild(img);
      button.addEventListener("click", function () {
        open(index, button);
      });
      grid.appendChild(button);
    });
  }

  function show(index) {
    current = (index + photos.length) % photos.length;
    var photo = photos[current];
    bigImg.src = photo.src;
    bigImg.alt = photo.alt || "";
    caption.textContent = photo.caption || "";
    var multiple = photos.length > 1;
    btnPrev.hidden = !multiple;
    btnNext.hidden = !multiple;
    if (multiple) {
      // warm the neighbours so arrow keys feel instant
      [current - 1, current + 1].forEach(function (i) {
        var n = photos[(i + photos.length) % photos.length];
        new Image().src = n.src;
      });
    }
  }

  function open(index, trigger) {
    opener = trigger || null;
    show(index);
    document.documentElement.style.overflow = "hidden";
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    btnClose.focus();
  }

  function close() {
    if (typeof dialog.close === "function") dialog.close();
    else dialog.removeAttribute("open");
  }

  dialog.addEventListener("close", function () {
    document.documentElement.style.overflow = "";
    if (opener) opener.focus();
  });

  btnClose.addEventListener("click", close);
  btnPrev.addEventListener("click", function () {
    show(current - 1);
  });
  btnNext.addEventListener("click", function () {
    show(current + 1);
  });

  // Click on the empty area around the photo closes the viewer.
  dialog.addEventListener("click", function (event) {
    if (event.target === dialog || event.target.classList.contains("lightbox__stage")) close();
  });

  dialog.addEventListener("keydown", function (event) {
    if (event.key === "ArrowLeft") {
      event.preventDefault();
      show(current - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      show(current + 1);
    }
  });

  // Swipe left/right on touch screens.
  var startX = null;
  dialog.addEventListener(
    "touchstart",
    function (event) {
      startX = event.changedTouches[0].clientX;
    },
    { passive: true }
  );
  dialog.addEventListener(
    "touchend",
    function (event) {
      if (startX === null) return;
      var dx = event.changedTouches[0].clientX - startX;
      startX = null;
      if (Math.abs(dx) > 50 && photos.length > 1) show(current + (dx < 0 ? 1 : -1));
    },
    { passive: true }
  );

  fetch("photos/photos.json")
    .then(function (response) {
      if (!response.ok) throw new Error("photos.json " + response.status);
      return response.json();
    })
    .then(function (list) {
      photos = Array.isArray(list) ? list.filter(function (p) { return p && p.src; }) : [];
      if (!photos.length) return showEmpty();
      build();
    })
    .catch(showEmpty);
})();
