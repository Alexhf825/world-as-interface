const viewer = document.querySelector('#replay-frame');
const stage = document.querySelector('#replay-stage');
const placeholder = stage.querySelector('.replay-placeholder img');
const placeholderStatus = stage.querySelector('.replay-placeholder p');
const loadingStatus = document.querySelector('#replay-status');
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
let selected;
let requestId = 0;
let fallbackTimer;
let keyboardActivation = false;

function revealReplay() {
  window.clearTimeout(fallbackTimer);
  stage.removeAttribute('data-loading');
  viewer.inert = false;
  loadingStatus.textContent = '';
  if (keyboardActivation && document.activeElement === selected) viewer.focus({ preventScroll: true });
}

window.addEventListener('message', event => {
  if (event.origin === location.origin && event.source === viewer.contentWindow
      && event.data?.type === '3dworld-replay-ready' && event.data.requestId === String(requestId)) {
    revealReplay();
  }
});

function loadReplay(event) {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();

  const link = event.currentTarget;
  keyboardActivation = event.detail === 0;
  if (selected !== link) {
    selected = link;
    stage.setAttribute('data-loading', '');
    viewer.inert = true;
    viewer.title = '3DWorld-Nav replay · ' + link.dataset.scene;
    const preview = link.closest('.replay-preview').querySelector('img');
    placeholder.src = preview.currentSrc || preview.src;

    const url = new URL(link.href);
    const replayRequest = ++requestId;
    url.searchParams.set('embed', String(replayRequest));
    stage.hidden = false;
    viewer.hidden = false;
    loadingStatus.textContent = placeholderStatus.textContent = 'Loading 3D replay…';
    window.clearTimeout(fallbackTimer);

    // Attach the frame to the layout before the viewer measures its canvas.
    window.requestAnimationFrame(() => {
      if (requestId !== replayRequest) return;
      viewer.src = url.href;
      fallbackTimer = window.setTimeout(() => {
        const viewport = viewer.contentDocument?.querySelector('#viewport');
        if (viewport?.hasAttribute('data-layout-ready')) revealReplay();
        else loadingStatus.textContent = placeholderStatus.textContent = 'Still loading 3D replay…';
      }, 30000);
    });
  }

  stage.scrollIntoView({ block: 'start', behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  if (!viewer.inert && keyboardActivation) viewer.focus({ preventScroll: true });
}

for (const link of document.querySelectorAll('.replay-link')) {
  link.addEventListener('click', loadReplay);
}

const copyBibtex = document.querySelector('#copy-bibtex');
if (copyBibtex && navigator.clipboard?.writeText) {
  const bibtex = document.querySelector('#bibtex-entry');
  const citationStatus = document.querySelector('#citation-status');
  let resetCopyLabel;

  copyBibtex.hidden = false;
  copyBibtex.addEventListener('click', async () => {
    window.clearTimeout(resetCopyLabel);
    try {
      await navigator.clipboard.writeText(bibtex.textContent);
      copyBibtex.textContent = 'Copied!';
      citationStatus.textContent = 'BibTeX copied to the clipboard.';
    } catch {
      window.getSelection()?.selectAllChildren(bibtex);
      copyBibtex.textContent = 'Copy manually';
      citationStatus.textContent = 'BibTeX selected for manual copying.';
    }
    resetCopyLabel = window.setTimeout(() => {
      copyBibtex.textContent = 'Copy BibTeX';
      citationStatus.textContent = '';
    }, 2000);
  });
}
