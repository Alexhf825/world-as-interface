(() => {
  const messageBox = document.querySelector('#agent-message');
  const task = document.querySelector('#replay-task');
  const license = document.querySelector('#dataset-license');
  const progress = document.querySelector('#progress');
  const clip = document.querySelector('#clip');
  const loading = document.querySelector('#loading');
  const viewport = document.querySelector('#viewport');
  const scenes = window.replaySceneDetails;
  const embeddedRequest = new URLSearchParams(location.search).get('embed');
  let currentScene;
  let previous;
  let framedBuilding;
  let announced = false;

  function showEmbeddedReplay() {
    if (!embeddedRequest || announced) return;
    announced = true;
    requestAnimationFrame(() => window.parent.postMessage({
      type: '3dworld-replay-ready', requestId: embeddedRequest,
    }, location.origin));
  }

  function frameBuilding(replay, points) {
    let lowest = Infinity;
    let highest = -Infinity;
    for (const [, elevation] of points) {
      lowest = Math.min(lowest, elevation);
      highest = Math.max(highest, elevation);
    }

    const { camera, controls } = replay;
    const distance = camera.position.distanceTo(controls.target);
    controls.target.z = (lowest + highest) / 2 + (highest - lowest) * .08;
    const viewportScale = Math.max(1, 1.2 / camera.aspect);
    camera.position.set(-.78, .8, .54).normalize()
      .multiplyScalar(distance * 1.2 * viewportScale).add(controls.target);
    controls.update();
    replay.render();
  }

  function sync() {
    const replay = window.evaluationDebug;
    const canvas = replay?.renderer.domElement;
    const width = viewport.clientWidth;
    const height = viewport.clientHeight;
    const layoutReady = Boolean(canvas && width && height && canvas.clientWidth === width && canvas.clientHeight === height
      && Math.abs(replay.camera.aspect - width / height) < .01);
    viewport.toggleAttribute('data-layout-ready', layoutReady);

    if (loading.hasAttribute('data-replay-error') || (!loading.hidden && replay?.diagnostics.errors.length)) {
      showEmbeddedReplay();
      return;
    }

    const data = replay?.fullData;
    if (!data?.timeline) return;
    const scene = scenes[data.case_id];
    if (!scene) return;

    if (scene !== currentScene) {
      task.textContent = scene.task;
      task.hidden = false;
      license.href = scene.license_href;
      license.textContent = scene.license_title;
      license.parentElement.hidden = false;
      const wholeBuilding = scene.whole_building === true;
      if (clip.checked === wholeBuilding) {
        clip.checked = !wholeBuilding;
        clip.dispatchEvent(new Event('change'));
      }
      currentScene = scene;
    }

    const modelReady = layoutReady && replay.model && loading.hidden;
    if (scene.whole_building && modelReady && replay.model !== framedBuilding && data.points.length) {
      frameBuilding(replay, data.points);
      framedBuilding = replay.model;
    }

    const time = replay.playback.time;
    const message = scene.messages.findLast(entry => entry.display_at_s <= time);
    if (message !== previous) {
      messageBox.textContent = message?.text ?? '';
      messageBox.hidden = !message;
      previous = message;
    }

    if (modelReady && !viewport.hasAttribute('data-reveal-pending')) showEmbeddedReplay();
  }

  progress.addEventListener('input', sync);
  const timer = window.setInterval(sync, 120);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) window.clearInterval(timer);
  });
  sync();
})();
