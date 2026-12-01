import { mobileGraphics } from './gfxConfig.js';
import { graphicsTier } from './settings.js';

// Install on the world scene so direct and post-processed draws share the same budget.
export function limitMobileShadows(scene, mainCamera, quality) {
  if (!mobileGraphics) return;
  const sun = scene.children.find(object => object.isDirectionalLight && object.castShadow);
  if (!sun) return;

  const { shadow } = sun;
  const camera = shadow.camera;
  const original = { left: camera.left, right: camera.right, top: camera.top, bottom: camera.bottom, far: camera.far };
  const beforeRender = scene.onBeforeRender;
  let radius = -original.left;

  scene.onBeforeRender = function (renderer, world, view, target) {
    beforeRender.call(this, renderer, world, view, target);
    if (view !== mainCamera) return;

    const auto = quality() === 'auto';
    const tier = auto ? graphicsTier() : 0;
    const nextRadius = auto ? (tier > 0 ? 33 : 46) : -original.left;
    if (nextRadius !== radius) {
      if (auto) Object.assign(camera, { left: -nextRadius, right: nextRadius, top: nextRadius, bottom: -nextRadius, far: 185 });
      else Object.assign(camera, original);
      camera.updateProjectionMatrix();
      shadow.needsUpdate = true;
      radius = nextRadius;
    }

    if (!auto || !sun.castShadow) return;
    const size = tier > 0 ? 512 : 1024;
    if (shadow.mapSize.x !== size || shadow.mapSize.y !== size) {
      shadow.mapSize.set(size, size);
      shadow.map?.dispose();
      shadow.map = null;
      shadow.needsUpdate = true;
    }
  };
}
