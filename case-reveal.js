// Case pages: each block fades up a little, once, when it is first scrolled to.
// Nothing is hidden unless this script runs, and only what is still below the
// first screen, so the opening view and visitors without JS see a plain page.
(function () {
  if (!('IntersectionObserver' in window)) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var STAGGER = 70;
  var DURATION = 600;

  var fold = window.innerHeight;
  var blocks = Array.prototype.filter.call(
    document.querySelectorAll('.case-section > .wrap > *, .case-section .finding-row'),
    function (el) { return el.getBoundingClientRect().top > fold; }
  );
  if (!blocks.length) return;

  function show(el) {
    el.classList.remove('is-waiting');
    observer.unobserve(el);
  }

  function arrive(el, delay) {
    el.style.transitionDelay = delay + 'ms';
    el.classList.add('is-arriving');
    show(el);
    setTimeout(function () {
      el.classList.remove('is-arriving');
      el.style.transitionDelay = '';
    }, DURATION + delay + 50);
  }

  var observer = new IntersectionObserver(function (entries) {
    var reached = entries
      .filter(function (entry) { return entry.isIntersecting; })
      .map(function (entry) { return blocks.indexOf(entry.target); })
      .sort(function (a, b) { return a - b; });
    if (!reached.length) return;

    // jumping down the page (contents menu, End key) skips blocks: those are
    // simply there when the visitor scrolls back up
    blocks.slice(0, reached[0]).forEach(function (el) {
      if (el.classList.contains('is-waiting')) show(el);
    });
    reached.forEach(function (index, i) { arrive(blocks[index], i * STAGGER); });
  }, { rootMargin: '0px 0px -8% 0px' });

  blocks.forEach(function (el) {
    el.classList.add('is-waiting');
    observer.observe(el);
  });

  // keyboard focus must never land on something invisible
  document.addEventListener('focusin', function (event) {
    var block = event.target.closest('.is-waiting');
    if (block) show(block);
  });
})();
