(() => {
  const loading = document.querySelector('#loading');
  const showGoal = document.querySelector('#show-navigation-goal');
  const clip = document.querySelector('#clip');
  const goalsByCase = window.replayNavigationGoals;
  let marker;
  let currentGoal;
  let animationFrame;

  function addMarker(replay, template) {
    // Instantiate the live viewer's circular sprite using the replay's Three.js classes.
    const Sprite = template.constructor;
    const SpriteMaterial = template.material.constructor;
    const CanvasTexture = template.material.map.constructor;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 64;
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff';
    context.beginPath();
    context.arc(32, 32, 32, 0, 2 * Math.PI);
    context.fill();

    const sprite = new Sprite(new SpriteMaterial({
      color: 0x27bf61,
      map: new CanvasTexture(canvas),
      depthTest: true,
      depthWrite: false,
      transparent: true,
    }));
    sprite.name = 'navigation-goal';
    sprite.scale.set(.28, .28, 1);
    sprite.renderOrder = replay.robot.foot.renderOrder - 1;
    sprite.visible = false;
    replay.scene.add(sprite);
    return sprite;
  }

  function goalAtPlaybackTime(replay) {
    if (!replay?.model || !loading.hidden || !showGoal.checked) return;

    const goals = goalsByCase[replay.fullData?.case_id];
    const { time } = replay.playback;
    const goal = goals?.findLast(([start]) => start <= time);
    if (!goal) return;

    const [, , , z] = goal;
    const floor = replay.data?.pose?.position?.[1];
    if (clip.checked && Number.isFinite(floor) && (z < floor - .5 || z > floor + 1.7)) return;
    return goal;
  }

  function updateMarker() {
    animationFrame = requestAnimationFrame(updateMarker);
    const replay = window.evaluationDebug;
    if (!marker) {
      const template = replay?.pins[0]?.sprite;
      if (!template) return;
      marker = addMarker(replay, template);
    }

    const goal = goalAtPlaybackTime(replay);
    if (goal === currentGoal) return;

    currentGoal = goal;
    if (goal) {
      const [, x, y, z] = goal;
      marker.position.set(x, y, z + .06);
    }
    marker.visible = Boolean(goal);
    if (replay.model && loading.hidden) replay.render();
  }

  animationFrame = requestAnimationFrame(updateMarker);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) cancelAnimationFrame(animationFrame);
  });
})();
