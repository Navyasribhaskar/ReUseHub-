import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function createKraftTexture(withHeart = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#D7897F';
    ctx.fillRect(0, 0, 512, 512);
    // Subtle corrugated fiber lines
    for (let i = 0; i < 64; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(92,61,30,0.06)' : 'rgba(255,244,224,0.05)';
      ctx.fillRect(0, i * 8, 512, 3);
    }
    // Tape strip across top border
    ctx.fillStyle = 'rgba(61,110,126,0.92)';
    ctx.fillRect(0, 210, 512, 42);
    if (withHeart) {
      ctx.save();
      ctx.translate(256, 330);
      ctx.fillStyle = '#3D6E7E';
      ctx.beginPath();
      ctx.moveTo(0, 42);
      ctx.bezierCurveTo(-68, -6, -68, -62, -32, -62);
      ctx.bezierCurveTo(-12, -62, 0, -44, 0, -34);
      ctx.bezierCurveTo(0, -44, 12, -62, 32, -62);
      ctx.bezierCurveTo(68, -62, 68, -6, 0, 42);
      ctx.fill();
      ctx.restore();
      ctx.fillStyle = '#F4F8F7';
      ctx.font = '600 28px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('ReUseHub', 256, 240);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHeartMesh(colorHex: number): THREE.Mesh {
  const s = new THREE.Shape();
  s.moveTo(0, -0.18);
  s.bezierCurveTo(0.28, -0.02, 0.34, 0.24, 0.16, 0.28);
  s.bezierCurveTo(0.06, 0.3, 0.0, 0.22, 0, 0.16);
  s.bezierCurveTo(0, 0.22, -0.06, 0.3, -0.16, 0.28);
  s.bezierCurveTo(-0.34, 0.24, -0.28, -0.02, 0, -0.18);
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 4,
  });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: colorHex,
    roughness: 0.26,
    metalness: 0.38,
    emissive: 0xd7897f,
    emissiveIntensity: 0.28,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  return mesh;
}

function buildFoldedSweater(): THREE.Group {
  const g = new THREE.Group();
  const knitMat = new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.88 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.82 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.48), knitMat);
  base.castShadow = true;
  g.add(base);
  const fold = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.14, 0.44), trimMat);
  fold.position.y = 0.14;
  g.add(fold);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 8, 20), new THREE.MeshStandardMaterial({ color: 0xf4f8f7, roughness: 0.85 }));
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.22, 0);
  g.add(collar);
  return g;
}

function buildSchoolBook(): THREE.Group {
  const g = new THREE.Group();
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.55 });
  const pageMat = new THREE.MeshStandardMaterial({ color: 0xf4f8f7, roughness: 0.82 });
  const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.45 });
  const pages = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.13, 0.56), pageMat);
  g.add(pages);
  const top = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.032, 0.6), coverMat);
  top.position.y = 0.075;
  top.castShadow = true;
  g.add(top);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.032, 0.6), coverMat);
  bot.position.y = -0.075;
  g.add(bot);
  const spine = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.18, 0.6), coverMat);
  spine.position.x = -0.22;
  g.add(spine);
  const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.015, 0.24), ribbonMat);
  ribbon.position.set(0.06, 0.0, 0.31);
  g.add(ribbon);
  return g;
}

function buildMealBowl(): THREE.Group {
  const g = new THREE.Group();
  const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.22, metalness: 0.04 });
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.28, 22, 16, 0, Math.PI * 2, Math.PI * 0.42, Math.PI * 0.58), ceramicMat);
  bowl.castShadow = true;
  g.add(bowl);
  const broth = new THREE.Mesh(
    new THREE.CircleGeometry(0.26, 22),
    new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.2 }),
  );
  broth.rotation.x = -Math.PI / 2;
  broth.position.y = 0.06;
  g.add(broth);
  const herbMat = new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.68 });
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), herbMat);
    h.position.set(Math.cos(a) * 0.1, 0.09, Math.sin(a) * 0.09);
    g.add(h);
  }
  return g;
}

function buildFreshApple(): THREE.Group {
  const g = new THREE.Group();
  const appleMat = new THREE.MeshStandardMaterial({ color: 0xd7897f, roughness: 0.32, metalness: 0.02 });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 16), appleMat);
  body.scale.set(1, 0.92, 1);
  body.castShadow = true;
  g.add(body);
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.022, 0.12, 8),
    new THREE.MeshStandardMaterial({ color: 0x5c4028, roughness: 0.9 }),
  );
  stem.position.y = 0.21;
  g.add(stem);
  const leaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.02, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.65 }),
  );
  leaf.position.set(0.08, 0.23, 0);
  leaf.rotation.z = 0.45;
  g.add(leaf);
  return g;
}

function buildGroceryTote(): THREE.Group {
  const g = new THREE.Group();
  const canvasMat = new THREE.MeshStandardMaterial({ color: 0xf4f8f7, roughness: 0.88 });
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.65 });
  const bag = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.42, 0.2), canvasMat);
  bag.castShadow = true;
  g.add(bag);
  const handleGeo = new THREE.TorusGeometry(0.1, 0.022, 8, 18, Math.PI);
  const hF = new THREE.Mesh(handleGeo, strapMat);
  hF.position.set(0, 0.21, 0.08);
  g.add(hF);
  const hB = new THREE.Mesh(handleGeo, strapMat);
  hB.position.set(0, 0.21, -0.08);
  g.add(hB);
  const tag = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 0.14, 0.03),
    new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.5 }),
  );
  tag.position.set(0, 0.0, 0.11);
  g.add(tag);
  return g;
}

export function DonationBox3D({ className = '' }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fallbackMode, setFallbackMode] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isSoftwareGl = detectSoftwareGl();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setFallbackMode(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0x000000, 0);

    const width = Math.max(280, container.clientWidth);
    const height = Math.max(280, container.clientHeight);
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 50);
    camera.position.set(0, 2.55, 7.1);
    camera.lookAt(0, 0.25, 0);

    // Warm studio 3-point lighting
    scene.add(new THREE.HemisphereLight(0xfff9ed, 0x6398a9, 0.95));
    const key = new THREE.DirectionalLight(0xffeeda, 2.2);
    key.position.set(5, 8, 6);
    key.castShadow = !isSoftwareGl;
    if (key.castShadow) {
      key.shadow.mapSize.set(1024, 1024);
      key.shadow.camera.left = -4;
      key.shadow.camera.right = 4;
      key.shadow.camera.top = 4;
      key.shadow.camera.bottom = -4;
      key.shadow.bias = -0.0005;
    }
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x96c7b3, 0.8);
    rim.position.set(-5, 3, -5);
    scene.add(rim);

    const stage = new THREE.Group();
    scene.add(stage);

    // Realistic composite 3D Donation Box
    const boxGroup = new THREE.Group();
    boxGroup.position.y = -0.55;
    const kraftPlain = createKraftTexture(false);
    const kraftHeart = createKraftTexture(true);
    const wallMatPlain = new THREE.MeshStandardMaterial({ map: kraftPlain, roughness: 0.78 });
    const wallMatFront = new THREE.MeshStandardMaterial({ map: kraftHeart, roughness: 0.75 });
    const innerMat = new THREE.MeshStandardMaterial({ color: 0x8d6338, roughness: 0.9 });

    const w = 1.9;
    const h = 1.25;
    const d = 1.55;
    const t = 0.06;

    // Floor + 4 walls (so box genuinely looks hollow inside!)
    const bottom = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), innerMat);
    bottom.position.y = -h / 2;
    bottom.receiveShadow = true;
    boxGroup.add(bottom);

    const front = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMatFront);
    front.position.set(0, 0, d / 2 - t / 2);
    front.castShadow = true;
    boxGroup.add(front);

    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), wallMatPlain);
    back.position.set(0, 0, -d / 2 + t / 2);
    back.castShadow = true;
    boxGroup.add(back);

    const left = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - t * 2), wallMatPlain);
    left.position.set(-w / 2 + t / 2, 0, 0);
    left.castShadow = true;
    boxGroup.add(left);

    const right = new THREE.Mesh(new THREE.BoxGeometry(t, h, d - t * 2), wallMatPlain);
    right.position.set(w / 2 - t / 2, 0, 0);
    right.castShadow = true;
    boxGroup.add(right);

    // Hinged top flaps (animate open on cursor hover / wave)
    const flapPivotF = new THREE.Group();
    flapPivotF.position.set(0, h / 2, d / 2);
    const flapF = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, t, d * 0.48), wallMatPlain);
    flapF.position.set(0, 0, -d * 0.24);
    flapPivotF.add(flapF);
    boxGroup.add(flapPivotF);

    const flapPivotB = new THREE.Group();
    flapPivotB.position.set(0, h / 2, -d / 2);
    const flapB = new THREE.Mesh(new THREE.BoxGeometry(w - 0.04, t, d * 0.48), wallMatPlain);
    flapB.position.set(0, 0, d * 0.24);
    flapPivotB.add(flapB);
    boxGroup.add(flapPivotB);

    const flapPivotL = new THREE.Group();
    flapPivotL.position.set(-w / 2, h / 2, 0);
    const flapL = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, t, d - 0.08), wallMatPlain);
    flapL.position.set(w * 0.18, 0, 0);
    flapPivotL.add(flapL);
    boxGroup.add(flapPivotL);

    const flapPivotR = new THREE.Group();
    flapPivotR.position.set(w / 2, h / 2, 0);
    const flapR = new THREE.Mesh(new THREE.BoxGeometry(w * 0.36, t, d - 0.08), wallMatPlain);
    flapR.position.set(-w * 0.18, 0, 0);
    flapPivotR.add(flapR);
    boxGroup.add(flapPivotR);

    stage.add(boxGroup);

    // Soft grounding ring shadow
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(1.75, 42),
      new THREE.MeshBasicMaterial({
        color: 0x1f363e,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = -1.25;
    stage.add(shadowDisc);

    // Floating donated essentials rising smoothly around the open box
    const heart = createHeartMesh(0xf9b95c);
    heart.position.set(0, 1.38, 0);
    stage.add(heart);

    const floaters = [
      { mesh: buildFoldedSweater(), radius: 1.75, height: 0.72, speed: 0.22, offset: 0.0 },
      { mesh: buildSchoolBook(), radius: 1.95, height: 1.25, speed: -0.18, offset: 1.3 },
      { mesh: buildMealBowl(), radius: 1.65, height: 0.25, speed: 0.26, offset: 2.5 },
      { mesh: buildFreshApple(), radius: 1.5, height: 1.48, speed: -0.24, offset: 3.7 },
      { mesh: buildGroceryTote(), radius: 2.0, height: 0.55, speed: 0.2, offset: 4.9 },
    ];
    floaters.forEach((f) => stage.add(f.mesh));

    // Warm floating sparkle motes via InstancedMesh
    const moteCount = 30;
    const moteGeo = new THREE.OctahedronGeometry(0.045, 0);
    const moteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35, metalness: 0.2 });
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    motes.frustumCulled = false;
    const moteMeta = Array.from({ length: moteCount }, (_, i) => {
      const r = 1.15 + ((i * 29) % 100) / 55;
      const a = (i / moteCount) * Math.PI * 2;
      const y = -0.3 + ((i * 23) % 100) / 42;
      const s = 0.6 + (i % 4) * 0.25;
      const colors = [0xf9b95c, 0x96c7b3, 0xf4f8f7, 0xd7897f];
      _color.setHex(colors[i % colors.length]);
      motes.setColorAt(i, _color);
      return { r, a, y, s, p: i * 0.8 };
    });
    if (motes.instanceColor) motes.instanceColor.needsUpdate = true;
    stage.add(motes);

    if (!isSoftwareGl) renderer.compile(scene, camera);

    // Cursor & drag interaction
    let targetPtrX = 0;
    let targetPtrY = 0;
    let hovered = false;
    let dragging = false;
    let dragRotY = 0;
    let lastX = 0;

    const onMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      targetPtrX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      targetPtrY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (dragging) {
        dragRotY += (e.clientX - lastX) * 0.01;
        lastX = e.clientX;
      }
    };
    const onEnter = () => {
      hovered = true;
    };
    const onLeave = () => {
      hovered = false;
      dragging = false;
      targetPtrX = 0;
      targetPtrY = 0;
    };
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onUp = () => {
      dragging = false;
    };

    container.addEventListener('pointermove', onMove);
    container.addEventListener('pointerenter', onEnter);
    container.addEventListener('pointerleave', onLeave);
    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);

    const onResize = () => {
      const w2 = Math.max(280, container.clientWidth);
      const h2 = Math.max(280, container.clientHeight);
      camera.aspect = w2 / h2;
      camera.updateProjectionMatrix();
      renderer.setSize(w2, h2);
    };
    window.addEventListener('resize', onResize);

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let rotX = 0.08;
    let rotY = -0.4;
    let flapOpen = 2.05;

    function updateScene(elapsed: number, dt: number) {
      rotY = THREE.MathUtils.damp(rotY, -0.35 + targetPtrX * 0.55 + dragRotY + elapsed * 0.14, 4, dt);
      rotX = THREE.MathUtils.damp(rotX, 0.08 + targetPtrY * 0.22, 4, dt);
      stage.rotation.y = rotY;
      stage.rotation.x = rotX;
      boxGroup.position.y = -0.55 + Math.sin(elapsed * 1.1) * 0.06;

      // Flaps open wide smoothly on hover
      const desiredOpen = hovered ? 2.45 : 2.0 + Math.sin(elapsed * 0.9) * 0.12;
      flapOpen = THREE.MathUtils.damp(flapOpen, desiredOpen, 3.6, dt);
      flapPivotF.rotation.x = flapOpen;
      flapPivotB.rotation.x = -flapOpen;
      flapPivotL.rotation.z = flapOpen * 0.95;
      flapPivotR.rotation.z = -flapOpen * 0.95;

      // Central warm heart floats and rotates gently
      heart.position.y = 1.15 + Math.sin(elapsed * 1.6) * 0.12 + (hovered ? 0.18 : 0);
      heart.rotation.y = elapsed * 0.7;

      // Essentials orbit smoothly around the open donation box
      const spread = hovered ? 1.12 : 1.0;
      floaters.forEach((f, idx) => {
        const a = f.offset + elapsed * f.speed;
        f.mesh.position.set(
          Math.cos(a) * f.radius * spread,
          f.height + Math.sin(elapsed * 1.4 + idx) * 0.15,
          Math.sin(a) * (f.radius * 0.78) * spread,
        );
        f.mesh.rotation.y = elapsed * 0.45 + idx;
        f.mesh.rotation.x = Math.sin(elapsed * 0.7 + idx) * 0.18;
      });

      for (let i = 0; i < moteCount; i++) {
        const m = moteMeta[i];
        const a = m.a + elapsed * 0.18;
        _vec3.set(
          Math.cos(a) * m.r,
          m.y + Math.sin(elapsed * 0.9 + m.p) * 0.16,
          Math.sin(a) * m.r,
        );
        _euler.set(elapsed * 0.5 + m.p, elapsed * 0.7, m.p);
        _quat.setFromEuler(_euler);
        _scale.setScalar(m.s);
        _mat4.compose(_vec3, _quat, _scale);
        motes.setMatrixAt(i, _mat4);
      }
      motes.instanceMatrix.needsUpdate = true;
    }

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush?.();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync?.(sync);
          return;
        }
        const st = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (st === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync?.(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const dt = Math.min(clock.getDelta(), 0.05);
      updateScene(clock.getElapsedTime(), dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    }

    if (prefersReduced) {
      updateScene(1.0, 0.016);
      renderer.render(scene, camera);
    } else {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      container.removeEventListener('pointermove', onMove);
      container.removeEventListener('pointerenter', onEnter);
      container.removeEventListener('pointerleave', onLeave);
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
      kraftPlain.dispose();
      kraftHeart.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
    };
  }, []);

  if (fallbackMode) {
    return (
      <div className={`flex items-center justify-center rounded-3xl bg-[#E6F3EE]/60 border border-[#B7D6C9] p-10 ${className}`}>
        <div className="text-center space-y-2">
          <div className="mx-auto w-24 h-24 rounded-2xl bg-[#F9B95C]/25 border-2 border-[#3D6E7E] flex items-center justify-center text-2xl font-display font-semibold text-[#3D6E7E]">
            Box
          </div>
          <p className="text-xs font-medium text-[#3D6E7E]">Open community donation box</p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full cursor-grab active:cursor-grabbing select-none touch-none ${className}`}
      aria-label="Interactive 3D donation box with floating clothes, books, meal bowl, apple, and grocery tote"
      role="img"
    />
  );
}
