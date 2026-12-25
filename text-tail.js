// Chinese paragraphs can wrap anywhere, so a last line is often one stray
// character. Keep the final few characters together so they wrap as a group.
(function () {
  var KEEP = 6;
  var CJK = /[\u4e00-\u9fff]/;
  var selector = '.case-section p, .case-section li, .case-section figcaption';

  document.querySelectorAll(selector).forEach(function (block) {
    if (block.textContent.trim().length < KEEP * 2) return;

    // last text node that holds words, not only a closing full stop
    var walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    var node, last = null;
    while ((node = walker.nextNode())) {
      if (/[\u4e00-\u9fffA-Za-z0-9]/.test(node.data)) last = node;
    }
    if (!last) return;

    var end = last.data.replace(/\s+$/, '').length;
    var start = end - KEEP;
    if (start <= 0) return;

    var tail = last.data.slice(start, end);
    if (!CJK.test(tail)) return;

    var range = document.createRange();
    // own tag, not a span: several cards style every span as a label
    var group = document.createElement('text-tail');
    group.style.whiteSpace = 'nowrap';
    range.setStart(last, start);
    range.setEnd(last, end);
    range.surroundContents(group);
  });
})();
