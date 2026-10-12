// The toolkit (skills) and the stamps (certifications).
//
// Skills: by default a plain wrapped list of tiles. On wider screens, with Matter.js loaded
// and motion allowed, the tiles drop into the box with real physics when it scrolls into
// view; with a mouse you can grab and throw them, a tap or click flicks one, and
// "Shake it up" tosses the whole pile. Category buttons dim everything else either way.
//
// Stamps: they thunk down one after another the first time they scroll into view.
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---------- skills ----------

  var box = document.querySelector("[data-toolkit]");
  var tiles = box ? Array.prototype.slice.call(box.querySelectorAll(".tile")) : [];
  var chips = Array.prototype.slice.call(document.querySelectorAll(".toolkit__filters [data-cat]"));
  var shakeBtn = document.querySelector("[data-shake]");
  var physics = null; // set once the pile is running

  chips.forEach(function (chip) {
    chip.addEventListener("click", function () {
      var cat = chip.getAttribute("data-cat");
      chips.forEach(function (c) {
        c.setAttribute("aria-pressed", String(c === chip));
      });
      tiles.forEach(function (t) {
        t.classList.toggle("is-dim", cat !== "all" && t.getAttribute("data-cat") !== cat);
      });
      if (physics && cat !== "all") physics.hop(cat);
    });
  });

  var wideEnough = window.matchMedia("(min-width: 40em)");

  if (box && tiles.length && window.Matter && !reduce && wideEnough.matches) {
    var fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
    Promise.race([fontsReady, new Promise(function (r) { setTimeout(r, 1500); })]).then(function () {
      physics = startPhysics();
    });
  }

  function startPhysics() {
    var M = window.Matter;
    box.classList.add("is-physics");

    var engine = M.Engine.create({ enableSleeping: true });
    engine.gravity.y = 1.1;
    var world = engine.world;

    var W = box.clientWidth;
    var H = box.clientHeight;
    var T = 200; // wall thickness
    var walls = [];

    function buildWalls() {
      walls.forEach(function (w) { M.Composite.remove(world, w); });
      var opts = { isStatic: true, friction: 0.6 };
      walls = [
        M.Bodies.rectangle(W / 2, H + T / 2, W + 2 * T, T, opts), // floor
        M.Bodies.rectangle(-T / 2, H / 2 - 1500, T, H + 3000, opts), // left
        M.Bodies.rectangle(W + T / 2, H / 2 - 1500, T, H + 3000, opts), // right
        M.Bodies.rectangle(W / 2, -1500 - T / 2, W + 2 * T, T, opts), // lid far above, so throws come back
      ];
      M.Composite.add(world, walls);
    }
    buildWalls();

    // One body per tile, sized from the tile's rendered size.
    var items = tiles.map(function (el) {
      return { el: el, w: el.offsetWidth, h: el.offsetHeight, body: null, cat: el.getAttribute("data-cat") };
    });

    function addBody(item, i) {
      var x = item.w / 2 + Math.random() * Math.max(1, W - item.w);
      var y = -item.h - (i % 6) * 70 - Math.random() * 60;
      item.body = M.Bodies.rectangle(x, y, item.w, item.h, {
        chamfer: { radius: 4 },
        restitution: 0.25,
        friction: 0.35,
        frictionAir: 0.012,
        density: 0.0016,
        angle: (Math.random() - 0.5) * 0.6,
      });
      item.body.plugin = { item: item };
      M.Composite.add(world, item.body);
      item.el.classList.add("is-dropped");
    }

    // Grab and throw with a mouse.
    var mouseConstraint = null;
    if (window.matchMedia("(pointer: fine)").matches) {
      var mouse = M.Mouse.create(box);
      // Matter listens for the wheel to zoom; we want the page to keep scrolling.
      ["wheel", "mousewheel", "DOMMouseScroll"].forEach(function (type) {
        box.removeEventListener(type, mouse.mousewheel);
      });
      mouseConstraint = M.MouseConstraint.create(engine, {
        mouse: mouse,
        constraint: { stiffness: 0.3, damping: 0.1, render: { visible: false } },
      });
      M.Composite.add(world, mouseConstraint);
      // Matter only looks for a body under the pointer on its next frame, so a quick
      // press-and-flick could grab a neighbour (or nothing). Pick the body right at the press.
      // (Matter's own mousedown listener was added first, so the position is already current.)
      box.addEventListener("mousedown", function () {
        M.MouseConstraint.update(mouseConstraint, M.Composite.allBodies(world));
      });
      // Matter only hears the mouse inside the box. While dragging, follow it everywhere,
      // and let go when the button is released outside the box (or the window loses focus),
      // otherwise a tile dragged out of the box stays stuck to the cursor.
      window.addEventListener("mousemove", function (e) {
        if (mouse.button === 0 && !box.contains(e.target)) mouse.mousemove(e);
      });
      window.addEventListener("mouseup", function (e) {
        if (!box.contains(e.target)) mouse.mouseup(e);
      });
      window.addEventListener("blur", function () {
        mouse.button = -1;
      });
      M.Events.on(mouseConstraint, "startdrag", function () { box.classList.add("is-grabbing"); });
      M.Events.on(mouseConstraint, "enddrag", function () { box.classList.remove("is-grabbing"); });
    }

    // A tap or quick click flicks a tile into the air.
    var downAt = null;
    box.addEventListener("pointerdown", function (e) {
      downAt = { x: e.clientX, y: e.clientY, t: performance.now() };
    });
    box.addEventListener("pointerup", function (e) {
      if (!downAt) return;
      var moved = Math.abs(e.clientX - downAt.x) + Math.abs(e.clientY - downAt.y);
      var quick = performance.now() - downAt.t < 250;
      downAt = null;
      var tile = e.target.closest && e.target.closest(".tile");
      if (!tile || moved > 6 || !quick) return;
      var item = items.filter(function (it) { return it.el === tile; })[0];
      if (item && item.body) flick(item.body, 1);
    });

    function flick(body, strength) {
      M.Sleeping.set(body, false);
      M.Body.setVelocity(body, {
        x: (Math.random() - 0.5) * 10 * strength,
        y: -(9 + Math.random() * 6) * strength,
      });
      M.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.3);
    }

    if (shakeBtn) {
      shakeBtn.hidden = false;
      shakeBtn.addEventListener("click", function () {
        items.forEach(function (it) { if (it.body) flick(it.body, 1.1); });
        wake();
      });
    }

    // ----- loop: only runs while the box is on screen -----

    var running = false;
    var visible = false;
    var dropped = false;
    var last = 0;

    function frame(now) {
      if (!running) return;
      var dt = Math.min(32, now - (last || now)) || 16.67;
      last = now;
      M.Engine.update(engine, dt);
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (!it.body) continue;
        var p = it.body.position;
        it.el.style.transform =
          "translate3d(" + (p.x - it.w / 2).toFixed(1) + "px," + (p.y - it.h / 2).toFixed(1) + "px,0) rotate(" +
          it.body.angle.toFixed(4) + "rad)";
      }
      requestAnimationFrame(frame);
    }

    function wake() {
      if (!running && visible) {
        running = true;
        last = 0;
        requestAnimationFrame(frame);
      }
    }

    function drop() {
      dropped = true;
      items.forEach(function (it, i) {
        setTimeout(function () { addBody(it, i); }, i * 45);
      });
    }

    var io = new IntersectionObserver(
      function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) {
          if (!dropped) drop();
          wake();
        } else {
          running = false;
        }
      },
      { threshold: 0.25 }
    );
    io.observe(box);

    // Keep the walls at the box's edges when the window changes size.
    var resizeTimer = 0;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        W = box.clientWidth;
        H = box.clientHeight;
        buildWalls();
        items.forEach(function (it) {
          if (!it.body) return;
          var x = Math.min(Math.max(it.body.position.x, it.w / 2), W - it.w / 2);
          M.Body.setPosition(it.body, { x: x, y: Math.min(it.body.position.y, H - it.h / 2) });
          M.Sleeping.set(it.body, false);
        });
        wake();
      }, 150);
    });

    return {
      hop: function (cat) {
        items.forEach(function (it) {
          if (it.body && it.cat === cat) {
            M.Sleeping.set(it.body, false);
            M.Body.setVelocity(it.body, { x: (Math.random() - 0.5) * 3, y: -6 - Math.random() * 3 });
          }
        });
        wake();
      },
      items: items,
    };
  }

  // ---------- stamps ----------

  var stampList = document.querySelector("[data-stamps]");
  if (stampList && window.gsap && !reduce && "IntersectionObserver" in window) {
    var stamps = stampList.querySelectorAll(".stamp");
    // Only hide them once we know we can bring them back.
    gsap.set(stamps, { opacity: 0, scale: 1.7 });
    var stampIO = new IntersectionObserver(
      function (entries) {
        if (!entries[0].isIntersecting) return;
        stampIO.disconnect();
        gsap.to(stamps, {
          opacity: 1,
          scale: 1,
          duration: 0.32,
          ease: "power4.in",
          stagger: 0.22,
          onComplete: function () { gsap.set(stamps, { clearProps: "opacity,transform,scale" }); },
        });
      },
      { threshold: 0.3 }
    );
    stampIO.observe(stampList);
  }
})();
