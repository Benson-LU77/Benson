// Opening a project from the Projects list carries its small cover over
// to the project page, where it grows into the cover there. Loaded in <head> of
// every page that takes part, because the arriving page must be ready before its first paint.
// The browser does the moving (cross-document view transitions, opted into with
// @view-transition in the CSS). Without support, or without a small cover on
// screen – touch, keyboard, narrow window – pages simply change as before.
(function () {
  if (!('onpagereveal' in window) || !('onpageswap' in window)) return;

  var NAME = 'project-cover';
  var chosen = null; // the small cover of the project being opened

  document.addEventListener('click', function (event) {
    chosen = null;
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    var row = event.target.closest && event.target.closest('.proj-row:hover');
    if (!row) return;
    chosen = document.querySelector('body.proj-active .proj-peek.has-room img.is-on');
  }, true);

  // Pointing at a project fetches its page and what that page needs before it can
  // show – the font settings and the cover – so that a click moves at once
  var fetched = {};
  // Loaded as a style sheet that never applies: Google Fonts answers a plain
  // prefetch separately, and the page would then download the settings again
  function warmStyles(href) {
    if (fetched[href]) return;
    fetched[href] = true;
    var link = document.createElement('link');
    link.rel = 'stylesheet';
    link.media = 'not all';
    link.href = href;
    document.head.appendChild(link);
  }
  document.addEventListener('mouseover', function (event) {
    var row = event.target.closest && event.target.closest('.proj-row');
    if (!row || fetched[row.href]) return;
    fetched[row.href] = true;
    fetch(row.href).then(function (response) {
      return response.ok ? response.text() : '';
    }).then(function (html) {
      var page = new DOMParser().parseFromString(html, 'text/html');
      page.querySelectorAll('link[rel="stylesheet"]').forEach(function (link) {
        warmStyles(new URL(link.getAttribute('href'), row.href).href);
      });
      var cover = page.querySelector('.project-hero__inner img');
      if (cover) new Image().src = new URL(cover.getAttribute('src'), row.href).href;
    }).catch(function () {}); // the click simply loads it all itself
  });

  window.addEventListener('pageswap', function (event) {
    if (!event.viewTransition) return;
    if (!chosen) return event.viewTransition.skipTransition();
    chosen.style.viewTransitionName = NAME;
  });

  window.addEventListener('pagereveal', function (event) {
    if (!event.viewTransition) return;
    // the frame, not the picture: a picture cropped by its frame would arrive uncropped
    var cover = document.querySelector('.project-hero__inner');
    if (!cover) return;
    cover.style.viewTransitionName = NAME;
    document.documentElement.classList.add('cover-carried'); // it is already here: no fade-in
    // anything heavy on the arriving page can wait for this
    window.coverArrived = event.viewTransition.finished.catch(function () {}).then(function () {
      cover.style.viewTransitionName = '';
    });
  });

  // back on the list from the browser's page cache, which keeps it exactly as it
  // was left: forget the last choice and the colours of the row that was hovered
  window.addEventListener('pageshow', function (event) {
    if (!event.persisted) return;
    if (chosen) chosen.style.viewTransitionName = '';
    chosen = null;
    document.body.classList.remove('proj-active');
  });
})();
