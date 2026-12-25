// Click a picture on a case page to look closer. The picture itself travels
// from its place in the text to the middle of the screen, and back again when
// closed – nothing new pops up. A second click goes in to read small print.
// Without <dialog> support or without this script the pictures stay as they are.
(function () {
  if (!window.HTMLDialogElement || !Element.prototype.animate) return;

  var CURVE = 'cubic-bezier(.32,.72,0,1)';
  var OPEN = 560, CLOSE = 420, CLOSER = 460;
  var ICON_WIDTH = 120; // smaller pictures are icons
  var still = window.matchMedia('(prefers-reduced-motion: reduce)');

  // a cover that is a live scene (Tata) keeps its own dragging and zooming
  var pictures = [].filter.call(
    document.querySelectorAll('.project-hero__inner > img, .case-section img'),
    function (image) { return image.offsetWidth >= ICON_WIDTH && !image.closest('a, button'); }
  );
  if (!pictures.length) return;

  var dialog = document.createElement('dialog');
  dialog.className = 'zoom';
  dialog.setAttribute('aria-label', '圖片放大檢視');
  dialog.tabIndex = -1;
  dialog.innerHTML =
    '<div class="zoom__veil"></div>' +
    '<div class="zoom__stage"><img class="zoom__picture" alt="" draggable="false"></div>' +
    '<div class="zoom__tools">' +
      '<button type="button" class="zoom__button zoom__closer" aria-label="再放大">' +
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h12"/><path class="zoom__plus" d="M10 4v12"/></svg></button>' +
      '<button type="button" class="zoom__button zoom__close" aria-label="關閉">' +
        '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15"/></svg></button>' +
    '</div>';
  document.body.appendChild(dialog);

  var veil = dialog.querySelector('.zoom__veil');
  var stage = dialog.querySelector('.zoom__stage');
  var picture = dialog.querySelector('.zoom__picture');
  var tools = dialog.querySelector('.zoom__tools');
  var closer = dialog.querySelector('.zoom__closer');

  var source = null;   // the picture in the page that is being looked at
  var near = false;    // second step: close enough to read
  var shown = false;   // from the moment the view opens until it is tidied away
  var leaving = false;
  var flight = null;

  function sizes() {
    var vector = /\.svg/.test(source.currentSrc || source.src);
    // browsers report rounded sizes for some drawings, so go by the frame unless it crops
    var framed = vector && getComputedStyle(source).objectFit !== 'cover';
    var ratio = framed ? source.offsetWidth / source.offsetHeight : source.naturalWidth / source.naturalHeight;
    var most = vector ? Infinity : Math.max(source.naturalWidth, source.offsetWidth);
    var narrow = stage.clientWidth < 700;
    var whole = Math.min(
      stage.clientWidth - (narrow ? 0 : 128),
      (stage.clientHeight - (narrow ? 144 : 96)) * ratio,
      most
    );
    return { ratio: ratio, whole: whole, near: Math.min(most, whole * 2.5) };
  }

  function lay() {
    var size = sizes();
    var width = near ? size.near : size.whole;
    picture.style.width = width + 'px';
    picture.style.height = width / size.ratio + 'px';
    var more = size.near > size.whole * 1.15;
    closer.hidden = !more;
    closer.setAttribute('aria-label', near ? '縮回整張' : '再放大');
    dialog.classList.toggle('is-near', near);
    dialog.classList.toggle('has-more', more);
  }

  // How the picture, laid out in `box`, must be moved to cover `place` exactly.
  // A picture cropped in the page starts out cropped the same way.
  function covering(box, place) {
    var scale = Math.max(place.width / box.width, place.height / box.height);
    var spareX = Math.max(0, box.width - place.width / scale);
    var spareY = Math.max(0, box.height - place.height / scale);
    var crop = getComputedStyle(source).objectPosition.split(' ').map(parseFloat); // always percentages here
    var x = spareX * crop[0] / 100;
    var y = spareY * crop[1] / 100;
    return {
      transform: 'translate(' + (place.left - box.left - x * scale) + 'px,' + (place.top - box.top - y * scale) + 'px) scale(' + scale + ')',
      clipPath: 'inset(' + y + 'px ' + (spareX - x) + 'px ' + (spareY - y) + 'px ' + x + 'px)'
    };
  }
  var AT_REST = { transform: 'none', clipPath: 'inset(0px 0px 0px 0px)' };

  function fly(from, to, duration) {
    if (flight) flight.cancel();
    flight = picture.animate([from, to], { duration: still.matches ? 0 : duration, easing: CURVE, fill: 'both' });
    return flight.finished.catch(function () { return 'interrupted'; });
  }

  function fade(element, to, duration, delay) {
    var from = getComputedStyle(element).opacity;
    element.getAnimations().forEach(function (running) { running.cancel(); });
    element.animate([{ opacity: from }, { opacity: to }],
      { duration: still.matches ? 0 : duration, delay: still.matches ? 0 : delay || 0, easing: 'ease-out', fill: 'both' });
  }

  function holdPage(hold) {
    var root = document.documentElement;
    var bar = window.innerWidth - root.clientWidth;
    root.style.overflow = hold ? 'hidden' : '';
    root.style.paddingRight = hold && bar ? bar + 'px' : '';
  }

  function open(image) {
    if (source || !image.naturalWidth) return; // still loading: nothing to look at yet
    source = image;
    near = false;
    leaving = false;
    picture.src = image.currentSrc || image.src;
    picture.alt = image.alt;
    picture.style.backgroundColor = getComputedStyle(image).backgroundColor;

    // same file as in the page, so this is normally instant; never wait long
    Promise.race([
      picture.decode().catch(function () {}),
      new Promise(function (done) { setTimeout(done, 250); })
    ]).then(function () {
      image.classList.remove('m-wait', 'm-go');
      // still developing (case-motion.js)? finish now, or the start would be off
      image.getAnimations().forEach(function (running) { running.finish(); });
      holdPage(true);
      dialog.showModal();
      shown = true;
      dialog.focus(); // the view itself, so no button lights up on opening
      lay();
      stage.scrollTo(0, 0);
      var start = covering(picture.getBoundingClientRect(), image.getBoundingClientRect());
      image.style.visibility = 'hidden';
      fade(veil, 1, 360);
      fade(tools, 1, 240, 220);
      fly(start, AT_REST, OPEN);
    });
  }

  function close() {
    if (!source || leaving || !dialog.open) return;
    leaving = true;
    var seen = picture.getBoundingClientRect();
    if (flight) flight.cancel();
    var box = picture.getBoundingClientRect();
    fade(tools, 0, 120);
    fade(veil, 0, CLOSE);
    fly(covering(box, seen), covering(box, source.getBoundingClientRect()), CLOSE).then(function () { dialog.close(); tidy(); });
  }

  function tidy() {
    if (!shown) return;
    shown = false;
    source.style.visibility = '';
    if (flight) flight.cancel();
    source.focus({ preventScroll: true });
    [veil, tools].forEach(function (element) {
      element.getAnimations().forEach(function (running) { running.cancel(); });
    });
    holdPage(false);
    source = null;
    leaving = false;
  }
  // for when the browser closes the dialog by itself; the event comes late, so
  // by then another picture may already be opening
  dialog.addEventListener('close', function () { if (!dialog.open) tidy(); });

  // keeps the point under the finger where it is
  function step(x, y) {
    if (leaving || closer.hidden) return;
    var seen = picture.getBoundingClientRect();
    var across = (x - seen.left) / seen.width;
    var down = (y - seen.top) / seen.height;
    if (flight) flight.cancel();
    near = !near;
    lay();
    var box = picture.getBoundingClientRect();
    stage.scrollLeft += box.left + across * box.width - x;
    stage.scrollTop += box.top + down * box.height - y;
    fly(covering(picture.getBoundingClientRect(), seen), AT_REST, CLOSER);
  }

  dialog.querySelector('.zoom__close').addEventListener('click', close);
  closer.addEventListener('click', function () { step(stage.clientWidth / 2, stage.clientHeight / 2); });
  dialog.addEventListener('cancel', function (event) { event.preventDefault(); close(); });
  window.addEventListener('resize', function () {
    if (!dialog.open || leaving) return;
    if (flight) flight.cancel();
    lay();
  });

  // a mouse can drag the picture around once it is larger than the screen
  var grip = null;
  var dragged = false;
  stage.addEventListener('pointerdown', function (event) {
    dragged = false;
    if (event.pointerType !== 'mouse' || event.button || !near) return;
    grip = { x: event.clientX, y: event.clientY, left: stage.scrollLeft, top: stage.scrollTop };
  });
  window.addEventListener('pointermove', function (event) {
    if (!grip) return;
    var x = event.clientX - grip.x, y = event.clientY - grip.y;
    if (Math.abs(x) + Math.abs(y) > 4) dragged = true;
    stage.scrollTo(grip.left - x, grip.top - y);
  });
  window.addEventListener('pointerup', function () { grip = null; });

  stage.addEventListener('click', function (event) {
    if (dragged) { dragged = false; return; }
    if (event.target !== picture || closer.hidden) return close();
    step(event.clientX, event.clientY);
  });

  pictures.forEach(function (image) {
    image.classList.add('can-zoom');
    image.tabIndex = 0;
    image.setAttribute('role', 'button');
    image.setAttribute('aria-haspopup', 'dialog');
    image.setAttribute('aria-label', '放大圖片：' + image.alt);
    image.addEventListener('click', function () { open(image); });
    image.addEventListener('keydown', function (event) {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      open(image);
    });
  });
})();
