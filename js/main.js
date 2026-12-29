/* ============================================================
   Vlad Grigorov — AI Filmmaker
   Lenis smooth scroll bridged to GSAP ScrollTrigger.
   Graceful if the CDN libs fail: the site stays readable.
   ============================================================ */
(function () {
  "use strict";

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var hasGSAP = typeof window.gsap !== "undefined";
  var hasLenis = typeof window.Lenis !== "undefined";

  document.documentElement.style.scrollBehavior = "auto";

  /* ---------- Preloader (counts up, then reveals) ---------- */
  function runPreloader(done) {
    var el = document.getElementById("preloader");
    var count = document.getElementById("preloaderCount");
    document.body.classList.add("is-loading");
    if (!el || !count) { document.body.classList.remove("is-loading"); done(); return; }

    var n = 0;
    var tick = setInterval(function () {
      n += Math.floor(Math.random() * 11) + 4;
      if (n >= 100) { n = 100; clearInterval(tick); }
      count.textContent = n < 10 ? "0" + n : String(n);
      if (n === 100) {
        setTimeout(function () {
          el.style.transition = "opacity .6s ease, transform .8s cubic-bezier(.22,1,.36,1)";
          el.style.opacity = "0";
          el.style.transform = "translateY(-2%)";
          setTimeout(function () {
            el.style.display = "none";
            document.body.classList.remove("is-loading");
            done();
          }, 650);
        }, 250);
      }
    }, 90);
  }

  /* ---------- Tallest the screen has been (css: --vh-max) ----------
     In-app browsers grow the page when their bars slide away, without the
     large-viewport unit (lvh) knowing. The hero pin is sized to at least
     this, so it can never end above the bottom of the screen. Only a CSS
     variable changes - no ScrollTrigger refresh, so nothing re-measures
     mid-scroll. */
  (function trackViewport() {
    var max = 0, root = document.documentElement;
    function update() {
      var h = Math.max(window.innerHeight || 0, root.clientHeight || 0);
      if (h > max) { max = h; root.style.setProperty("--vh-max", max + "px"); }
    }
    update();
    window.addEventListener("resize", update, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener("resize", update, { passive: true });
  })();

  /* ---------- Lenis smooth scroll bridged to GSAP ---------- */
  function initSmoothScroll() {
    if (reduce || !hasLenis) return null;
    var lenis = new window.Lenis({ duration: 1.1, smoothWheel: true });
    if (hasGSAP && window.ScrollTrigger) {
      lenis.on("scroll", window.ScrollTrigger.update);
      window.gsap.ticker.add(function (t) { lenis.raf(t * 1000); });
      window.gsap.ticker.lagSmoothing(0);
    } else {
      function raf(time) { lenis.raf(time); requestAnimationFrame(raf); }
      requestAnimationFrame(raf);
    }
    return lenis;
  }

  /* ---------- Anchor links through Lenis ---------- */
  function wireAnchors(lenis) {
    document.querySelectorAll('a[href^="#"]').forEach(function (a) {
      a.addEventListener("click", function (e) {
        var id = a.getAttribute("href");
        if (id.length < 2) return;
        var target = document.querySelector(id);
        if (!target) return;
        e.preventDefault();
        /* data-anchor-offset="nav": stop below the fixed header, so the
           heading the link points at is not hidden under it. */
        var offset = 0;
        if (a.getAttribute("data-anchor-offset") === "nav") {
          var nav = document.getElementById("nav");
          offset = -((nav ? nav.getBoundingClientRect().height : 0) + 16);
        }
        if (offset) {
          /* Land on the element's resting position: a heading that has not
             played its reveal yet is still pushed down by the tween, and
             measuring it there would stop the scroll that much too far. */
          var ty = 0;
          try { ty = new DOMMatrixReadOnly(getComputedStyle(target).transform).m42 || 0; } catch (err) {}
          var y = target.getBoundingClientRect().top + window.pageYOffset - ty + offset;
          if (lenis) lenis.scrollTo(y, { duration: 1.2 });
          else window.scrollTo({ top: y, behavior: "smooth" });
          return;
        }
        if (lenis) lenis.scrollTo(target, { offset: 0, duration: 1.2 });
        else target.scrollIntoView({ behavior: "smooth" });
      });
    });
  }

  /* ---------- Video lightbox (YouTube and self-hosted) ---------- */
  function initVideoLightbox(lenis) {
    var modal = document.getElementById("videoModal");
    var frame = document.getElementById("videoFrame");
    var closeBtn = document.getElementById("videoClose");
    var lastTrigger = null;
    if (!modal || !frame) return;

    var file = document.getElementById("videoFile");

    /* Two kinds of film: YouTube embeds (data-yt) and files served from the
       site itself (data-video) - client ads that are not on YouTube. Only one
       player is visible at a time; .is-file says which. */
    function open(id, isShort, label, trigger, src, poster) {
      lastTrigger = trigger || null;
      var isFile = !!(src && file);
      modal.classList.toggle("is-file", isFile);
      if (isFile) {
        file.poster = poster || "";
        file.src = src;
        var p = file.play();
        if (p && p.catch) p.catch(function () {});
      } else {
        frame.src = "https://www.youtube-nocookie.com/embed/" + id +
          "?autoplay=1&rel=0&modestbranding=1&playsinline=1";
        frame.title = label || "Video player";
      }
      modal.classList.toggle("is-short", !!isShort);
      modal.classList.add("is-open");
      modal.setAttribute("aria-hidden", "false");
      document.body.style.overflow = "hidden";
      if (lenis && lenis.stop) lenis.stop();
      if (closeBtn) closeBtn.focus();
    }
    function close() {
      modal.classList.remove("is-open");
      modal.setAttribute("aria-hidden", "true");
      frame.src = "";
      frame.title = "Video player";
      if (file) {
        file.pause();
        file.removeAttribute("src");
        file.load();
      }
      modal.classList.remove("is-file");
      document.body.style.overflow = "";
      if (lenis && lenis.start) lenis.start();
      if (lastTrigger) lastTrigger.focus();
      lastTrigger = null;
    }

    document.querySelectorAll("[data-yt], [data-video]").forEach(function (el) {
      function go(e) {
        e.preventDefault();
        open(el.getAttribute("data-yt"), el.hasAttribute("data-short"), el.getAttribute("aria-label"), el,
             el.getAttribute("data-video"), el.getAttribute("data-poster"));
      }
      el.addEventListener("click", go);
      el.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(e); }
      });
    });
    if (closeBtn) closeBtn.addEventListener("click", close);
    modal.addEventListener("click", function (e) {
      if (e.target === modal || e.target.classList.contains("vm__backdrop")) close();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && modal.classList.contains("is-open")) close();
    });
  }

  /* ---------- Animations ---------- */
  function initAnimations() {
    /* Android in-app webviews - which is what a TikTok link opens into -
       hide and re-show the URL bar while you scroll, and each change fires a
       resize. A resize in the middle of a pin makes ScrollTrigger recompute
       the hero's pin-spacer underneath the scroll position, which reads as
       the endcard tearing and snapping back. This is the case the flag
       exists for: ignore resizes that are only the mobile chrome moving. */
    if (hasGSAP && window.ScrollTrigger) {
      window.ScrollTrigger.config({ ignoreMobileResize: true });
    }

    if (reduce || !hasGSAP || !window.ScrollTrigger) return;
    var gsap = window.gsap;
    gsap.registerPlugin(window.ScrollTrigger);

    /* Hero title lines build ON MOUNT (screenshot-safe) */
    gsap.from(".hero [data-reveal]", {
      yPercent: 115, opacity: 0, duration: 1.1, ease: "power4.out",
      stagger: 0.09, delay: 0.15
    });

    /* Hero cinema: a held frame with a slow drift, three narrative beats, and
       a fade to black. Deliberately NOT a fake camera move — scaling a still
       has no parallax and no perspective, so pretending to fly into the
       monitor always read as unfinished. A steady Ken Burns drift is honest
       about being a photograph and lands as an intentional held shot. The
       filmed push-in comes back when the hero is a real clip again. */
    (function heroCinema() {
      var pin = document.getElementById("heroPin");
      if (!pin) return;

      var tl = gsap.timeline({
        scrollTrigger: {
          trigger: "#heroPin", start: "top top", end: "+=540%",
          pin: "#heroPin", scrub: 1, anticipatePin: 1
        }
      });
      tl.to("#heroContent", { opacity: 0, yPercent: -8, ease: "power1.in", duration: 0.10 }, 0)
        .to("#heroScroll", { opacity: 0, duration: 0.06 }, 0)
        /* steady, unaccelerated drift — a held shot breathing, not a zoom */
        .to("#heroMedia", { scale: 1.22, ease: "none", duration: 1 }, 0);

      /* Narrative beats play like title cards over the held frame. Each line
         rises out of its own mask on a stagger, holds long enough to be read,
         then leaves the same way it arrived.

         Transform and opacity only, in BOTH directions. The previous version
         animated `filter: blur()` on the way in and on the way out — blur is
         not GPU-composited, so every scroll frame forced a full repaint (the
         stutter), and because it eased slowly the type spent most of its
         entrance *and* its exit genuinely out of focus (the washed-out look).
         The beat container now holds a flat opacity while it is on screen;
         only the masked lines move. */
      var BEAT_IN = [0.11, 0.37, 0.63];
      gsap.utils.toArray("[data-beat]").forEach(function (beat, i) {
        var IN = BEAT_IN[i];
        var OUT = IN + 0.155;
        var lines = beat.querySelectorAll("[data-mask]");

        /* The container fade only carries the scrim behind the type — it is
           finished before the first line starts moving and doesn't begin
           again until the last line has left, so no glyph is ever animated
           at partial opacity. */
        tl.fromTo(beat, { opacity: 0 },
                  { opacity: 1, ease: "none", duration: 0.03 }, IN - 0.03)
          .fromTo(lines,
                  { yPercent: 130 },
                  { yPercent: 0, ease: "power3.out", duration: 0.06, stagger: 0.015 }, IN)
          /* Exit mirrors the entrance: same distance, same stagger, eased in
             rather than snapped, so the line leaves the frame instead of
             blinking off it. */
          .to(lines, { yPercent: -130, ease: "power2.in", duration: 0.055, stagger: 0.015 }, OUT)
          .to(beat, { opacity: 0, ease: "none", duration: 0.03 }, OUT + 0.085);
      });

      /* Chapter rail: fades in with the first beat, each segment filling as
         its beat plays, so the sequence reads as three deliberate chapters. */
      tl.to("#heroRail", { opacity: 1, ease: "power2.out", duration: 0.04 }, BEAT_IN[0]);
      gsap.utils.toArray("#heroRail i").forEach(function (fill, i) {
        tl.to(fill, { scaleY: 1, ease: "none", duration: 0.2 }, BEAT_IN[i]);
      });
      tl.to("#heroRail", { opacity: 0, ease: "power2.in", duration: 0.04 }, 0.84);

      /* Slow dissolve to black, then the closing card — a sequence ending on
         a title card, rather than a zoom that had to stop somewhere. */
      tl.to("#heroEndcard", { opacity: 1, ease: "power1.inOut", duration: 0.14 }, 0.85)
        .from(".hero__endcard-inner", { opacity: 0, y: 30, ease: "power3.out", duration: 0.07 }, 0.93);
    })();

    /* Interlude: slow parallax drift (transform only).
       Skipped on small screens - the clip is an animated image, so every
       frame is decoded on the main thread, and compositing a scroll-driven
       transform on top of that is what tips a phone into stuttering. The
       drift is the first thing to give up; the loop itself is the point. */
    if (!window.matchMedia("(max-width: 860px)").matches) {
      gsap.to(".interlude__img", {
        yPercent: -12, ease: "none",
        scrollTrigger: { trigger: ".interlude", start: "top bottom", end: "bottom top", scrub: true }
      });
    }

    /* Manifesto: words light up across the scroll */
    var words = gsap.utils.toArray(".manifesto__text [data-word]");
    if (words.length) {
      gsap.to(words, {
        opacity: 1, ease: "none", stagger: 0.5,
        scrollTrigger: { trigger: ".manifesto", start: "top 75%", end: "bottom 60%", scrub: true }
      });
    }

    /* Generic reveals (transform only — never opacity-to-zero gated) */
    gsap.utils.toArray("[data-reveal]").forEach(function (el) {
      if (el.closest(".hero")) return;
      gsap.from(el, {
        y: 40, opacity: 0, duration: 0.9, ease: "power3.out",
        scrollTrigger: { trigger: el, start: "top 88%" }
      });
    });

    /* Project cards rise in, staggered per grid */
    gsap.utils.toArray(".work__grid").forEach(function (grid) {
      gsap.from(grid.querySelectorAll("[data-project]"), {
        y: 60, opacity: 0, duration: 0.9, ease: "power3.out", stagger: 0.12,
        scrollTrigger: { trigger: grid, start: "top 82%" }
      });
    });

    /* Craft rows slide in */
    gsap.from("[data-craft]", {
      x: -30, opacity: 0, duration: 0.7, ease: "power3.out", stagger: 0.08,
      scrollTrigger: { trigger: ".craft__list", start: "top 80%" }
    });

    /* Nav appears after hero */
    gsap.from("#nav", { y: -30, opacity: 0, duration: 0.8, ease: "power3.out", delay: 0.4 });
  }

  /* ---------- Boot ---------- */
  if (document.getElementById("year")) {
    document.getElementById("year").textContent = new Date().getFullYear();
  }

  /* Interlude: a real video loop where it is safe. The animated WebP has to
     stay small for a phone to decode every frame on the main thread, so it
     reads as 480p. An H.264 file decodes in hardware at full quality:
     desktops get the 1920 landscape file, phones a native 4:5 portrait crop.
     TikTok's in-app browser and slow connections keep the WebP (see below).
     The video stays invisible
     until it is actually playing, so a blocked autoplay (iPhone Low Power
     Mode) or a missing file just leaves the WebP showing. */
  function initInterludeVideo() {
    var section = document.querySelector(".interlude");
    var img = document.getElementById("interludeLoop");
    if (!section || !img) return;
    var webpSrc = img.getAttribute("data-src");
    if (!webpSrc) return;
    var base = webpSrc.replace(/interlude-loop\.webp$/, "");
    var imageLoaded = false;
    /* The animated WebP: the fallback wherever the video does not play. */
    function loadImage() {
      if (imageLoaded) return;
      imageLoaded = true;
      var source = section.querySelector("source[data-srcset]");
      if (source) source.setAttribute("srcset", source.getAttribute("data-srcset"));
      img.onerror = function () { img.onerror = null; img.src = base + "interlude-poster.jpg"; };
      img.src = webpSrc;
    }
    function whenNear(fn) {
      if (!("IntersectionObserver" in window)) { fn(); return null; }
      var obs = new IntersectionObserver(function (entries) {
        if (entries.some(function (e) { return e.isIntersecting; })) { obs.disconnect(); fn(); }
      }, { rootMargin: "600px 0px" });
      obs.observe(section);
      return obs;
    }

    var reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var conn = navigator.connection;
    var slow = conn && (conn.saveData || /(^|-)2g$|^3g$/.test(conn.effectiveType || ""));
    /* TikTok's in-app browser forces any <video> full screen on iOS - its
       setting, not ours - so it keeps the WebP. Elsewhere (Safari, Chrome,
       Instagram, Facebook, LinkedIn...) the video is tried. play() is only
       ever called outside a tap, and a webview that does not allow inline
       playback refuses that, so the WebP simply takes over. If one goes full
       screen anyway, the guard below backs out and keeps the WebP for the
       rest of the visit. */
    var ua = navigator.userAgent || "";
    var noVideo = false;
    try { noVideo = !!sessionStorage.getItem("interludeNoVideo"); } catch (e) {}
    if (reduceMotion || slow || noVideo || /musical_ly|Bytedance|TikTok/i.test(ua) || !window.matchMedia) {
      whenNear(loadImage);
      return;
    }

    var wide = window.matchMedia("(min-width: 861px)").matches;
    var v = document.createElement("video");
    v.className = "interlude__img interlude__video";
    v.muted = true; v.defaultMuted = true; v.loop = true; v.playsInline = true;
    v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("loop", "");
    v.setAttribute("aria-hidden", "true"); v.setAttribute("tabindex", "-1");
    v.preload = "none";
    var dead = false, io = null, fallbackTimer = null;
    v.addEventListener("playing", function () {
      v.classList.add("is-playing");
      if (fallbackTimer) { clearTimeout(fallbackTimer); fallbackTimer = null; }
    });
    function bail() {
      if (dead) return;
      dead = true;
      if (io) io.disconnect();
      if (fallbackTimer) clearTimeout(fallbackTimer);
      try { if (v.webkitDisplayingFullscreen && v.webkitExitFullscreen) v.webkitExitFullscreen(); } catch (e) {}
      try { if (document.fullscreenElement === v && document.exitFullscreen) document.exitFullscreen(); } catch (e) {}
      v.pause(); v.removeAttribute("src"); v.load();
      if (v.parentNode) v.parentNode.removeChild(v);
      loadImage();
    }
    v.addEventListener("webkitbeginfullscreen", function () {
      try { sessionStorage.setItem("interludeNoVideo", "1"); } catch (e) {}
      bail();
    });
    v.addEventListener("fullscreenchange", function () {
      if (document.fullscreenElement === v) {
        try { sessionStorage.setItem("interludeNoVideo", "1"); } catch (e) {}
        bail();
      }
    });
    v.addEventListener("error", bail);
    section.insertBefore(v, section.querySelector(".interlude__bars"));
    function load() {
      if (dead || v.src) return;
      v.src = base + (wide ? "interlude-loop.mp4" : "interlude-loop-portrait.mp4");
      var p = v.play();
      /* Refused (no inline playback, autoplay off, Low Power Mode): WebP. */
      if (p && p.catch) p.catch(function (err) {
        /* AbortError is only our own pause() when it scrolls out of view. */
        var name = err && err.name;
        if ((name === "NotAllowedError" || name === "NotSupportedError") && !v.classList.contains("is-playing")) bail();
      });
      /* Not playing after a while (slow network): show the WebP meanwhile;
         the video still fades in on top if it gets there. */
      fallbackTimer = setTimeout(function () { if (!v.classList.contains("is-playing")) loadImage(); }, 5000);
    }
    if ("IntersectionObserver" in window) {
      io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (dead) return;
          if (e.isIntersecting) { load(); if (v.paused && v.src) v.play().catch(function () {}); }
          else if (v.src) v.pause();
        });
      }, { rootMargin: "400px 0px" });
      io.observe(section);
    } else {
      load();
    }
  }


  function boot() {
    var lenis = initSmoothScroll();
    wireAnchors(lenis);
    initVideoLightbox(lenis);
    initInterludeVideo();
    initAnimations();
    if (hasGSAP && window.ScrollTrigger) {
      window.ScrollTrigger.refresh();
      /* Booting on DOMContentLoaded (see below) means web fonts may still be
         swapping in when ScrollTrigger first measures the page. A late font
         swap reflows text height and desyncs every pinned/scrubbed position
         computed before it. Re-measure, without blocking anything, once
         fonts actually settle (and once more after full load as a safety
         net for images/video posters affecting layout). */
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(function () { window.ScrollTrigger.refresh(); });
      }
      window.addEventListener("load", function () { window.ScrollTrigger.refresh(); });
    }
  }

  /* Boot on DOM-ready, not window "load" — "load" waits for every byte of
     every video/image to finish downloading, which can stall the whole site
     behind one large or slow-to-serve file. Videos stream in progressively
     (poster shows immediately) so there is nothing to gain by waiting. */
  function start() { runPreloader(boot); }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
