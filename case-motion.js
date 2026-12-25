// Case pages: words never move or wait. Only pictures do anything: each develops
// in place, once, starting the moment it enters the screen, so the visitor is
// never kept waiting for one.
// The looks live in style.css under .m-*; this file only decides when.
// Nothing is hidden unless the script runs, and only below the first screen.
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var LONGEST = 1200;      // the transition in the CSS, rounded up
  var IMAGE_PATIENCE = 1500;
  var ICON_WIDTH = 120;    // smaller pictures are icons: left alone

  var waiting = [];
  document.querySelectorAll('.case-section img, .case-section video').forEach(function (media) {
    var box = media.getBoundingClientRect();
    if (box.width < ICON_WIDTH || box.top <= window.innerHeight) return;
    waiting.push(media);
  });
  if (!waiting.length) return;

  function settle(media) {
    entered.unobserve(media);
    media.classList.remove('m-wait');
  }

  function whenReady(media, run) {
    if (media.tagName !== 'IMG' || media.complete) return run();
    var done = false;
    function once() { if (!done) { done = true; run(); } }
    media.addEventListener('load', once);
    media.addEventListener('error', once);
    setTimeout(once, IMAGE_PATIENCE);
  }

  var entered = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      if (!entry.isIntersecting) return;
      var media = entry.target;
      entered.unobserve(media);
      whenReady(media, function () {
        if (!media.classList.contains('m-wait')) return;
        media.classList.add('m-go');
        settle(media);
        setTimeout(function () { media.classList.remove('m-go'); }, LONGEST);
      });
    });
  });

  waiting.forEach(function (media) {
    // only fade: line drawings, whose small text shimmers when resized, and
    // pictures with a shadow, which the trimming would cut off until the end
    if (/\.svg/.test(media.currentSrc || media.src) || getComputedStyle(media).boxShadow !== 'none') {
      media.classList.add('m-flat');
    }
    media.classList.add('m-wait');
    entered.observe(media);
  });

  // keyboard focus must never land on something invisible (the film's controls)
  document.addEventListener('focusin', function (event) {
    if (event.target.classList.contains('m-wait')) settle(event.target);
  });
})();
