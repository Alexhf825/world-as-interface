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
    const data = replay?.fullData;
    if (!data?.timeline) {
      if (loading.hasAttribute('data-replay-error')) showEmbeddedReplay();
      return;
    }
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

    if (scene.whole_building && loading.hidden && replay.model && replay.model !== framedBuilding && data.points.length) {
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

    if (replay.model && loading.hidden && !viewport.hasAttribute('data-reveal-pending')) showEmbeddedReplay();
  }

  progress.addEventListener('input', sync);
  const timer = window.setInterval(sync, 120);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) window.clearInterval(timer);
  });
  sync();
})();
