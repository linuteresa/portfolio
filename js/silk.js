// Silk page (homepage only): a sheet of silk covers the hero when the page loads.
// Grab it and pull, or just wait, and it gets yanked off to a corner, revealing the hero.
//
// The cloth is a small verlet simulation (pinned along the top like a curtain) drawn with WebGL.
// The `silk-on` class is set in <head> only when this should play: no reduced motion, and not
// arriving through the page wipe. Whatever goes wrong, finish() releases the hero entrance
// (home.js waits for `silk:reveal` or window.__silkDone) and removes everything we added.
(function () {
  "use strict";

  var root = document.documentElement;
  if (!root.classList.contains("silk-on")) { window.__silkDone = true; return; }

  var COLS = 34, ROWS = 22, N = COLS * ROWS;
  var ITER = 12, GRAV = 760, DAMP = 0.992, Z_SPRING = 2.2;
  var IDLE_FIRST = 3800, IDLE_AFTER = 2400;   // ms before it drifts away by itself
  var GATHER_MS = 1500, FADE_AT = 1350;        // ms into the pull-off (quick, after a drag)
  var SLOW_GATHER_MS = 3600;                   // double-tap: slow enough to watch the silk travel
  var gatherMs = GATHER_MS, fadeAt = FADE_AT;

  var canvas = document.createElement("canvas");
  canvas.className = "silk-canvas";
  canvas.setAttribute("aria-hidden", "true");
  var gl = null;
  try {
    gl = canvas.getContext("webgl", { antialias: true, alpha: true }) ||
         canvas.getContext("experimental-webgl");
  } catch (e) { gl = null; }
  if (!gl) { bail(); return; }

  function bail() {
    root.classList.remove("silk-on", "silk-active");
    announce();
  }

  function announce() {
    if (window.__silkDone) return;
    window.__silkDone = true;
    document.dispatchEvent(new Event("silk:reveal"));
  }

  // ---------- state ----------
  var W = 0, H = 0, dpr = 1, cellX = 0, cellY = 0, left = 0, top = 0;
  var px = new Float32Array(N), py = new Float32Array(N), pz = new Float32Array(N);
  var qx = new Float32Array(N), qy = new Float32Array(N), qz = new Float32Array(N); // previous
  var fix = new Uint8Array(N);        // 1 = held in place (top-row pins, anchors, grabbed point)
  var cA = [], cB = [], cR = [], cK = [];
  var state = "hold";                 // hold -> gather -> gone
  var grab = -1, gx = 0, gy = 0, p0x = 0, p0y = 0, dragging = false;
  var anchors = [], gatherT0 = 0, gatherDir = 1, lastTap = 0, tapX = 0, tapY = 0;
  var idleTimer = 0, raf = 0, last = 0, acc = 0, clock = 0, announced = false;

  // ---------- UI bits ----------
  var hint = document.createElement("p");
  hint.className = "silk-hint";
  hint.setAttribute("aria-hidden", "true");
  var touch = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  hint.textContent = touch ? "Swipe or double-tap to open" : "Drag or double-click to open";
  var skip = document.createElement("button");
  skip.type = "button";
  skip.className = "silk-skip";
  skip.textContent = "Skip";

  // ---------- GL ----------
  var VERT =
    "attribute vec3 aPos; attribute vec2 aUv; attribute vec3 aNor;" +
    "uniform vec2 uView; varying vec2 vUv; varying vec3 vNor;" +
    "void main(){" +
    "  float persp = 1.0 / (1.0 - aPos.z * 0.0007);" +
    "  vec2 c = (aPos.xy - uView * 0.5) * persp;" +
    "  gl_Position = vec4(c.x / (uView.x * 0.5), -c.y / (uView.y * 0.5)," +
    "                     clamp(-aPos.z / 1500.0, -0.99, 0.99), 1.0);" +
    "  vUv = aUv; vNor = aNor;" +
    "}";
  var FRAG =
    "precision mediump float; varying vec2 vUv; varying vec3 vNor;" +
    "void main(){" +
    "  vec3 n = normalize(vNor);" +
    "  vec3 V = vec3(0.0, 0.0, 1.0);" +
    "  if (dot(n, V) < 0.0) n = -n;" +
    "  vec3 L = normalize(vec3(-0.45, -0.55, 0.75));" +
    "  float d = max(dot(n, L), 0.0);" +
    "  float s1 = pow(max(dot(n, normalize(L + V)), 0.0), 28.0);" +
    "  float s2 = pow(max(dot(n, normalize(vec3(0.6, 0.3, 0.7) + V)), 0.0), 12.0);" +
    "  vec3 base = mix(vec3(0.14, 0.27, 0.94), vec3(0.30, 0.46, 1.0), vUv.y);" +
    "  vec3 col = mix(vec3(0.03, 0.07, 0.32), base, 0.30 + 0.70 * d);" +
    "  col += vec3(0.85, 0.90, 1.0) * (s1 * 0.60 + s2 * 0.20);" +
    "  col += (1.0 - abs(n.z)) * 0.08;" +
    "  gl_FragColor = vec4(col, 1.0);" +
    "}";

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }

  var prog, posBuf, norBuf, uView;
  var posData = new Float32Array(N * 3), norData = new Float32Array(N * 3);
  var idxCount = 0;

  try {
    prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link failed");
    gl.useProgram(prog);

    var uv = new Float32Array(N * 2);
    for (var j = 0; j < ROWS; j++) {
      for (var i = 0; i < COLS; i++) {
        uv[(j * COLS + i) * 2] = i / (COLS - 1);
        uv[(j * COLS + i) * 2 + 1] = j / (ROWS - 1);
      }
    }
    var idx = new Uint16Array((COLS - 1) * (ROWS - 1) * 6), k = 0;
    for (j = 0; j < ROWS - 1; j++) {
      for (i = 0; i < COLS - 1; i++) {
        var a = j * COLS + i, b = a + 1, c = a + COLS, d = c + 1;
        idx[k++] = a; idx[k++] = b; idx[k++] = c;
        idx[k++] = b; idx[k++] = d; idx[k++] = c;
      }
    }
    idxCount = idx.length;

    function attr(name, size, data, usage) {
      var buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, data, usage);
      var loc = gl.getAttribLocation(prog, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
      return buf;
    }
    posBuf = attr("aPos", 3, posData, gl.DYNAMIC_DRAW);
    attr("aUv", 2, uv, gl.STATIC_DRAW);
    norBuf = attr("aNor", 3, norData, gl.DYNAMIC_DRAW);
    var ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    uView = gl.getUniformLocation(prog, "uView");
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
  } catch (err) {
    bail();
    return;
  }

  // ---------- cloth ----------
  function layout() {
    cellX = (W * 1.06) / (COLS - 1);
    cellY = (H * 1.08) / (ROWS - 1);
    left = -W * 0.03;
    top = -H * 0.02;
    for (var j = 0; j < ROWS; j++) {
      for (var i = 0; i < COLS; i++) {
        var n = j * COLS + i;
        px[n] = qx[n] = left + i * cellX;
        py[n] = qy[n] = top + j * cellY;
        pz[n] = qz[n] = 0;
        fix[n] = j === 0 ? 1 : 0;
      }
    }
    cA.length = cB.length = cR.length = cK.length = 0;
    function link(a, b, stiff) {
      var dx = px[b] - px[a], dy = py[b] - py[a];
      cA.push(a); cB.push(b); cR.push(Math.sqrt(dx * dx + dy * dy)); cK.push(stiff);
    }
    for (j = 0; j < ROWS; j++) {
      for (i = 0; i < COLS; i++) {
        var m = j * COLS + i;
        if (i < COLS - 1) link(m, m + 1, 1);
        if (j < ROWS - 1) link(m, m + COLS, 1);
        if (i < COLS - 1 && j < ROWS - 1) { link(m, m + COLS + 1, 0.8); link(m + 1, m + COLS, 0.8); }
        if (i < COLS - 2) link(m, m + 2, 0.25);   // bend resistance keeps it silky, not crumpled
        if (j < ROWS - 2) link(m, m + 2 * COLS, 0.25);
      }
    }
  }

  function step(dt) {
    var g = GRAV * dt * dt, dd = dt * dt;
    var windAmp = state === "gather" ? 190 : 62;
    var n, vx, vy, vz, wind;
    for (n = 0; n < N; n++) {
      if (fix[n]) continue;
      vx = (px[n] - qx[n]) * DAMP; vy = (py[n] - qy[n]) * DAMP; vz = (pz[n] - qz[n]) * DAMP;
      qx[n] = px[n]; qy[n] = py[n]; qz[n] = pz[n];
      wind = Math.sin(clock * 1.4 + px[n] * 0.005 + py[n] * 0.004) * windAmp +
             Math.sin(clock * 0.8 - py[n] * 0.007 + 1.3) * windAmp * 0.65;
      px[n] += vx;
      py[n] += vy + g;
      pz[n] += vz + (wind - pz[n] * Z_SPRING) * dd;
    }
    applyHeld();
    for (var it = 0; it < ITER; it++) {
      solve();
      applyHeld();
    }
  }

  function applyHeld() {
    if (grab >= 0) {
      px[grab] = qx[grab] = gx;
      py[grab] = qy[grab] = gy;
      pz[grab] = qz[grab] = 70;
    }
    if (state === "gather") {
      var u = (performance.now() - gatherT0) / 1000;
      var tx = gatherDir > 0 ? W + (W + H) * 0.8 : -(W + H) * 0.8;
      var ty = -(W + H) * 0.7;
      for (var r = 0; r < anchors.length; r++) {
        var an = anchors[r];
        var l = Math.min(Math.max((u - 0.05 * r) / (gatherMs / 1000), 0), 1);
        var e = l < 0.5 ? 4 * l * l * l : 1 - Math.pow(-2 * l + 2, 3) / 2;
        var o = (r - 2) * 10;
        px[an.i] = qx[an.i] = an.x + (tx + o - an.x) * e;
        py[an.i] = qy[an.i] = an.y + (ty + o - an.y) * e;
        pz[an.i] = qz[an.i] = 0;
      }
    }
  }

  function solve() {
    for (var k = 0; k < cA.length; k++) {
      var a = cA[k], b = cB[k];
      var wa = fix[a] ? 0 : 1, wb = fix[b] ? 0 : 1, ws = wa + wb;
      if (!ws) continue;
      var dx = px[b] - px[a], dy = py[b] - py[a], dz = pz[b] - pz[a];
      var d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
      var diff = (d - cR[k]) / d * cK[k];
      var fa = diff * wa / ws, fb = diff * wb / ws;
      px[a] += dx * fa; py[a] += dy * fa; pz[a] += dz * fa;
      px[b] -= dx * fb; py[b] -= dy * fb; pz[b] -= dz * fb;
    }
  }

  function draw() {
    var i, j, n;
    for (j = 0; j < ROWS; j++) {
      for (i = 0; i < COLS; i++) {
        n = j * COLS + i;
        posData[n * 3] = px[n]; posData[n * 3 + 1] = py[n]; posData[n * 3 + 2] = pz[n];
        var l = j * COLS + Math.max(i - 1, 0), r = j * COLS + Math.min(i + 1, COLS - 1);
        var u = Math.max(j - 1, 0) * COLS + i, d = Math.min(j + 1, ROWS - 1) * COLS + i;
        var ax = px[r] - px[l], ay = py[r] - py[l], az = pz[r] - pz[l];
        var bx = px[d] - px[u], by = py[d] - py[u], bz = pz[d] - pz[u];
        var nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
        var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        norData[n * 3] = nx / len; norData[n * 3 + 1] = ny / len; norData[n * 3 + 2] = nz / len;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, posData);
    gl.bindBuffer(gl.ARRAY_BUFFER, norBuf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, norData);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, idxCount, gl.UNSIGNED_SHORT, 0);
  }

  // ---------- flow ----------
  function resize() {
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uView, W, H);
    if (state === "hold") layout();
  }

  function release(dir, slow) {
    if (state !== "hold") return;
    gatherMs = slow ? SLOW_GATHER_MS : GATHER_MS;
    fadeAt = gatherMs - 150;
    state = "gather";
    clearTimeout(idleTimer);
    if (grab >= 0) { fix[grab] = 0; grab = -1; }
    dragging = false;
    hint.classList.add("is-gone");
    skip.classList.add("is-gone");
    gatherDir = dir || 1;
    var cols = [], c;
    for (c = 0; c < 5; c++) cols.push(gatherDir > 0 ? COLS - 1 - c : c);
    fix.fill(0);
    anchors = cols.map(function (col) { return { i: col, x: px[col], y: py[col] }; });
    anchors.forEach(function (an) { fix[an.i] = 1; });
    gatherT0 = performance.now();
    setTimeout(announce, slow ? 900 : 420);       // hero starts rising as the silk leaves
  }

  function armIdle(ms) {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(function () { release(1); }, ms);
  }

  function cleanup() {
    state = "gone";
    cancelAnimationFrame(raf);
    clearTimeout(idleTimer);
    window.removeEventListener("resize", resize);
    window.removeEventListener("keydown", onKey, true);
    window.removeEventListener("wheel", onWheel);
    canvas.remove(); hint.remove(); skip.remove();
    root.style.overflow = "";
    root.classList.remove("silk-on", "silk-active");
    announce();
  }

  function onKey() { release(1); }
  function onWheel() { release(1); }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    var dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    acc += dt;
    var h = 1 / 60, guard = 0;
    while (acc >= h && guard++ < 4) { clock += h; step(h); acc -= h; }
    draw();
    if (state === "gather") {
      var ms = performance.now() - gatherT0;
      if (ms > fadeAt) canvas.classList.add("is-leaving");
      if (ms > fadeAt + 520) cleanup();
    }
  }

  // ---------- pointer ----------
  canvas.addEventListener("pointerdown", function (e) {
    if (state !== "hold") return;
    e.preventDefault();
    // double tap / double click sends the silk away on its own
    var nowT = performance.now();
    if (nowT - lastTap < 380 && Math.abs(e.clientX - tapX) < 50 && Math.abs(e.clientY - tapY) < 50) {
      lastTap = 0;
      release(1, true);
      return;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    clearTimeout(idleTimer);
    var best = -1, bd = Infinity;
    for (var n = COLS; n < N; n++) {
      var dx = px[n] - e.clientX, dy = py[n] - e.clientY, d = dx * dx + dy * dy;
      if (d < bd) { bd = d; best = n; }
    }
    if (best < 0) return;
    grab = best; fix[grab] = 1;
    gx = p0x = e.clientX; gy = p0y = e.clientY;
    dragging = true;
    canvas.classList.add("is-grabbing");
    hint.classList.add("is-gone");
  });

  canvas.addEventListener("pointermove", function (e) {
    if (!dragging || state !== "hold") return;
    gx = e.clientX; gy = e.clientY;
    var dx = gx - p0x, dy = gy - p0y;
    if (Math.sqrt(dx * dx + dy * dy) > Math.min(W * 0.28, 280)) release(dx < -20 ? -1 : 1);
  });

  function drop(e) {
    if (!dragging) return;
    dragging = false;
    canvas.classList.remove("is-grabbing");
    var dx = gx - p0x, dy = gy - p0y;
    if (state !== "hold") return;
    if (Math.sqrt(dx * dx + dy * dy) > 90) { release(dx < -20 ? -1 : 1); return; }
    if (grab >= 0) { fix[grab] = 0; grab = -1; }
    if (Math.sqrt(dx * dx + dy * dy) < 12) { lastTap = performance.now(); tapX = gx; tapY = gy; }
    armIdle(IDLE_AFTER);
  }
  canvas.addEventListener("pointerup", drop);
  canvas.addEventListener("pointercancel", drop);

  skip.addEventListener("click", function () { release(1); });
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("wheel", onWheel, { passive: true });
  window.addEventListener("resize", resize);

  // ---------- go ----------
  try {
    document.body.appendChild(canvas);
    document.body.appendChild(hint);
    document.body.appendChild(skip);
    root.style.overflow = "hidden";
    resize();
    last = performance.now();
    draw();
    root.classList.add("silk-active");   // the CSS pre-cover steps aside now that silk is drawn
    raf = requestAnimationFrame(frame);
    armIdle(IDLE_FIRST);
  } catch (err2) {
    cleanup();
  }
})();
