function createReplayTransition(viewport) {
  const sidebar = viewport.nextElementSibling;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const timing = { duration: 300, easing: 'cubic-bezier(.22, .75, .3, 1)' };
  let previousFrame;
  let sidebarAnimation;

  function clear() {
    previousFrame?.remove();
    previousFrame = null;
    sidebarAnimation?.cancel();
  }

  reducedMotion.addEventListener('change', () => {
    if (reducedMotion.matches) clear();
  });

  return {
    capture(canvas, render) {
      clear();
      if (reducedMotion.matches || !canvas.animate || !canvas.width || !canvas.height) return;

      const frame = document.createElement('canvas');
      frame.width = canvas.width;
      frame.height = canvas.height;
      const context = frame.getContext('2d');
      if (!context) return;

      // Copy immediately after drawing while the WebGL drawing buffer is valid.
      render();
      context.drawImage(canvas, 0, 0);
      frame.className = 'previous-replay';
      frame.setAttribute('aria-hidden', 'true');
      viewport.append(frame);
      previousFrame = frame;
    },

    reveal() {
      const frame = previousFrame;
      if (!frame) return;
      const fade = frame.animate([{ opacity: 1 }, { opacity: 0 }], timing);
      fade.onfinish = () => {
        frame.remove();
        if (previousFrame === frame) previousFrame = null;
      };
      sidebarAnimation = sidebar.animate(
        [{ opacity: .55, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }],
        timing,
      );
    },
  };
}
