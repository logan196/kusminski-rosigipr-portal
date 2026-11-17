// Artemis Biolabs logomark — a real wireframe dodecahedron (20 vertices,
// 30 edges, 12 pentagonal faces) rendered on a plain 2D canvas. No
// three.js, no WebGL. Geometry ported from the reference BioDodecahedron
// component: a regular dodecahedron built from the three Cartesian vertex
// families, with faces reconstructed from the dual icosahedron directions.
//
// Exposes a single global: window.ArtemisDodeca.mount(canvasEl, opts)
// opts: { mode: "hero" | "glyph", reducedMotion?: boolean }
// Returns a controller: { unmount(), settle() }
(function () {
  "use strict";

  var PHI = (1 + Math.sqrt(5)) / 2;
  var INV = 1 / PHI;

  // ---- geometry (computed once, shared by every mounted instance) ----
  var GEOM = (function build() {
    var verts = [];
    [-1, 1].forEach(function (x) {
      [-1, 1].forEach(function (y) {
        [-1, 1].forEach(function (z) {
          verts.push([x, y, z]);
        });
      });
    });
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (t) {
        verts.push([0, s * INV, t * PHI]);
      });
    });
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (t) {
        verts.push([s * INV, t * PHI, 0]);
      });
    });
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (t) {
        verts.push([s * PHI, 0, t * INV]);
      });
    });
    // normalize onto the unit sphere (every vertex has the same norm,
    // sqrt(3), for a dodecahedron built from these coordinate families)
    var norm = Math.sqrt(3);
    verts = verts.map(function (v) {
      return [v[0] / norm, v[1] / norm, v[2] / norm];
    });

    var EDGE_LEN = (2 * INV) / norm;
    var edges = [];
    for (var i = 0; i < verts.length; i++) {
      for (var j = i + 1; j < verts.length; j++) {
        var dx = verts[i][0] - verts[j][0];
        var dy = verts[i][1] - verts[j][1];
        var dz = verts[i][2] - verts[j][2];
        var d = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (Math.abs(d - EDGE_LEN) < 0.01) edges.push([i, j]);
      }
    }

    // 12 face-normal directions (icosahedron vertex directions)
    var faceDirs = [];
    [-1, 1].forEach(function (s) {
      [-1, 1].forEach(function (t) {
        faceDirs.push([0, s, t * PHI]);
        faceDirs.push([s, t * PHI, 0]);
        faceDirs.push([s * PHI, 0, t]);
      });
    });
    faceDirs = faceDirs.map(function (d) {
      var n = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]);
      return [d[0] / n, d[1] / n, d[2] / n];
    });

    function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
    function cross(a, b) {
      return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    }
    function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
    function vnorm(a) { return Math.sqrt(dot(a, a)); }

    var faces = faceDirs.map(function (dir) {
      var withDist = verts.map(function (v, idx) { return { idx: idx, d: dot(v, dir) }; });
      withDist.sort(function (a, b) { return b.d - a.d; });
      var five = withDist.slice(0, 5).map(function (o) { return o.idx; });
      // order the 5 vertices by in-plane angle around dir
      var center = [0, 0, 0];
      five.forEach(function (idx) {
        center[0] += verts[idx][0]; center[1] += verts[idx][1]; center[2] += verts[idx][2];
      });
      center = [center[0] / 5, center[1] / 5, center[2] / 5];
      // build a basis (u, w) in the face plane
      var ref = Math.abs(dir[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
      var u = sub(ref, [dir[0] * dot(ref, dir), dir[1] * dot(ref, dir), dir[2] * dot(ref, dir)]);
      var ul = vnorm(u);
      u = [u[0] / ul, u[1] / ul, u[2] / ul];
      var w = cross(dir, u);
      var angles = five.map(function (idx) {
        var rel = sub(verts[idx], center);
        return { idx: idx, ang: Math.atan2(dot(rel, w), dot(rel, u)) };
      });
      angles.sort(function (a, b) { return a.ang - b.ang; });
      return { verts: angles.map(function (a) { return a.idx; }), normal: dir, center: center };
    });

    return { verts: verts, edges: edges, faces: faces };
  })();

  function rotPoint(v, rx, ry) {
    // rotate around X then Y
    var y1 = v[1] * Math.cos(rx) - v[2] * Math.sin(rx);
    var z1 = v[1] * Math.sin(rx) + v[2] * Math.cos(rx);
    var x1 = v[0];
    var x2 = x1 * Math.cos(ry) + z1 * Math.sin(ry);
    var z2 = -x1 * Math.sin(ry) + z1 * Math.cos(ry);
    return [x2, y1, z2];
  }

  function project(v, R, cx, cy, tiltX, tiltY) {
    var p = rotPoint(v, tiltX, tiltY);
    var persp = 3.4 / (3.4 + p[2]);
    var s = R * persp;
    return { x: cx + p[0] * s, y: cy + p[1] * s, z: p[2], near: (p[2] + 1) / 2 };
  }

  function mount(canvas, opts) {
    opts = opts || {};
    var mode = opts.mode === "glyph" ? "glyph" : "hero";
    var ctx = canvas.getContext("2d");
    var reduced = !!opts.reducedMotion ||
      (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);

    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = 0, h = 0;

    function resize() {
      var rect = canvas.getBoundingClientRect();
      w = rect.width || canvas.width;
      h = rect.height || canvas.height;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();

    var state = {
      rx: 0.5, ry: 0.7,
      targetTiltX: 0, targetTiltY: 0,
      tiltX: 0, tiltY: 0,
      t: 0,
      settling: null // {start, duration}
    };

    var EDGE_SEQ = GEOM.edges;
    var carriers = mode === "hero" ? [
      { offset: 0 }, { offset: EDGE_SEQ.length / 2 }
    ] : [];

    var running = false;
    var rafId = null;
    var lastTs = null;
    var visible = true;
    var tabVisible = true;
    var switching = false;

    function speeds() {
      return mode === "hero"
        ? { rx: 0.09, ry: 0.065 }
        : { rx: 0.05, ry: 0.035 };
    }

    function draw() {
      ctx.clearRect(0, 0, w, h);
      var R = Math.min(w, h) / 2 * 0.86;
      var cx = w / 2, cy = h / 2;
      var tiltX = state.rx + state.tiltX;
      var tiltY = state.ry + state.tiltY;

      var pv = GEOM.verts.map(function (v) { return project(v, R, cx, cy, tiltX, tiltY); });

      if (mode === "hero") {
        // (a) faces, depth sorted back to front
        var faceDepth = GEOM.faces.map(function (f, i) {
          var rc = rotPoint(f.normal, tiltX, tiltY);
          return { i: i, z: rc[2], facing: Math.max(0, (rc[2] + 1) / 2) };
        }).sort(function (a, b) { return a.z - b.z; });

        faceDepth.forEach(function (fd) {
          var f = GEOM.faces[fd.i];
          var alpha = 0.018 + 0.05 * fd.facing;
          ctx.beginPath();
          f.verts.forEach(function (vi, k) {
            var p = pv[vi];
            if (k === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
          });
          ctx.closePath();
          ctx.fillStyle = "rgba(15,118,110," + alpha.toFixed(3) + ")";
          ctx.fill();
        });

        // (b) edges
        GEOM.edges.forEach(function (e) {
          var a = pv[e[0]], b = pv[e[1]];
          var near = (a.near + b.near) / 2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = "rgba(17,94,89," + (0.14 + 0.45 * near).toFixed(3) + ")";
          ctx.lineWidth = 1.1;
          ctx.lineCap = "round";
          ctx.stroke();
        });

        // (c) vertex dots
        pv.forEach(function (p) {
          var r = 2.4 + 1.6 * p.near;
          ctx.beginPath();
          ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(15,118,110," + (0.35 + 0.6 * p.near).toFixed(3) + ")";
          ctx.fill();
        });

        // signal carriers (edges only, capped at two)
        if (!reduced) {
          carriers.forEach(function (c) {
            var total = EDGE_SEQ.length;
            var pos = (c.offset + state.t * 0.35) % total;
            [0, -0.18, -0.36].forEach(function (d, k) {
              var pp = ((pos + d) % total + total) % total;
              var ei = Math.floor(pp);
              var frac = pp - ei;
              var e = EDGE_SEQ[ei];
              var a = pv[e[0]], b = pv[e[1]];
              var x = a.x + (b.x - a.x) * frac;
              var y = a.y + (b.y - a.y) * frac;
              var alpha = 0.55 * (1 - k * 0.42);
              ctx.beginPath();
              ctx.arc(x, y, 2.6 - k * 0.5, 0, Math.PI * 2);
              ctx.fillStyle = "rgba(15,118,110," + Math.max(0, alpha).toFixed(3) + ")";
              ctx.fill();
            });
          });
        }
      } else {
        // glyph: edges only, no faces, tiny vertex dots
        GEOM.edges.forEach(function (e) {
          var a = pv[e[0]], b = pv[e[1]];
          var near = (a.near + b.near) / 2;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = "rgba(17,94,89," + Math.min(1, (0.35 + 0.5 * near + state.glyphBoost) ).toFixed(3) + ")";
          ctx.lineWidth = 0.9;
          ctx.lineCap = "round";
          ctx.stroke();
        });
        pv.forEach(function (p) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.2, 0, Math.PI * 2);
          ctx.fillStyle = "rgba(17,94,89," + Math.min(1, (0.35 + 0.5 * p.near + state.glyphBoost)).toFixed(3) + ")";
          ctx.fill();
        });
      }
    }

    state.glyphBoost = 0;

    function frame(ts) {
      if (!running) return;
      if (lastTs === null) lastTs = ts;
      var dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;

      if (!switching) {
        state.t += dt;
        var sp = speeds();
        if (state.settling) {
          var el = (ts - state.settling.start) / state.settling.duration;
          if (el >= 1) {
            state.settling = null;
          } else {
            var eased = 1 - Math.pow(1 - el, 3);
            state.ry = state.settling.fromRy + eased * (Math.PI * 2);
          }
        }
        if (!state.settling) {
          state.rx += sp.rx * dt;
          state.ry += sp.ry * dt;
        }
        if (mode === "hero") {
          state.tiltX += (state.targetTiltX - state.tiltX) * 0.06;
          state.tiltY += (state.targetTiltY - state.tiltY) * 0.06;
        }
        draw();
      }
      rafId = window.requestAnimationFrame(frame);
    }

    function start() {
      if (running || reduced) return;
      running = true;
      lastTs = null;
      rafId = window.requestAnimationFrame(frame);
    }
    function stop() {
      running = false;
      if (rafId) window.cancelAnimationFrame(rafId);
      rafId = null;
    }

    // initial paint (also the sole frame under reduced motion)
    draw();
    if (!reduced) start();

    var io = null;
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          visible = en.isIntersecting;
          if (visible && tabVisible && !reduced) start(); else stop();
        });
      }, { threshold: 0.01 });
      io.observe(canvas);
    }
    function onVis() {
      tabVisible = document.visibilityState === "visible";
      if (visible && tabVisible && !reduced) start(); else stop();
    }
    document.addEventListener("visibilitychange", onVis);

    function onResize() { resize(); draw(); }
    window.addEventListener("resize", onResize);

    // pointer parallax (hero only)
    var parent = canvas.closest ? canvas.closest(".hero-mark-col") : null;
    function onPointerMove(e) {
      if (reduced || mode !== "hero") return;
      var rect = canvas.getBoundingClientRect();
      var nx = (e.clientX - rect.left - rect.width / 2) / (rect.width / 2);
      var ny = (e.clientY - rect.top - rect.height / 2) / (rect.height / 2);
      nx = Math.max(-1, Math.min(1, nx));
      ny = Math.max(-1, Math.min(1, ny));
      state.targetTiltY = nx * 0.09;
      state.targetTiltX = ny * 0.09;
    }
    function onPointerLeave() {
      state.targetTiltX = 0;
      state.targetTiltY = 0;
    }
    if (mode === "hero" && !reduced && parent) {
      parent.addEventListener("pointermove", onPointerMove);
      parent.addEventListener("pointerleave", onPointerLeave);
    }

    // glyph hover brighten
    if (mode === "glyph" && !reduced) {
      var brightenTo = function (target) {
        var startVal = state.glyphBoost, startT = performance.now();
        function step(ts) {
          var el = Math.min(1, (ts - startT) / 160);
          state.glyphBoost = startVal + (target - startVal) * el;
          draw();
          if (el < 1) window.requestAnimationFrame(step);
        }
        window.requestAnimationFrame(step);
      };
      canvas.__brighten = brightenTo;
    }

    return {
      setSwitching: function (v) { switching = v; },
      hoverBrighten: function (on) {
        if (canvas.__brighten) canvas.__brighten(on ? 0.15 : 0);
      },
      settle: function () {
        if (reduced) return;
        state.settling = { start: performance.now(), duration: 900, fromRy: state.ry };
      },
      unmount: function () {
        stop();
        if (io) io.disconnect();
        document.removeEventListener("visibilitychange", onVis);
        window.removeEventListener("resize", onResize);
        if (parent) {
          parent.removeEventListener("pointermove", onPointerMove);
          parent.removeEventListener("pointerleave", onPointerLeave);
        }
      },
      redraw: draw
    };
  }

  window.ArtemisDodeca = { mount: mount };
})();
