import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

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

function buildHeartSculpture(): THREE.Group {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(0, -0.78);
  s.bezierCurveTo(1.05, -0.15, 1.25, 0.85, 0.56, 1.02);
  s.bezierCurveTo(0.22, 1.1, 0.02, 0.78, 0, 0.62);
  s.bezierCurveTo(-0.02, 0.78, -0.22, 1.1, -0.56, 1.02);
  s.bezierCurveTo(-1.25, 0.85, -1.05, -0.15, 0, -0.78);

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.36,
    bevelEnabled: true,
    bevelThickness: 0.14,
    bevelSize: 0.12,
    bevelSegments: 5,
  });
  geo.center();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xf9b95c,
    roughness: 0.28,
    metalness: 0.42,
    emissive: 0xd7897f,
    emissiveIntensity: 0.22,
  });
  const heart = new THREE.Mesh(geo, mat);
  heart.castShadow = true;
  g.add(heart);

  // Intertwined unity rings symbolizing community support
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.48, 0.06, 14, 72),
    new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.38, metalness: 0.22 }),
  );
  ring1.rotation.x = 0.45;
  ring1.rotation.y = 0.25;
  g.add(ring1);

  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.66, 0.042, 12, 72),
    new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.38, metalness: 0.18 }),
  );
  ring2.rotation.x = -0.52;
  ring2.rotation.y = -0.4;
  g.add(ring2);

  return g;
}

export function UnitySymbol3D({
  progressRef,
  className = '',
}: {
  progressRef: React.MutableRefObject<number>;
  className?: string;
}) {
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
    camera.position.set(0, 0.4, 7.6);
    camera.lookAt(0, 0, 0);

    scene.add(new THREE.HemisphereLight(0xfefbf2, 0x6398a9, 1.05));
    const key = new THREE.DirectionalLight(0xfff0d4, 2.1);
    key.position.set(5, 7, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x96c7b3, 0.85);
    rim.position.set(-5, -2, -4);
    scene.add(rim);

    const root = new THREE.Group();
    scene.add(root);

    // Central community-support sculpture revealed as objects converge
    const heartSymbol = buildHeartSculpture();
    root.add(heartSymbol);

    // 10 distinct donated object miniatures that converge inward into the heart symbol
    const specs: { geo: THREE.BufferGeometry; color: number; startPos: [number, number, number]; targetAngle: number; rough: number }[] = [
      { geo: new THREE.BoxGeometry(0.55, 0.42, 0.45), color: 0xc99864, startPos: [-3.4, 1.8, 0.8], targetAngle: 0.0, rough: 0.78 }, // Donation box
      { geo: new THREE.BoxGeometry(0.52, 0.16, 0.42), color: 0x6398a9, startPos: [3.2, 2.0, -0.4], targetAngle: 0.62, rough: 0.86 }, // Folded coat
      { geo: new THREE.BoxGeometry(0.38, 0.5, 0.14), color: 0x96c7b3, startPos: [-3.6, -0.8, -0.6], targetAngle: 1.25, rough: 0.55 }, // Textbook
      { geo: new THREE.SphereGeometry(0.24, 18, 14), color: 0xd7897f, startPos: [3.5, -0.6, 1.1], targetAngle: 1.88, rough: 0.3 }, // Apple
      { geo: new THREE.CylinderGeometry(0.26, 0.18, 0.24, 18), color: 0xffffff, startPos: [-2.4, 2.6, -1.2], targetAngle: 2.5, rough: 0.25 }, // Meal bowl
      { geo: new THREE.BoxGeometry(0.34, 0.44, 0.2), color: 0xf4f8f7, startPos: [2.3, 2.5, 0.9], targetAngle: 3.14, rough: 0.82 }, // Grocery tote
      { geo: new THREE.CylinderGeometry(0.28, 0.28, 0.14, 18), color: 0xd9a15b, startPos: [-2.8, -2.2, 1.0], targetAngle: 3.77, rough: 0.7 }, // Bread loaf
      { geo: new THREE.BoxGeometry(0.32, 0.32, 0.32), color: 0xf9b95c, startPos: [2.9, -2.1, -0.5], targetAngle: 4.4, rough: 0.55 }, // Toy block
      { geo: new THREE.OctahedronGeometry(0.26, 0), color: 0x96c7b3, startPos: [0.2, 3.0, -0.8], targetAngle: 5.02, rough: 0.45 }, // Fresh produce
      { geo: new THREE.BoxGeometry(0.42, 0.32, 0.28), color: 0x3d6e7e, startPos: [-0.2, -2.9, 0.7], targetAngle: 5.65, rough: 0.6 }, // Schoolbag
    ];

    const items = specs.map((s) => {
      const mat = new THREE.MeshStandardMaterial({ color: s.color, roughness: s.rough, metalness: 0.08 });
      const mesh = new THREE.Mesh(s.geo, mat);
      root.add(mesh);
      return { mesh, spec: s };
    });

    if (!isSoftwareGl) renderer.compile(scene, camera);

    let dragY = 0;
    let dragging = false;
    let lastX = 0;
    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
    };
    const onMove = (e: PointerEvent) => {
      if (dragging) {
        dragY += (e.clientX - lastX) * 0.009;
        lastX = e.clientX;
      }
    };
    const onUp = () => {
      dragging = false;
    };

    container.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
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
    let smoothProgress = prefersReduced ? 0.85 : progressRef.current;

    function updateScene(elapsed: number, dt: number) {
      const target = prefersReduced ? 0.85 : THREE.MathUtils.clamp(progressRef.current, 0, 1);
      smoothProgress = THREE.MathUtils.damp(smoothProgress, target, 4.5, dt);
      // Ease out cubic for satisfying snap into unity heart
      const e = 1 - Math.pow(1 - smoothProgress, 3);

      root.rotation.y = elapsed * 0.18 + dragY;
      heartSymbol.scale.setScalar(0.35 + e * 0.72);
      heartSymbol.rotation.y = Math.sin(elapsed * 0.65) * 0.25;

      items.forEach(({ mesh, spec }, idx) => {
        const ringR = 1.6 + (1 - e) * 1.4;
        const a = spec.targetAngle + elapsed * 0.28;
        const tx = Math.cos(a) * ringR * 0.72;
        const ty = Math.sin(a) * ringR * 0.68;
        const tz = Math.sin(a * 2) * 0.35;

        mesh.position.set(
          THREE.MathUtils.lerp(spec.startPos[0], tx, e),
          THREE.MathUtils.lerp(spec.startPos[1], ty, e) + Math.sin(elapsed * 1.2 + idx) * 0.08 * (1 - e * 0.5),
          THREE.MathUtils.lerp(spec.startPos[2], tz, e),
        );
        mesh.scale.setScalar(1.0 - e * 0.42);
        mesh.rotation.x = elapsed * 0.4 + idx;
        mesh.rotation.y = elapsed * 0.5 + idx * 0.7;
      });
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
        if (st === gl.UNSIGNALED) frameId = window.setTimeout(poll, 5);
        else {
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
      updateScene(0.6, 0.016);
      renderer.render(scene, camera);
    } else {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      container.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', onResize);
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
  }, [progressRef]);

  if (fallbackMode) {
    return (
      <div className={`flex items-center justify-center rounded-3xl bg-[#3D6E7E]/10 border border-[#B7D6C9] p-10 ${className}`}>
        <p className="font-display text-xl text-[#3D6E7E]">Every gift unites our community</p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full cursor-grab active:cursor-grabbing select-none touch-none ${className}`}
      aria-label="Scroll-triggered 3D scene where donated items converge into a golden community heart symbol"
      role="img"
    />
  );
}
