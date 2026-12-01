import * as THREE from 'three';

export const PHOTO_FILTERS = {
  plain: { label: '기본', tint: [1, 1, 1], saturation: 1, contrast: 1 },
  mono: { label: '흑백', tint: [1, 1, 1], saturation: 0, contrast: 1.12 },
  film: { label: '필름', tint: [1.09, 1.02, .88], saturation: .78, contrast: .92 },
  sunset: { label: '노을', tint: [1.22, .97, .77], saturation: 1.14, contrast: 1.04 },
};

export function createPhotoGrade(renderer, scene, camera) {
  const stage = new THREE.Scene();
  const screen = new THREE.Camera();
  const size = new THREE.Vector2();
  const uniforms = {
    frame: { value: null }, depth: { value: null }, pixel: { value: new THREE.Vector2() },
    cameraNear: { value: camera.near }, cameraFar: { value: camera.far },
    focus: { value: 12 }, blur: { value: 0 }, exposure: { value: 1 },
    saturation: { value: 1 }, contrast: { value: 1 }, vignette: { value: 0 },
    tint: { value: new THREE.Vector3(1, 1, 1) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, depthTest: false, depthWrite: false,
    vertexShader: `
      varying vec2 texUv;
      void main() { texUv = uv; gl_Position = vec4(position.xy, 0., 1.); }
    `,
    fragmentShader: `
      #include <packing>
      varying vec2 texUv;
      uniform sampler2D frame, depth;
      uniform vec2 pixel;
      uniform float cameraNear, cameraFar, focus, blur, exposure, saturation, contrast, vignette;
      uniform vec3 tint;
      float distanceAt(vec2 uv) {
        return -perspectiveDepthToViewZ(texture2D(depth, uv).x, cameraNear, cameraFar);
      }
      void main() {
        vec3 col = texture2D(frame, texUv).rgb;
        if (blur > 0.) {
          float z = distanceAt(texUv);
          float radius = blur * smoothstep(.09, .85, abs(z - focus) / max(z, focus));
          float lod = log2(max(1., radius * .43));
          vec3 sum = texture2D(frame, texUv, lod).rgb * 2.;
          float weight = 2.;
          for (int i = 0; i < 10; ++i) {
            float r = sqrt((float(i) + .5) / 10.);
            float a = float(i) * 2.399963;
            vec2 uv = texUv + vec2(cos(a), sin(a)) * radius * pixel * r;
            float tap = distanceAt(uv);
            float w = (1. - .65 * r * r) * (1. - smoothstep(.17, .65, abs(tap - z) / max(tap, z)));
            sum += texture2D(frame, uv, lod).rgb * w;
            weight += w;
          }
          col = sum / weight;
        }
        col *= exposure * tint;
        float luma = dot(col, vec3(.2126, .7152, .0722));
        col = max(vec3(0.), mix(vec3(luma), col, saturation));
        col = max(vec3(0.), (col - .18) * contrast + .18);
        col *= 1. - vignette * smoothstep(.2, .71, length(texUv - .5));
        gl_FragColor = vec4(col, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  stage.add(mesh);
  let target = null;
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  const depthSupported = renderer.capabilities.isWebGL2;

  function release() {
    target?.dispose();
    target = null;
    uniforms.frame.value = uniforms.depth.value = null;
  }

  function draw(values, allowBlur) {
    renderer.getDrawingBufferSize(size);
    const useDepth = depthSupported && allowBlur && values.blur > 0;
    if (!target || target.width !== size.x || target.height !== size.y || !!target.depthTexture !== useDepth) {
      release();
      target = new THREE.WebGLRenderTarget(size.x, size.y, {
        type: hdr ? THREE.HalfFloatType : THREE.UnsignedByteType,
        minFilter: useDepth ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
        generateMipmaps: useDepth,
        depthTexture: useDepth ? new THREE.DepthTexture(size.x, size.y) : null,
      });
      uniforms.frame.value = target.texture;
      uniforms.depth.value = target.depthTexture ?? target.texture;
    }
    const filter = PHOTO_FILTERS[values.filter];
    uniforms.pixel.value.set(1 / size.x, 1 / size.y);
    uniforms.cameraNear.value = camera.near;
    uniforms.cameraFar.value = camera.far;
    uniforms.focus.value = values.focus;
    uniforms.blur.value = useDepth ? values.blur * size.y / 720 : 0;
    uniforms.exposure.value = 2 ** values.exposure;
    uniforms.saturation.value = values.saturation * filter.saturation;
    uniforms.contrast.value = values.contrast * filter.contrast;
    uniforms.vignette.value = values.vignette;
    uniforms.tint.value.fromArray(filter.tint);
    const previous = renderer.getRenderTarget();
    try {
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
    } finally {
      renderer.setRenderTarget(previous);
    }
    renderer.render(stage, screen);
  }

  return { draw, release, depthSupported };
}
