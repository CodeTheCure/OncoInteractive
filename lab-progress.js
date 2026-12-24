/*
 * Lightweight local progress, citation rendering, toast feedback, confetti,
 * and keyboard shortcuts shared across OncoInteractive labs.
 * Stores completion state only in browser localStorage (no accounts, no tracking).
 */
(function () {
  "use strict";

  var KEY = "oncointeractive-progress-v1";
  var TOTAL_LABS = 4;

  function readStore() {
    try {
      var raw = localStorage.getItem(KEY);
      var parsed = raw ? JSON.parse(raw) : {};
      return parsed && typeof parsed === "object" ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function writeStore(data) {
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (_) {
      /* ignore private mode / storage quota errors */
    }
  }

  function getLab(labId) {
    var store = readStore();
    var entry = store[labId];
    if (!entry || typeof entry !== "object") {
      return { steps: [], completed: false };
    }
    return {
      steps: Array.isArray(entry.steps) ? entry.steps : [],
      completed: Boolean(entry.completed),
    };
  }

  function markStepDone(labId, stepIndex, totalSteps) {
    var store = readStore();
    var entry = getLab(labId);
    if (entry.steps.indexOf(stepIndex) === -1) {
      entry.steps.push(stepIndex);
      entry.steps.sort(function (a, b) { return a - b; });
    }
    if (typeof totalSteps === "number" && entry.steps.length >= totalSteps) {
      entry.completed = true;
    }
    store[labId] = entry;
    writeStore(store);
    return entry;
  }

  function markLabDone(labId, totalSteps) {
    var store = readStore();
    var entry = getLab(labId);
    if (typeof totalSteps === "number") {
      entry.steps = [];
      for (var i = 0; i < totalSteps; i++) entry.steps.push(i);
    }
    entry.completed = true;
    store[labId] = entry;
    writeStore(store);
    return entry;
  }

  function countCompleted(ids) {
    var store = readStore();
    var done = 0;
    ids.forEach(function (id) {
      if (store[id] && store[id].completed) done++;
    });
    return done;
  }

  function renderCitations(hostEl, citations, badgeEl) {
    if (!hostEl) return;
    hostEl.innerHTML = "";
    var list = Array.isArray(citations) ? citations : [];
    if (badgeEl) {
      badgeEl.textContent = list.length
        ? list.length + (list.length === 1 ? " source" : " sources")
        : "";
      badgeEl.hidden = list.length === 0;
    }
    if (!list.length) return;

    var heading = document.createElement("h3");
    heading.className = "citations-h";
    heading.textContent = "Research & citations";
    hostEl.appendChild(heading);

    var ul = document.createElement("ul");
    ul.className = "cite-list";
    list.forEach(function (c) {
      var li = document.createElement("li");
      li.className = "cite-item";

      var title = document.createElement("span");
      title.className = "cite-title";
      title.textContent = c.title;
      li.appendChild(title);

      var meta = document.createElement("span");
      meta.className = "cite-meta";
      meta.textContent = c.meta;
      li.appendChild(meta);

      if (c.url) {
        var a = document.createElement("a");
        a.className = "cite-link";
        a.href = c.url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        a.textContent = c.linkLabel || "Read source \u2197";
        li.appendChild(a);
      }
      ul.appendChild(li);
    });
    hostEl.appendChild(ul);
  }

  var toastTimer = null;
  function showToast(screenEl, text, tone) {
    if (!screenEl) return;
    var el = screenEl.querySelector(".step-toast");
    if (!el) {
      el = document.createElement("div");
      el.className = "step-toast";
      el.setAttribute("role", "status");
      el.setAttribute("aria-live", "polite");
      screenEl.appendChild(el);
    }
    el.className = "step-toast" + (tone ? " " + tone : "");
    el.textContent = text;
    void el.offsetWidth;
    el.classList.add("on");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      el.classList.remove("on");
    }, 2800);
  }

  function confettiBurst(canvasEl, dur, cols) {
    if (!canvasEl) return;
    var ctx = canvasEl.getContext("2d");
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    canvasEl.width = window.innerWidth * dpr;
    canvasEl.height = window.innerHeight * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var palette = cols || ["#8fd27a", "#ff6b8a", "#e9a21a", "#c8f2ad", "#e9e4d8", "#b9d8ff"];
    var parts = [];
    for (var i = 0; i < 140; i++) {
      var a = -Math.PI / 2 + (Math.random() - 0.5) * 2.3;
      var sp = 5 + Math.random() * 9;
      parts.push({
        x: window.innerWidth / 2 + (Math.random() - 0.5) * 280,
        y: window.innerHeight * 0.56,
        vx: Math.cos(a) * sp * 1.5,
        vy: Math.sin(a) * sp,
        w: 4 + Math.random() * 5,
        h: 7 + Math.random() * 7,
        r: Math.random() * 6.3,
        vr: (Math.random() - 0.5) * 0.5,
        c: palette[i % palette.length],
      });
    }
    var t0 = performance.now();
    (function frame(now) {
      var k = (now - t0) / (dur || 3200);
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      parts.forEach(function (p) {
        p.vy += 0.26;
        p.vx *= 0.994;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, Math.min(1, (1 - k) * 1.5));
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        ctx.restore();
      });
      if (k < 1) requestAnimationFrame(frame);
      else ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    })(performance.now());
  }

  function bindShortcuts(handlers) {
    document.addEventListener("keydown", function (e) {
      var tag = (e.target && e.target.tagName ? e.target.tagName : "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.target && e.target.closest && e.target.closest('[role="slider"]')) {
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape" && handlers.onEscape) {
        handlers.onEscape();
      } else if (e.key === "ArrowRight" && handlers.onNext) {
        handlers.onNext();
      } else if (e.key === "ArrowLeft" && handlers.onPrev) {
        handlers.onPrev();
      } else if ((e.key === "m" || e.key === "M") && handlers.onMore) {
        handlers.onMore();
      } else if ((e.key === "r" || e.key === "R") && handlers.onReset) {
        handlers.onReset();
      } else if (e.key === " " && tag !== "button" && tag !== "a" && handlers.onAct) {
        e.preventDefault();
        handlers.onAct();
      }
    });
  }

  window.OncoLab = {
    TOTAL_LABS: TOTAL_LABS,
    getLab: getLab,
    markStepDone: markStepDone,
    markLabDone: markLabDone,
    countCompleted: countCompleted,
    renderCitations: renderCitations,
    showToast: showToast,
    confettiBurst: confettiBurst,
    bindShortcuts: bindShortcuts,
  };
})();
