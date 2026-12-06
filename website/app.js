(function () {
  var prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var root = document.documentElement;
  root.classList.add('js');

  // 0. Smooth Inertial Scroll Engine (frame-rate independent exponential damping)
  var isCoarsePointer =
    window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (!prefersReducedMotion && !isCoarsePointer) {
    var scrollTarget = window.scrollY;
    var scrollCurrent = window.scrollY;
    var isWheeling = false;
    var lastFrameTime = 0;

    function kickSmoothScroll() {
      if (!isWheeling) {
        isWheeling = true;
        scrollCurrent = window.scrollY;
        lastFrameTime = performance.now();
        requestAnimationFrame(stepSmoothScroll);
      }
    }

    window.addEventListener(
      'wheel',
      function (e) {
        // Allow native scroll inside scrollable code/pre boxes
        var scrollable = e.target && e.target.closest ? e.target.closest('pre, .dock-drawer') : null;
        if (scrollable && scrollable.scrollHeight > scrollable.clientHeight) {
          return;
        }
        e.preventDefault();
        var delta = e.deltaY;
        if (e.deltaMode === 1) delta *= 32;
        else if (e.deltaMode === 2) delta *= window.innerHeight;
        var maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        scrollTarget = Math.max(0, Math.min(maxY, scrollTarget + delta));
        kickSmoothScroll();
      },
      { passive: false }
    );

    window.addEventListener(
      'scroll',
      function () {
        if (!isWheeling) {
          scrollTarget = window.scrollY;
          scrollCurrent = window.scrollY;
        }
      },
      { passive: true }
    );

    document.addEventListener('click', function (e) {
      var link = e.target && e.target.closest ? e.target.closest('a[href^="#"]') : null;
      if (!link) return;
      var id = link.getAttribute('href').slice(1);
      var targetEl = id ? document.getElementById(id) : null;
      if (!targetEl) return;
      e.preventDefault();
      var maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      scrollTarget = Math.max(0, Math.min(maxY, targetEl.getBoundingClientRect().top + window.scrollY));
      kickSmoothScroll();
    });

    function stepSmoothScroll(now) {
      var dt = Math.min(64, Math.max(1, now - lastFrameTime));
      lastFrameTime = now;
      var diff = scrollTarget - scrollCurrent;
      if (Math.abs(diff) < 0.35) {
        window.scrollTo(0, scrollTarget);
        isWheeling = false;
        return;
      }
      var factor = 1 - Math.pow(1 - 0.068, dt / 16.67);
      scrollCurrent += diff * factor;
      window.scrollTo(0, scrollCurrent);
      requestAnimationFrame(stepSmoothScroll);
    }

    window.addEventListener('keydown', function (e) {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      var step = 0;
      if (e.key === 'ArrowDown') step = 110;
      else if (e.key === 'ArrowUp') step = -110;
      else if (e.key === 'PageDown' || (e.key === ' ' && !e.shiftKey)) step = window.innerHeight * 0.85;
      else if (e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) step = -window.innerHeight * 0.85;
      if (!step) return;
      e.preventDefault();
      var maxY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      scrollTarget = Math.max(0, Math.min(maxY, scrollTarget + step));
      kickSmoothScroll();
    });
  }

  // 1. Always-visible dual-ring Custom Cursor (never hides on buttons or paper)
  var cursor = document.getElementById('cursor');
  var cursorTag = document.getElementById('cursor-tag');
  var mx = -100;
  var my = -100;

  if (cursor && !prefersReducedMotion) {
    window.addEventListener(
      'pointermove',
      function (e) {
        mx = e.clientX;
        my = e.clientY;
        cursor.style.transform = 'translate3d(' + mx + 'px, ' + my + 'px, 0) translate(-50%, -50%)';
      },
      { passive: true }
    );

    document.addEventListener('pointerover', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;
      if (target.closest('#hero-dag, #svc')) {
        cursor.classList.add('lamp');
        cursor.classList.remove('big');
      } else if (target.closest('a, button')) {
        cursor.classList.add('big');
        cursor.classList.remove('lamp');
      } else {
        cursor.classList.remove('big', 'lamp');
      }
    });
  }

  // Update cursor tag & accent based on visible section
  var sections = document.querySelectorAll('section[data-cursor-mode]');
  if (sections.length && 'IntersectionObserver' in window) {
    var secObs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) return;
          var mode = entry.target.getAttribute('data-cursor-mode');
          var accent = entry.target.getAttribute('data-accent');
          if (cursorTag && mode) cursorTag.textContent = mode;
          if (accent) root.style.setProperty('--accent', accent);
        });
      },
      { threshold: 0.35 }
    );
    sections.forEach(function (s) {
      secObs.observe(s);
    });
  }

  // Radial fill coordinates on .btn
  document.addEventListener(
    'pointerenter',
    function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.btn') : null;
      if (!btn) return;
      var rect = btn.getBoundingClientRect();
      btn.style.setProperty('--x', e.clientX - rect.left + 'px');
      btn.style.setProperty('--y', e.clientY - rect.top + 'px');
    },
    true
  );

  // 2. Scroll-triggered 3D perspective & staggered text/button entrances
  var revealTargets = document.querySelectorAll(
    '.client-panel, .tools-grid, .cli-grid, .risk-bands, .inline-playground'
  );
  if (revealTargets.length && 'IntersectionObserver' in window && !prefersReducedMotion) {
    revealTargets.forEach(function (el) {
      el.classList.add('reveal-3d');
    });
    var revObs = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('in');
            revObs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );
    revealTargets.forEach(function (el) {
      revObs.observe(el);
    });
  }

  var motionTargets = document.querySelectorAll('[data-motion]');
  if (motionTargets.length && 'IntersectionObserver' in window) {
    if (prefersReducedMotion) {
      motionTargets.forEach(function (el) {
        el.classList.add('in');
      });
    } else {
      var motObs = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.add('in');
              motObs.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.14 }
      );
      motionTargets.forEach(function (el) {
        motObs.observe(el);
      });
    }
  }

  // 3. Cycling Hero Verb
  var verbEl = document.getElementById('hero-verb');
  var verbs = ['Validate.', 'Trace.', 'Govern.', 'Connect.'];
  var verbIdx = 0;
  if (verbEl && !prefersReducedMotion) {
    window.setInterval(function () {
      verbEl.classList.add('out');
      window.setTimeout(function () {
        verbIdx = (verbIdx + 1) % verbs.length;
        verbEl.textContent = verbs[verbIdx];
        verbEl.classList.remove('out');
      }, 240);
    }, 2800);
  }

  // 4. Scroll-driven header hide, hero parallax, and HUD %
  var topbar = document.getElementById('topbar');
  var heroInner = document.querySelector('.hero-inner');
  var lastY = window.scrollY;
  window.addEventListener(
    'scroll',
    function () {
      var y = window.scrollY;
      if (topbar) {
        if (y > 120 && y > lastY) {
          topbar.classList.add('away');
        } else {
          topbar.classList.remove('away');
        }
      }
      lastY = y;

      if (heroInner && !prefersReducedMotion) {
        var vh = Math.max(1, window.innerHeight);
        var p = Math.min(1, y / vh);
        heroInner.style.transform = 'translate3d(0, ' + (p * -48).toFixed(1) + 'px, 0)';
        heroInner.style.opacity = String(Math.max(0.15, 1 - p * 0.85));
      }

      var hudScroll = document.getElementById('hud-scroll');
      if (hudScroll) {
        var maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
        var pct = Math.min(100, Math.max(0, Math.round((y / maxScroll) * 100)));
        hudScroll.textContent = pct + '%';
      }
    },
    { passive: true }
  );

  // 5. Docked Right-Edge Live DAG Blast-Radius Simulator
  var dockTrigger = document.getElementById('dock-trigger');
  var dockDrawer = document.getElementById('dock-drawer');
  var dockClose = document.getElementById('dock-close');

  var simData = {
    'ADR-0001': {
      title: 'Use PostgreSQL as the Primary Database',
      direct: 3,
      cascade: 4,
      depth: 2,
      risk: '49/100',
      pct: 49,
      meta: 'Level: Medium · Impacts: ADR-0002, ADR-0004, ADR-0006, ADR-0003',
    },
    'ADR-0002': {
      title: 'Event-Driven Order Processing',
      direct: 1,
      cascade: 1,
      depth: 1,
      risk: '15.5/100',
      pct: 15.5,
      meta: 'Level: Low · Impacts: ADR-0003',
    },
    'ADR-0003': {
      title: 'Retry Failed Payments with Exponential Backoff',
      direct: 0,
      cascade: 0,
      depth: 0,
      risk: '0/100',
      pct: 4,
      meta: 'Level: Low · Leaf decision governing src/payments/**',
    },
    'ADR-0004': {
      title: 'Cache Product Catalog in Redis',
      direct: 0,
      cascade: 0,
      depth: 0,
      risk: '0/100',
      pct: 4,
      meta: 'Level: Low · Leaf decision depending on ADR-0001',
    },
    'ADR-0005': {
      title: 'Store Sessions in MongoDB [deprecated]',
      direct: 0,
      cascade: 0,
      depth: 0,
      risk: '0/100',
      pct: 4,
      meta: 'Superseded by ADR-0006 · Lint warn: deprecated-governs-code',
    },
    'ADR-0006': {
      title: 'Store Sessions in PostgreSQL',
      direct: 0,
      cascade: 0,
      depth: 0,
      risk: '0/100',
      pct: 4,
      meta: 'Level: Low · Supersedes ADR-0005',
    },
  };

  function toggleDock(open) {
    if (!dockDrawer || !dockTrigger) return;
    var next = typeof open === 'boolean' ? open : dockDrawer.hidden;
    dockDrawer.hidden = !next;
    dockTrigger.setAttribute('aria-expanded', next ? 'true' : 'false');
  }

  if (dockTrigger) {
    dockTrigger.addEventListener('click', function () {
      toggleDock();
    });
  }
  if (dockClose) {
    dockClose.addEventListener('click', function () {
      toggleDock(false);
    });
  }

  document.querySelectorAll('.dd-node').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var id = btn.getAttribute('data-adr');
      var d = simData[id];
      if (!d) return;
      document.querySelectorAll('.dd-node').forEach(function (n) {
        n.classList.toggle('on', n === btn);
      });
      document.getElementById('dd-title').textContent = d.title;
      document.getElementById('dd-direct').textContent = String(d.direct);
      document.getElementById('dd-cascade').textContent = String(d.cascade);
      document.getElementById('dd-depth').textContent = String(d.depth);
      document.getElementById('dd-risk').textContent = d.risk;
      document.getElementById('dd-bar').style.transform = 'scaleX(' + (d.pct / 100).toFixed(2) + ')';
      document.getElementById('dd-meta').textContent = d.meta;
    });
  });

  // 6. Inline Statement Popover
  var popContent = {
    file: {
      title: 'ndag why src/payments/retry.ts',
      badge: 'accepted · glob match',
      body: 'Governed by <code>ADR-0003</code> (Retry Failed Payments with Exponential Backoff) via <code>src/payments/**</code>. Upstream hard ancestors: <code>ADR-0002</code> &rarr; <code>ADR-0001</code>.',
    },
    adr: {
      title: 'ndag blast ADR-0001',
      badge: '49/100 · Medium Risk',
      body: 'Direct dependents: <code>3</code> &middot; Cascading downstream: <code>4</code> (<code>ADR-0002</code>, <code>ADR-0004</code>, <code>ADR-0006</code>, <code>ADR-0003</code>) &middot; Max depth: <code>2</code>.',
    },
  };

  document.querySelectorAll('.ip-chip').forEach(function (chip) {
    chip.addEventListener('click', function () {
      var key = chip.getAttribute('data-pop');
      var data = popContent[key];
      if (!data) return;

      document.querySelectorAll('.ip-chip').forEach(function (c) {
        var on = c === chip;
        c.classList.toggle('on', on);
        c.setAttribute('aria-expanded', on ? 'true' : 'false');
      });

      var pop = document.getElementById('ip-popover');
      document.getElementById('ip-title').textContent = data.title;
      document.getElementById('ip-badge').textContent = data.badge;
      document.getElementById('ip-body').innerHTML = data.body;
      triggerSwap(pop);
    });
  });

  // 7. Hero 3D Orbital Gyroscope & Flowing Particle Contour (replaces 3D net/web)
  var heroCanvas = document.getElementById('hero-dag');
  if (heroCanvas && heroCanvas.getContext) {
    var hctx = heroCanvas.getContext('2d');
    var hw = 0;
    var hh = 0;
    var orbitParticles = [];
    var pointer = { nx: 0, ny: 0 };
    var camPhase = 0;

    var ringConfigs = [
      { radius: 240, tiltX: 0.52, tiltZ: 0.25, speed: 0.004, color: 'rgba(255, 92, 26, 0.36)' },
      { radius: 310, tiltX: -0.68, tiltZ: -0.35, speed: -0.0032, color: 'rgba(237, 237, 237, 0.22)' },
      { radius: 380, tiltX: 0.28, tiltZ: 0.72, speed: 0.0024, color: 'rgba(56, 189, 248, 0.24)' },
    ];

    function initHeroOrbit() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      hw = heroCanvas.clientWidth || window.innerWidth;
      hh = heroCanvas.clientHeight || window.innerHeight;
      heroCanvas.width = Math.floor(hw * dpr);
      heroCanvas.height = Math.floor(hh * dpr);
      hctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      orbitParticles = [];
      for (var i = 0; i < 160; i++) {
        var ringIdx = i % 3;
        var angle = (i / 160) * Math.PI * 2 + Math.random() * 0.4;
        orbitParticles.push({
          ring: ringIdx,
          angle: angle,
          offset: (Math.random() - 0.5) * 38,
          r: i % 8 === 0 ? 3.2 : 1.7,
          speed: (0.003 + Math.random() * 0.003) * (ringIdx === 1 ? -1 : 1),
          tint: i % 7 === 0 ? 'orange' : i % 11 === 0 ? 'blue' : 'white',
        });
      }
    }

    window.addEventListener(
      'pointermove',
      function (e) {
        pointer.nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        pointer.ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
      },
      { passive: true }
    );

    function projectOrbit(x, y, z, ry, rx, fov) {
      var cy = Math.cos(ry);
      var sy = Math.sin(ry);
      var x1 = x * cy - z * sy;
      var z1 = x * sy + z * cy;
      var cx = Math.cos(rx);
      var sx = Math.sin(rx);
      var y2 = y * cx - z1 * sx;
      var z2 = y * sx + z1 * cx + 560;
      var scale = fov / Math.max(120, z2);
      return {
        sx: hw * 0.62 + x1 * scale,
        sy: hh * 0.44 + y2 * scale,
        scale: scale,
        z: z2,
      };
    }

    function drawHero() {
      hctx.clearRect(0, 0, hw, hh);
      var scrollP = Math.min(1.4, window.scrollY / Math.max(1, hh));
      if (!prefersReducedMotion) camPhase += 0.0035;

      var ry = camPhase + pointer.nx * 0.35 + scrollP * 0.7;
      var rx = pointer.ny * 0.28 - scrollP * 0.35;
      var fov = 640 + scrollP * 180;

      // Draw 3 tilted 3D orbital gyroscope rings
      ringConfigs.forEach(function (cfg, rIdx) {
        hctx.beginPath();
        for (var s = 0; s <= 72; s++) {
          var th = (s / 72) * Math.PI * 2;
          var px = Math.cos(th) * cfg.radius;
          var py = Math.sin(th) * cfg.radius * Math.sin(cfg.tiltX + rIdx * 0.2);
          var pz = Math.sin(th) * cfg.radius * Math.cos(cfg.tiltZ);
          var pr = projectOrbit(px, py, pz, ry + camPhase * rIdx * 0.4, rx, fov);
          if (s === 0) hctx.moveTo(pr.sx, pr.sy);
          else hctx.lineTo(pr.sx, pr.sy);
        }
        hctx.strokeStyle = cfg.color;
        hctx.lineWidth = 1.25;
        hctx.stroke();
      });

      // Draw 160 flowing 3D orbital particles
      orbitParticles.forEach(function (pt) {
        if (!prefersReducedMotion) pt.angle += pt.speed;
        var cfg = ringConfigs[pt.ring];
        var rad = cfg.radius + pt.offset + scrollP * 90;
        var px = Math.cos(pt.angle) * rad;
        var py = Math.sin(pt.angle) * rad * Math.sin(cfg.tiltX + pt.ring * 0.2);
        var pz = Math.sin(pt.angle) * rad * Math.cos(cfg.tiltZ);
        var pr = projectOrbit(px, py, pz, ry + camPhase * pt.ring * 0.4, rx, fov);

        var alpha = Math.max(0.18, Math.min(0.9, (1 - pr.z / 1100) * 0.95));
        hctx.beginPath();
        hctx.arc(pr.sx, pr.sy, Math.max(1.1, pt.r * pr.scale), 0, Math.PI * 2);
        hctx.fillStyle =
          pt.tint === 'orange'
            ? 'rgba(255, 92, 26, ' + alpha.toFixed(3) + ')'
            : pt.tint === 'blue'
            ? 'rgba(56, 189, 248, ' + alpha.toFixed(3) + ')'
            : 'rgba(237, 237, 237, ' + alpha.toFixed(3) + ')';
        hctx.fill();
      });

      if (!prefersReducedMotion) {
        window.requestAnimationFrame(drawHero);
      }
    }

    initHeroOrbit();
    window.addEventListener('resize', initHeroOrbit, { passive: true });
    drawHero();
  }

  // 8. Manifesto Word-by-Word Scroll Reveal + Dot Matrix Reveal Canvas (#dot-matrix)
  var dotCanvas = document.getElementById('dot-matrix');
  var manifestoSection = document.getElementById('manifesto');
  if (dotCanvas && dotCanvas.getContext && manifestoSection) {
    var dctx = dotCanvas.getContext('2d');
    var dw = 0;
    var dh = 0;
    var dotReveal = 0;
    var dotPointer = { x: -999, y: -999 };

    function resizeDotMatrix() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      dw = manifestoSection.clientWidth || window.innerWidth;
      dh = manifestoSection.clientHeight || 500;
      dotCanvas.width = Math.floor(dw * dpr);
      dotCanvas.height = Math.floor(dh * dpr);
      dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    manifestoSection.addEventListener(
      'pointermove',
      function (e) {
        var r = manifestoSection.getBoundingClientRect();
        dotPointer.x = e.clientX - r.left;
        dotPointer.y = e.clientY - r.top;
      },
      { passive: true }
    );
    manifestoSection.addEventListener('pointerleave', function () {
      dotPointer.x = -999;
      dotPointer.y = -999;
    });

    function drawDotMatrix() {
      dctx.clearRect(0, 0, dw, dh);
      var rect = manifestoSection.getBoundingClientRect();
      var vh = window.innerHeight;
      var targetReveal = Math.max(0, Math.min(1, (vh * 0.9 - rect.top) / (vh * 0.75)));
      dotReveal += (targetReveal - dotReveal) * 0.08;

      var spacing = 26;
      var cols = Math.ceil(dw / spacing);
      var rows = Math.ceil(dh / spacing);

      for (var row = 0; row < rows; row++) {
        for (var col = 0; col < cols; col++) {
          var x = col * spacing + spacing * 0.5;
          var y = row * spacing + spacing * 0.5;
          var normX = col / Math.max(1, cols);
          var wave = Math.max(0, Math.min(1, (dotReveal * 1.25 - normX) * 3.5));
          if (wave <= 0.02) continue;

          var dist = Math.hypot(dotPointer.x - x, dotPointer.y - y);
          var hoverBoost = dist < 140 ? (1 - dist / 140) : 0;
          var radius = 1.0 + wave * 0.6 + hoverBoost * 2.2;
          var alpha = wave * 0.14 + hoverBoost * 0.45;

          dctx.beginPath();
          dctx.arc(x, y, radius, 0, Math.PI * 2);
          dctx.fillStyle =
            hoverBoost > 0.15
              ? 'rgba(255, 92, 26, ' + alpha.toFixed(3) + ')'
              : 'rgba(237, 237, 237, ' + alpha.toFixed(3) + ')';
          dctx.fill();
        }
      }

      if (!prefersReducedMotion) {
        requestAnimationFrame(drawDotMatrix);
      }
    }

    resizeDotMatrix();
    window.addEventListener('resize', resizeDotMatrix, { passive: true });
    drawDotMatrix();
  }

  var manifestoEl = document.getElementById('manifesto-text');
  if (manifestoEl) {
    var words = manifestoEl.textContent.trim().split(/\s+/);
    manifestoEl.innerHTML = words
      .map(function (w) {
        return '<span>' + w + '</span>';
      })
      .join(' ');

    var wordSpans = manifestoEl.querySelectorAll('span');

    function updateManifesto() {
      var rect = manifestoEl.getBoundingClientRect();
      var vh = window.innerHeight;
      var progress = (vh * 0.82 - rect.top) / (rect.height + vh * 0.25);
      progress = Math.max(0, Math.min(1, progress));
      var litCount = Math.floor(progress * wordSpans.length);
      for (var i = 0; i < wordSpans.length; i++) {
        if (i <= litCount || prefersReducedMotion) {
          wordSpans[i].classList.add('on');
        } else {
          wordSpans[i].classList.remove('on');
        }
      }
    }

    window.addEventListener('scroll', updateManifesto, { passive: true });
    updateManifesto();
  }

  // 9. Sticky Scroll-Driven 3D Voxel / Polyhedral Architecture Canvas (#svc)
  var svSection = document.getElementById('architecture');
  var svRows = document.querySelectorAll('#svrows li');
  var svStat = document.getElementById('svstat');
  var svc = document.getElementById('svc');
  var activeStage = 0;
  var manualOverride = false;
  var rippleTime = 0;
  var svScrollProgress = 0;

  var stageStats = [
    'stage 01 · particle morph: DAG sphere · 6 nodes · 0 cycles',
    'stage 02 · particle morph: ADR-0001 blast cone · risk 49/100',
    'stage 03 · particle morph: MCP orbital torus · 6 tools active',
  ];

  function setStage(idx, fromUser) {
    if (fromUser) manualOverride = true;
    if (activeStage !== idx) rippleTime = 1;
    activeStage = idx;
    svRows.forEach(function (li, i) {
      var isOn = i === idx;
      li.classList.toggle('on', isOn);
      var btn = li.querySelector('button');
      if (btn) btn.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    });
    if (svStat) svStat.textContent = stageStats[idx] || stageStats[0];
  }

  svRows.forEach(function (li, idx) {
    var btn = li.querySelector('button');
    if (btn) {
      btn.addEventListener('click', function () {
        setStage(idx, true);
      });
    }
  });

  // Scroll scrubbing for sticky .svact
  window.addEventListener(
    'scroll',
    function () {
      if (!svSection) return;
      var rect = svSection.getBoundingClientRect();
      var total = Math.max(1, svSection.offsetHeight - window.innerHeight);
      var p = Math.max(0, Math.min(1, -rect.top / total));
      svScrollProgress = p;
      if (!manualOverride && rect.top <= 40 && rect.bottom >= window.innerHeight - 40) {
        var nextStage = p < 0.34 ? 0 : p < 0.68 ? 1 : 2;
        if (nextStage !== activeStage) setStage(nextStage, false);
      }
      if (rect.top > 100) manualOverride = false;
    },
    { passive: true }
  );

  if (svc && svc.getContext) {
    var sctx = svc.getContext('2d');
    var sw = 0;
    var sh = 0;
    var baseAngle = 0.4;

    var graphNodes = [
      { id: 'ADR-0001', x: 0, y: -0.95, z: 0 },
      { id: 'ADR-0002', x: -0.95, y: -0.05, z: 0.45 },
      { id: 'ADR-0004', x: 0.05, y: 0.05, z: -0.65 },
      { id: 'ADR-0006', x: 0.95, y: 0.08, z: 0.4 },
      { id: 'ADR-0003', x: -0.55, y: 0.95, z: 0.2 },
      { id: 'ADR-0005', x: 0.78, y: 0.92, z: -0.25 },
    ];
    var graphEdges = [
      [0, 1],
      [0, 2],
      [0, 3],
      [1, 4],
      [3, 5],
    ];

    // 180-particle 3D morph cloud with 3 target shapes
    var PARTICLE_COUNT = 180;
    var particles = [];
    var goldenAngle = Math.PI * (3 - Math.sqrt(5));
    for (var pi = 0; pi < PARTICLE_COUNT; pi++) {
      // Shape 0: Fibonacci Sphere (DAG Core)
      var fy = 1 - (pi / (PARTICLE_COUNT - 1)) * 2;
      var fr = Math.sqrt(Math.max(0, 1 - fy * fy));
      var fTheta = goldenAngle * pi;
      var s0 = { x: Math.cos(fTheta) * fr * 1.15, y: fy * 1.15, z: Math.sin(fTheta) * fr * 1.15 };

      // Shape 1: Expanding Blast-Radius Cone / Shockwave
      var layerFrac = (pi % 6) / 5;
      var coneAngle = (pi / PARTICLE_COUNT) * Math.PI * 10;
      var coneR = 0.25 + layerFrac * 1.25;
      var s1 = {
        x: Math.cos(coneAngle) * coneR,
        y: -0.9 + layerFrac * 1.85,
        z: Math.sin(coneAngle) * coneR,
      };

      // Shape 2: Dual Orbital MCP Torus
      var u = (pi / PARTICLE_COUNT) * Math.PI * 2;
      var v = ((pi * 7) % PARTICLE_COUNT) / PARTICLE_COUNT * Math.PI * 2;
      var R = 1.05;
      var rT = 0.34;
      var s2 = {
        x: (R + rT * Math.cos(v)) * Math.cos(u),
        y: rT * Math.sin(v) + Math.sin(u * 2) * 0.22,
        z: (R + rT * Math.cos(v)) * Math.sin(u),
      };

      particles.push({
        x: s0.x,
        y: s0.y,
        z: s0.z,
        targets: [s0, s1, s2],
        size: pi % 5 === 0 ? 2.6 : 1.55,
        accent: pi % 4 === 0,
      });
    }

    function resizeSvc() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      sw = svc.clientWidth || 500;
      sh = svc.clientHeight || 460;
      svc.width = Math.floor(sw * dpr);
      svc.height = Math.floor(sh * dpr);
      sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    svc.addEventListener('click', function () {
      rippleTime = 1;
    });

    function rot3D(x, y, z, ry, rx) {
      var cy = Math.cos(ry);
      var sy = Math.sin(ry);
      var x1 = x * cy - z * sy;
      var z1 = x * sy + z * cy;
      var cx = Math.cos(rx);
      var sx = Math.sin(rx);
      var y2 = y * cx - z1 * sx;
      var z2 = y * sx + z1 * cx;
      return { x: x1, y: y2, z: z2 };
    }

    function proj(p) {
      var scale = 128 / (3.4 + p.z);
      return {
        x: sw * 0.5 + p.x * scale * 2.1,
        y: sh * 0.5 + p.y * scale * 2.0,
        scale: scale,
        z: p.z,
      };
    }

    function drawSvc() {
      sctx.clearRect(0, 0, sw, sh);
      if (!prefersReducedMotion) {
        baseAngle += 0.0048;
        if (rippleTime > 0) rippleTime = Math.max(0, rippleTime - 0.015);
      }

      var ry = baseAngle + svScrollProgress * Math.PI * 1.1;
      var rx = 0.24 + Math.sin(svScrollProgress * Math.PI) * 0.25;

      // Morph particles toward active stage target
      var projectedParticles = particles.map(function (pt) {
        var tgt = pt.targets[activeStage] || pt.targets[0];
        if (!prefersReducedMotion) {
          pt.x += (tgt.x - pt.x) * 0.075;
          pt.y += (tgt.y - pt.y) * 0.075;
          pt.z += (tgt.z - pt.z) * 0.075;
        } else {
          pt.x = tgt.x;
          pt.y = tgt.y;
          pt.z = tgt.z;
        }
        var r = rot3D(pt.x, pt.y, pt.z, ry, rx);
        var p = proj(r);
        p.size = pt.size;
        p.accent = pt.accent;
        return p;
      });

      // Draw morph particles (depth-sorted)
      projectedParticles
        .sort(function (a, b) {
          return b.z - a.z;
        })
        .forEach(function (p) {
          var depthAlpha = Math.max(0.14, Math.min(0.85, (1.8 - p.z) * 0.34));
          sctx.beginPath();
          sctx.arc(p.x, p.y, Math.max(0.8, p.size * (p.scale / 38)), 0, Math.PI * 2);
          sctx.fillStyle =
            p.accent && activeStage === 1
              ? 'rgba(255, 92, 26, ' + depthAlpha.toFixed(3) + ')'
              : 'rgba(11, 11, 11, ' + (depthAlpha * 0.7).toFixed(3) + ')';
          sctx.fill();
        });

      // Draw clean 6-node ADR skeleton on top
      var rotatedNodes = graphNodes.map(function (n, idx) {
        var r = rot3D(n.x * 0.85, n.y * 0.85, n.z * 0.85, ry, rx);
        var p = proj(r);
        p.id = n.id;
        p.idx = idx;
        return p;
      });

      graphEdges.forEach(function (edge) {
        var a = rotatedNodes[edge[0]];
        var b = rotatedNodes[edge[1]];
        sctx.strokeStyle = activeStage === 1 ? 'rgba(255, 92, 26, 0.78)' : 'rgba(11, 11, 11, 0.38)';
        sctx.lineWidth = activeStage === 1 ? 1.8 : 1.15;
        sctx.beginPath();
        sctx.moveTo(a.x, a.y);
        sctx.lineTo(b.x, b.y);
        sctx.stroke();
      });

      rotatedNodes.forEach(function (p) {
        var isRoot = p.idx === 0;
        var rad = isRoot ? 8.5 : 5.5;
        if (rippleTime > 0) {
          var ringR = rad + (1 - rippleTime) * 38;
          sctx.beginPath();
          sctx.arc(p.x, p.y, ringR, 0, Math.PI * 2);
          sctx.strokeStyle = 'rgba(255, 92, 26, ' + (rippleTime * 0.45).toFixed(3) + ')';
          sctx.lineWidth = 1.2;
          sctx.stroke();
        }

        sctx.beginPath();
        sctx.arc(p.x, p.y, rad, 0, Math.PI * 2);
        sctx.fillStyle = isRoot && activeStage === 1 ? '#ff5c1a' : '#0b0b0b';
        sctx.fill();
        sctx.strokeStyle = '#f1f1ef';
        sctx.lineWidth = 1.5;
        sctx.stroke();

        sctx.fillStyle = '#0b0b0b';
        sctx.font = '500 11px "Geist Mono", monospace';
        sctx.fillText(p.id, p.x + rad + 6, p.y + 4);
      });

      if (!prefersReducedMotion) {
        window.requestAnimationFrame(drawSvc);
      }
    }

    resizeSvc();
    window.addEventListener('resize', resizeSvc, { passive: true });
    drawSvc();
  }

  // 10. Interactive AI Client Switcher
  var clients = {
    antigravity: {
      badge: 'Tested end-to-end',
      title: 'Google Antigravity',
      note: 'Auto-detects your ADR folder and merges into <code>~/.gemini/config/mcp_config.json</code>. On Windows, <code>init</code> wraps <code>npx</code> via <code>cmd /c</code> automatically.',
      steps: [
        'Run <code>npx -y nirnay-dag init --agent antigravity --write</code> in your repository root.',
        'Run <code>npx -y nirnay-dag doctor</code> to verify the MCP stdio handshake.',
        'Ask your agent: <em>“List all ADRs using list_adrs, then check which decisions govern src/index.ts.”</em>',
      ],
      filepath: '~/.gemini/config/mcp_config.json',
      copyLabel: 'Copy command',
      copyText: 'npx -y nirnay-dag init --agent antigravity --write',
      code: '# 1. Auto-configure Antigravity (adds cmd /c on Windows)\nnpx -y nirnay-dag init --agent antigravity --write\n\n# 2. Verify environment & MCP handshake\nnpx -y nirnay-dag doctor\n\n# Resulting config (~/.gemini/config/mcp_config.json)\n{\n  "mcpServers": {\n    "nirnay-dag": {\n      "command": "npx",\n      "args": ["-y", "nirnay-dag", "mcp"],\n      "env": {\n        "ADR_DIR": "/absolute/path/to/docs/adr"\n      }\n    }\n  }\n}',
      tip: 'Fastest startup: install globally with <code>npm i -g nirnay-dag</code> and use <code>"command": "ndag"</code>, <code>"args": ["mcp"]</code> (~1.6s vs ~13–20s on a cold <code>npx</code> cache).',
    },
    'claude-code': {
      badge: 'Config verified against docs',
      title: 'Claude Code',
      note: 'Claude Code sets <code>CLAUDE_PROJECT_DIR</code> automatically, so standard folders (<code>docs/adr</code>, <code>adrs</code>, <code>adr</code>) work without setting <code>ADR_DIR</code>.',
      steps: [
        'Register the stdio server with <code>claude mcp add</code> or generate <code>.mcp.json</code> via <code>npx -y nirnay-dag init --agent claude-code --write</code>.',
        'On Windows PowerShell/CMD, prefix with <code>cmd /c</code>.',
        'Verify with <code>npx -y nirnay-dag doctor</code> (if cold <code>npx</code> times out, run with <code>MCP_TIMEOUT=120000 claude</code>).',
      ],
      filepath: 'Terminal / .mcp.json',
      copyLabel: 'Copy claude mcp add',
      copyText: 'claude mcp add --transport stdio nirnay-dag -- npx -y nirnay-dag mcp',
      code: '# macOS / Linux\nclaude mcp add --transport stdio nirnay-dag -- npx -y nirnay-dag mcp\n\n# Windows (PowerShell / CMD)\nclaude mcp add --transport stdio nirnay-dag -- cmd /c npx -y nirnay-dag mcp\n\n# Or write .mcp.json at repository root\nnpx -y nirnay-dag init --agent claude-code --write',
      tip: 'Use <code>--env "ADR_DIR=/absolute/path/to/my adrs"</code> if your ADRs live in a custom directory.',
    },
    cursor: {
      badge: 'Config verified against docs',
      title: 'Cursor',
      note: 'Writes project-scoped config to <code>.cursor/mcp.json</code> (or use global <code>~/.cursor/mcp.json</code>).',
      steps: [
        'Run <code>npx -y nirnay-dag init --agent cursor --write</code> in your repo root.',
        'Open Cursor Settings &rarr; MCP to confirm <code>nirnay-dag</code> is active.',
        'Run <code>npx -y nirnay-dag doctor</code> to verify the stdio handshake from CLI.',
      ],
      filepath: '.cursor/mcp.json',
      copyLabel: 'Copy command',
      copyText: 'npx -y nirnay-dag init --agent cursor --write',
      code: '# Auto-generate .cursor/mcp.json\nnpx -y nirnay-dag init --agent cursor --write\n\n{\n  "mcpServers": {\n    "nirnay-dag": {\n      "type": "stdio",\n      "command": "npx",\n      "args": ["-y", "nirnay-dag", "mcp"],\n      "env": {\n        "ADR_DIR": "/absolute/path/to/docs/adr"\n      }\n    }\n  }\n}',
      tip: 'On Windows, set <code>"command": "cmd"</code> and <code>"args": ["/c", "npx", "-y", "nirnay-dag", "mcp"]</code>.',
    },
    'claude-desktop': {
      badge: 'Config verified against docs',
      title: 'Claude Desktop',
      note: 'Configure in <code>~/Library/Application Support/Claude/claude_desktop_config.json</code> (macOS) or <code>%APPDATA%\\Claude\\claude_desktop_config.json</code> (Windows).',
      steps: [
        'Run <code>npx -y nirnay-dag init --agent claude-desktop --write</code>.',
        'Confirm <code>ADR_DIR</code> points to an absolute path.',
        'Restart Claude Desktop to load the 6 NirnayDAG tools.',
      ],
      filepath: 'claude_desktop_config.json',
      copyLabel: 'Copy command',
      copyText: 'npx -y nirnay-dag init --agent claude-desktop --write',
      code: 'npx -y nirnay-dag init --agent claude-desktop --write\n\n{\n  "mcpServers": {\n    "nirnay-dag": {\n      "command": "npx",\n      "args": ["-y", "nirnay-dag", "mcp"],\n      "env": {\n        "ADR_DIR": "/absolute/path/to/docs/adr"\n      }\n    }\n  }\n}',
      tip: 'A <code>.bak</code> backup is created automatically whenever <code>init --write</code> modifies an existing config.',
    },
    'cli-only': {
      badge: 'Works in any terminal or CI',
      title: 'CLI (No MCP Required)',
      note: 'Any coding agent with shell access—or any GitHub Actions workflow—can run NirnayDAG directly with <code>--json</code>.',
      steps: [
        'Validate your DAG for cycles with <code>npx nirnay-dag validate ./docs/adr</code>.',
        'Check file governance with <code>npx nirnay-dag why src/payments/retry.ts ./docs/adr</code>.',
        'Compute blast radius before deprecating a decision with <code>npx nirnay-dag blast ADR-0001 ./docs/adr</code>.',
      ],
      filepath: 'Terminal / CI',
      copyLabel: 'Copy CLI checks',
      copyText: 'npx nirnay-dag validate ./docs/adr --strict && npx nirnay-dag lint ./docs/adr',
      code: '# Validate DAG structure (exit 1 on cycle)\nnpx nirnay-dag validate ./docs/adr --strict\n\n# Check which ADRs govern a file\nnpx nirnay-dag why src/payments/retry.ts ./docs/adr\n\n# Compute blast radius & risk score\nnpx nirnay-dag blast ADR-0001 ./docs/adr --json\n\n# Run 6 lifecycle lint rules\nnpx nirnay-dag lint ./docs/adr',
      tip: 'Install globally via <code>npm i -g nirnay-dag</code> to use the short <code>ndag</code> binary.',
    },
  };

  var cTabs = document.querySelectorAll('.ctab');
  var clientPanel = document.getElementById('client-panel');
  var prevClientIdx = 0;

  function renderStepsWithGoalGradient(steps) {
    var ol = document.getElementById('cp-ol');
    if (!ol) return;
    ol.innerHTML = steps
      .map(function (s, idx) {
        return (
          '<li>' +
          '<button type="button" class="step-check" data-step="' +
          idx +
          '" aria-pressed="false" aria-label="Mark step ' +
          (idx + 1) +
          ' done"></button>' +
          '<span>' +
          s +
          '</span>' +
          '</li>'
        );
      })
      .join('');
    updateGoalProgress();
  }

  function updateGoalProgress() {
    var checks = document.querySelectorAll('#cp-ol .step-check');
    var doneCount = 0;
    checks.forEach(function (c) {
      if (c.classList.contains('done')) doneCount++;
    });
    var total = Math.max(1, checks.length);
    var pctEl = document.getElementById('cp-goal-pct');
    var fillEl = document.getElementById('cp-goal-fill');
    if (pctEl) pctEl.textContent = doneCount + ' / ' + total + ' steps';
    if (fillEl) fillEl.style.transform = 'scaleX(' + (doneCount / total).toFixed(2) + ')';
  }

  document.addEventListener('click', function (e) {
    var chk = e.target && e.target.closest ? e.target.closest('.step-check') : null;
    if (chk) {
      var isDone = chk.classList.toggle('done');
      chk.textContent = isDone ? '✓' : '';
      chk.setAttribute('aria-pressed', isDone ? 'true' : 'false');
      updateGoalProgress();
      return;
    }
    var copyTrigger = e.target && e.target.closest ? e.target.closest('#cp-copy-btn') : null;
    if (copyTrigger) {
      var firstChk = document.querySelector('#cp-ol .step-check');
      if (firstChk && !firstChk.classList.contains('done')) {
        firstChk.classList.add('done');
        firstChk.textContent = '✓';
        firstChk.setAttribute('aria-pressed', 'true');
        updateGoalProgress();
      }
    }
  });

  // Initialize Antigravity steps with interactive goal-gradient checkboxes
  renderStepsWithGoalGradient(clients.antigravity.steps);

  cTabs.forEach(function (tab, idx) {
    tab.addEventListener('click', function () {
      var key = tab.getAttribute('data-client');
      var data = clients[key];
      if (!data) return;

      var dir = idx >= prevClientIdx ? '16px' : '-16px';
      prevClientIdx = idx;
      if (clientPanel) clientPanel.style.setProperty('--dir', dir);

      cTabs.forEach(function (t) {
        var on = t === tab;
        t.classList.toggle('on', on);
        t.setAttribute('aria-selected', on ? 'true' : 'false');
      });

      document.querySelector('.cp-badge').textContent = data.badge;
      document.getElementById('cp-title').textContent = data.title;
      document.getElementById('cp-note').innerHTML = data.note;
      renderStepsWithGoalGradient(data.steps);
      document.getElementById('cp-filepath').textContent = data.filepath;
      document.getElementById('cp-pre').innerHTML = '<code>' + escapeHtml(data.code) + '</code>';
      document.getElementById('cp-tip').innerHTML = data.tip;

      var copyBtn = document.getElementById('cp-copy-btn');
      copyBtn.setAttribute('data-copy', data.copyText);
      copyBtn.setAttribute('data-label', data.copyLabel);
      copyBtn.querySelector('span').textContent = data.copyLabel;

      triggerSwap(clientPanel);
    });
  });

  // 11. MCP Tools Inspector + 3D Tilt Spotlight
  var tools = {
    get_adrs_for_files: {
      desc: 'Rejects absolute paths, traversal segments, null bytes, and symlinks. Resolves matching <code>affects</code> globs and walks upstream hard-dependency ancestors.',
      code: '// Input\n{ "paths": ["src/payments/retry.ts"] }\n\n// Output\n{\n  "results": [{\n    "file": "src/payments/retry.ts",\n    "decisions": [{\n      "id": "ADR-0003",\n      "title": "Retry Failed Payments with Exponential Backoff",\n      "status": "accepted",\n      "matchingGlob": "src/payments/**",\n      "ancestors": [\n        { "id": "ADR-0002", "title": "Event-Driven Order Processing", "status": "accepted" },\n        { "id": "ADR-0001", "title": "Use PostgreSQL as the Primary Database", "status": "accepted" }\n      ]\n    }]\n  }]\n}',
    },
    query_blast_radius: {
      desc: 'Computes downstream cascading dependents, affected systems, and v2 structural risk score (0–100) before changing or deprecating a decision.',
      code: '// Input\n{ "id": "ADR-0001", "includeSoft": false }\n\n// Output\n{\n  "directDependents": ["ADR-0002", "ADR-0004", "ADR-0006"],\n  "totalCascadingDownstream": ["ADR-0002", "ADR-0004", "ADR-0006", "ADR-0003"],\n  "maxDepth": 2,\n  "riskModelVersion": "v2",\n  "architectureRiskScore": 49,\n  "riskLevel": "Medium"\n}',
    },
    validate_architecture: {
      desc: 'Validates the ADR dependency graph for cycles, missing dependencies, mutual references, root decisions, and topological order.',
      code: '// Input\n{}\n\n// Output\n{\n  "hasCycles": false,\n  "cyclePath": [],\n  "missingDependencies": [],\n  "mutualReferences": [],\n  "rootDecisions": ["ADR-0001"],\n  "topologicalOrder": ["ADR-0001", "ADR-0002"]\n}',
    },
    lint_architecture: {
      desc: 'Runs all 6 built-in lifecycle rules: <code>accepted-depends-on-deprecated</code>, <code>superseded-without-successor</code>, <code>broken-supersedes</code>, <code>orphan</code>, <code>affects-no-match</code>, and <code>deprecated-governs-code</code>.',
      code: '// Input\n{}\n\n// Output (example finding)\n{\n  "findings": [{\n    "ruleId": "deprecated-governs-code",\n    "severity": "warn",\n    "message": "Deprecated decision ADR-0005 still governs existing files via affects.",\n    "files": ["0005-store-sessions-in-mongodb.md"],\n    "nodeId": "ADR-0005",\n    "supersededBy": ["ADR-0006"]\n  }],\n  "hasErrors": false\n}',
    },
    get_adr_context: {
      desc: 'Returns full Markdown sections—Context, Decision, Consequences (positive/negative), and Deciders—for a specific ADR ID.',
      code: '// Input\n{ "id": "ADR-0001" }\n\n// Output\n{\n  "id": "ADR-0001",\n  "title": "Use PostgreSQL as the Primary Database",\n  "status": "accepted",\n  "tags": ["database"],\n  "context": "...",\n  "decision": "...",\n  "consequences": { "positive": ["..."], "negative": ["..."] }\n}',
    },
    list_adrs: {
      desc: 'Lists Architecture Decision Records in the repository, optionally filtered by <code>status</code> or <code>tag</code>.',
      code: '// Input\n{ "status": "accepted", "tag": "database" }\n\n// Output\n[{\n  "id": "ADR-0001",\n  "title": "Use PostgreSQL as the Primary Database",\n  "status": "accepted",\n  "tags": ["database"]\n}]',
    },
  };

  var toolItems = document.querySelectorAll('.tool-item');
  var tiltCardEl = document.getElementById('tilt-card');
  toolItems.forEach(function (item) {
    item.addEventListener('click', function () {
      var key = item.getAttribute('data-tool');
      var data = tools[key];
      if (!data) return;

      toolItems.forEach(function (el) {
        var on = el === item;
        el.classList.toggle('on', on);
        el.setAttribute('aria-selected', on ? 'true' : 'false');
      });

      document.getElementById('tc-title').textContent = key;
      document.getElementById('tc-desc').innerHTML = data.desc;
      document.getElementById('tc-pre').innerHTML = '<code>' + escapeHtml(data.code) + '</code>';
      triggerSwap(tiltCardEl);
    });
  });

  var tiltEl = document.getElementById('tool-tilt');
  if (tiltEl && !prefersReducedMotion && tiltCardEl) {
    tiltEl.addEventListener('pointermove', function (e) {
      var rect = tiltEl.getBoundingClientRect();
      var px = (e.clientX - rect.left) / rect.width;
      var py = (e.clientY - rect.top) / rect.height;
      tiltCardEl.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
      tiltCardEl.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      tiltCardEl.style.setProperty('--rx', ((0.5 - py) * 7).toFixed(2) + 'deg');
      tiltCardEl.style.setProperty('--ry', ((px - 0.5) * 7).toFixed(2) + 'deg');
    });
    tiltEl.addEventListener('pointerleave', function () {
      tiltCardEl.style.setProperty('--rx', '0deg');
      tiltCardEl.style.setProperty('--ry', '0deg');
    });
  }

  // 12. CLI Command Pills Switcher
  var cliCmds = {
    validate: {
      label: 'ndag validate',
      copy: 'npx nirnay-dag validate ./docs/adr',
      out: '$ npx nirnay-dag validate ./adrs\n\nArchitecture DAG validated successfully.\n  - Total ADRs: 2\n  - Root Decisions: 1\n  - Zero Cycles: Verified',
    },
    blast: {
      label: 'ndag blast',
      copy: 'npx nirnay-dag blast ADR-0001 ./docs/adr',
      out: '$ npx nirnay-dag blast ADR-0001 ./docs/adr\n\nDirect Dependents: 3 | Cascade Count: 4 | Max Depth: 2 | Risk Score: 49/100 (Medium)\nCascading Impacts:\n - ADR-0002\n - ADR-0004\n - ADR-0006\n - ADR-0003',
    },
    why: {
      label: 'ndag why',
      copy: 'npx nirnay-dag why src/payments/retry.ts ./docs/adr',
      out: '$ npx nirnay-dag why src/payments/retry.ts ./docs/adr\n\nsrc/payments/retry.ts\n  ADR-0003 — Retry Failed Payments with Exponential Backoff [accepted] (glob: src/payments/**)\n    Upstream constraints: ADR-0002 (accepted), ADR-0001 (accepted)',
    },
    lint: {
      label: 'ndag lint',
      copy: 'npx nirnay-dag lint ./docs/adr',
      out: '$ npx nirnay-dag lint ./docs/adr\n\nwarn | deprecated-governs-code | 0005-store-sessions-in-mongodb.md | Deprecated decision ADR-0005 still governs existing files via affects.\nSummary: 0 error(s), 1 warning(s), 0 info(s)',
    },
    serve: {
      label: 'ndag serve',
      copy: 'npx -y nirnay-dag serve ./docs/adr',
      out: '$ npx -y nirnay-dag serve ./docs/adr\n\nServing interactive NirnayDAG graph UI at http://127.0.0.1:5173\n(Binds to 127.0.0.1 only)',
    },
    doctor: {
      label: 'ndag doctor',
      copy: 'npx -y nirnay-dag doctor',
      out: '$ npx -y nirnay-dag doctor\n\nRuns environment, ADR corpus, DAG integrity, and MCP stdio handshake diagnostics.',
    },
  };

  var cmdPills = document.querySelectorAll('.cmd-pill');
  var cmdBox = document.getElementById('cmd-box');
  var prevCmdIdx = 0;
  cmdPills.forEach(function (pill, idx) {
    pill.addEventListener('click', function () {
      var key = pill.getAttribute('data-cmd');
      var data = cliCmds[key];
      if (!data) return;

      var dir = idx >= prevCmdIdx ? '14px' : '-14px';
      prevCmdIdx = idx;
      if (cmdBox) cmdBox.style.setProperty('--dir', dir);

      cmdPills.forEach(function (p) {
        p.classList.toggle('on', p === pill);
      });

      document.getElementById('cmd-label').textContent = data.label;
      document.getElementById('cmd-pre').innerHTML = '<code>' + escapeHtml(data.out) + '</code>';
      var btn = document.getElementById('cmd-copy-btn');
      btn.setAttribute('data-copy', data.copy);
      btn.setAttribute('data-label', 'Copy');
      btn.querySelector('span').textContent = 'Copy';
      triggerSwap(cmdBox);
    });
  });

  // 13. Scramble decode on #decode
  var decodeEl = document.getElementById('decode');
  if (decodeEl && !prefersReducedMotion && 'IntersectionObserver' in window) {
    var targetText = decodeEl.getAttribute('data-text') || decodeEl.textContent;
    var glyphs = '!<>-_\\/[]{}—=+*^?#________';
    var decoded = false;

    var decodeObs = new IntersectionObserver(
      function (entries) {
        if (decoded || !entries[0].isIntersecting) return;
        decoded = true;
        var frame = 0;
        var totalFrames = 24;
        var timer = window.setInterval(function () {
          frame++;
          var revealCount = Math.floor((frame / totalFrames) * targetText.length);
          var out = '';
          for (var i = 0; i < targetText.length; i++) {
            if (i < revealCount || targetText[i] === ' ') {
              out += targetText[i];
            } else {
              out += glyphs[Math.floor(Math.random() * glyphs.length)];
            }
          }
          decodeEl.textContent = out;
          if (frame >= totalFrames) {
            decodeEl.textContent = targetText;
            window.clearInterval(timer);
          }
        }, 26);
      },
      { threshold: 0.35 }
    );
    decodeObs.observe(decodeEl);
  }

  // 14. Count-up metrics
  var figNums = document.querySelectorAll('#figs b[data-count]');
  if (figNums.length && 'IntersectionObserver' in window) {
    var counted = false;
    var figObs = new IntersectionObserver(
      function (entries) {
        if (counted || !entries[0].isIntersecting) return;
        counted = true;
        figNums.forEach(function (el) {
          var target = parseInt(el.getAttribute('data-count'), 10);
          if (prefersReducedMotion) {
            el.textContent = target.toLocaleString();
            return;
          }
          var start = performance.now();
          var dur = 900;
          function tick(now) {
            var p = Math.min(1, (now - start) / dur);
            var eased = 1 - Math.pow(1 - p, 3);
            el.textContent = Math.round(eased * target).toLocaleString();
            if (p < 1) {
              window.requestAnimationFrame(tick);
            } else {
              el.textContent = target.toLocaleString();
            }
          }
          window.requestAnimationFrame(tick);
        });
      },
      { threshold: 0.3 }
    );
    figObs.observe(document.getElementById('figs'));
  }

  // 15. Copy handler with pop confirmation
  document.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('[data-copy], [data-copy-target]') : null;
    if (!btn) return;

    var text = btn.getAttribute('data-copy');
    if (!text) {
      var targetId = btn.getAttribute('data-copy-target');
      var targetEl = targetId ? document.getElementById(targetId) : null;
      text = targetEl ? targetEl.textContent : '';
    }
    if (!text) return;

    var span = btn.querySelector('span');
    var orig = btn.getAttribute('data-label') || (span ? span.textContent : 'Copy');

    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    }
    btn.classList.remove('copied');
    void btn.offsetWidth;
    btn.classList.add('copied');
    if (span) {
      span.textContent = '✓ Copied';
      window.setTimeout(function () {
        span.textContent = orig;
        btn.classList.remove('copied');
      }, 1600);
    }
  });

  function triggerSwap(el) {
    if (!el || prefersReducedMotion) return;
    el.classList.remove('swap');
    void el.offsetWidth;
    el.classList.add('swap');
  }

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
})();
