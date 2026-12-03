(() => {
  const viewport = document.querySelector('#viewport');
  const loading = document.querySelector('#loading');
  const toggle = document.querySelector('#show-exploration-reveal');
  const revealHelp = document.querySelector('.reveal-help');
  const revealHelpButton = revealHelp.querySelector('button');
  const visibility = window.replayPanoramaVisibility ?? {};
  const uniforms = { revealTime: { value: 0 }, revealEnabled: { value: 1 } };
  let currentModel;
  let atlasTexture;
  let animationFrame;

  function dismissRevealHelp() {
    revealHelp.removeAttribute('data-open');
    revealHelp.setAttribute('data-dismissed', '');
  }

  for (const eventName of ['pointerenter', 'focusin']) {
    revealHelp.addEventListener(eventName, () => revealHelp.removeAttribute('data-dismissed'));
  }
  revealHelpButton.addEventListener('click', () => {
    if (revealHelp.hasAttribute('data-open')) {
      dismissRevealHelp();
      return;
    }
    revealHelp.removeAttribute('data-dismissed');
    revealHelp.setAttribute('data-open', '');
  });
  document.addEventListener('pointerdown', event => {
    if (!revealHelp.contains(event.target)) dismissRevealHelp();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') dismissRevealHelp();
  });

  function sceneMaterials(model) {
    const materials = new Set();
    model.traverse(object => {
      if (!object.isMesh || !object.material) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(material);
      }
    });
    return materials;
  }

  function applyVisibility(materials, revealAtlas) {
    const brickGrid = revealAtlas.size.map(size => Math.ceil(size / revealAtlas.brickSize));
    for (const material of materials) {
      const compile = material.onBeforeCompile;
      material.onBeforeCompile = function(shader, renderer) {
        compile.call(this, shader, renderer);
        Object.assign(shader.uniforms, uniforms, {
          revealAtlas: { value: revealAtlas.texture },
          revealOrigin: { value: revealAtlas.origin },
          revealSize: { value: revealAtlas.size },
          revealAtlasWidth: { value: revealAtlas.width },
          revealBrickGrid: { value: brickGrid },
          revealBrickSize: { value: revealAtlas.brickSize },
          revealCell: { value: revealAtlas.cell },
        });
        shader.vertexShader = 'varying vec3 revealWorldPosition;\n' + shader.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nrevealWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;',
        );
        shader.fragmentShader = `
          varying vec3 revealWorldPosition;
          uniform sampler2D revealAtlas;
          uniform vec3 revealOrigin, revealSize;
          uniform float revealCell, revealTime, revealEnabled;
          uniform int revealAtlasWidth, revealBrickSize;
          uniform ivec3 revealBrickGrid;
          const int unseen = 65535;

          int revealCode(int index) {
            ivec2 pixel = ivec2(index % revealAtlasWidth, index / revealAtlasWidth);
            ivec2 code = ivec2(round(texelFetch(revealAtlas, pixel, 0).rg * 255.0));
            return code.r * 256 + code.g;
          }

          int firstSeenTick(ivec3 voxel) {
            // Directory and bricks are linearized with x changing fastest.
            ivec3 brick = voxel / revealBrickSize;
            int slot = brick.x + revealBrickGrid.x * (brick.y + revealBrickGrid.y * brick.z);
            int brickId = revealCode(slot);
            if (brickId == unseen) return unseen;
            int directorySize = revealBrickGrid.x * revealBrickGrid.y * revealBrickGrid.z;
            int brickVolume = revealBrickSize * revealBrickSize * revealBrickSize;
            ivec3 local = voxel - brick * revealBrickSize;
            int offset = local.x + revealBrickSize * (local.y + revealBrickSize * local.z);
            return revealCode(directorySize + brickId * brickVolume + offset);
          }
        ` + shader.fragmentShader.replace('#include <tonemapping_fragment>', `
          if (revealEnabled > 0.5) {
            vec3 grid = (revealWorldPosition - revealOrigin) / revealCell;
            if (any(lessThan(grid, vec3(0.0))) || any(greaterThanEqual(grid, revealSize))) discard;
            int arrival = firstSeenTick(ivec3(grid));
            if (arrival == unseen || float(arrival) > revealTime * 10.0 + 0.001) discard;
          }
          #include <tonemapping_fragment>
        `);
      };
      material.needsUpdate = true;
    }
  }

  async function prepare() {
    const replay = window.evaluationDebug;
    if (!replay?.model || !loading.hidden || !replay.fullData?.points.length) return;
    if (currentModel === replay.model) return;

    if (!currentModel) {
      const beforeRender = replay.scene.onBeforeRender;
      replay.scene.onBeforeRender = function(...args) {
        beforeRender.apply(this, args);
        uniforms.revealTime.value = replay.playback.time;
        uniforms.revealEnabled.value = Number(toggle.checked);
      };
    }
    currentModel = replay.model;
    const model = currentModel;
    const spec = visibility[replay.fullData.case_id];
    viewport.setAttribute('data-reveal-pending', '');
    toggle.disabled = true;

    try {
      const materials = sceneMaterials(model);
      const material = [...materials].find(({ map }) => map && !map.isDataTexture && !map.isCompressedTexture);
      if (spec && material) {
        const image = new Image();
        image.src = spec.file;
        await image.decode();
        if (replay.model !== model) return;

        const Texture = material.map.constructor;
        atlasTexture?.dispose();
        atlasTexture = new Texture(image);
        atlasTexture.flipY = false;
        atlasTexture.generateMipmaps = false;
        atlasTexture.minFilter = atlasTexture.magFilter;
        atlasTexture.needsUpdate = true;
        applyVisibility(materials, { ...spec, texture: atlasTexture, width: image.width });
        if (toggle.checked && replay.playback.followLatest) replay.seek(0);
        toggle.disabled = false;
      }
    } catch (error) {
      console.warn('Could not load panoramic visibility', error);
    } finally {
      if (replay.model === model) {
        viewport.removeAttribute('data-reveal-pending');
        replay.render();
      }
    }
  }

  function watchModel() {
    animationFrame = requestAnimationFrame(watchModel);
    prepare();
  }

  toggle.addEventListener('change', () => window.evaluationDebug?.render());
  animationFrame = requestAnimationFrame(watchModel);
  window.addEventListener('pagehide', event => {
    if (!event.persisted) cancelAnimationFrame(animationFrame);
  });
})();
