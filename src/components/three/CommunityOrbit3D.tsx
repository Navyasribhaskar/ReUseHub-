import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// Pre-allocated scratch helpers outside the render loop (zero per-frame GC)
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

function createWoodTexture(hexBase: string, hexGrain: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = hexBase;
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = hexGrain;
    for (let i = 0; i < 42; i++) {
      ctx.globalAlpha = 0.08 + (i % 5) * 0.03;
      ctx.lineWidth = 1 + (i % 3);
      ctx.beginPath();
      const y = (i / 42) * 256;
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(85, y + Math.sin(i) * 5, 170, y - Math.cos(i) * 5, 256, y);
      ctx.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function buildCommunityIsland(): THREE.Group {
  const group = new THREE.Group();

  // Layered stone/cream circular plinth
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xeae4d1,
    roughness: 0.85,
    metalness: 0.02,
  });
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.38, 0.34, 48), baseMat);
  basePlinth.position.y = -0.34;
  basePlinth.receiveShadow = true;
  group.add(basePlinth);

  // Forest ring trim bevel
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x6398a9,
    roughness: 0.45,
    metalness: 0.12,
  });
  const ringTrim = new THREE.Mesh(new THREE.TorusGeometry(2.16, 0.055, 12, 64), trimMat);
  ringTrim.rotation.x = Math.PI / 2;
  ringTrim.position.y = -0.17;
  group.add(ringTrim);

  // Lush meadow turf surface
  const turfMat = new THREE.MeshStandardMaterial({
    color: 0x96c7b3,
    roughness: 0.88,
    metalness: 0.0,
  });
  const turf = new THREE.Mesh(new THREE.CylinderGeometry(2.04, 2.1, 0.18, 48), turfMat);
  turf.position.y = -0.09;
  turf.receiveShadow = true;
  group.add(turf);

  // Raised cream courtyard circle
  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0xf4f8f7,
    roughness: 0.78,
    metalness: 0.0,
  });
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.06, 36), plazaMat);
  plaza.position.y = 0.03;
  plaza.receiveShadow = true;
  group.add(plaza);

  // Central Community Hub Pavilion (composite 6-part structure)
  const pavilion = new THREE.Group();
  pavilion.position.y = 0.06;

  const woodTex = createWoodTexture('#D7897F', '#8A3F36');
  const woodMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    roughness: 0.72,
    metalness: 0.04,
  });
  const pillarGeo = new THREE.CylinderGeometry(0.045, 0.05, 0.78, 12);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.Mesh(pillarGeo, woodMat);
    p.position.set(Math.cos(a) * 0.56, 0.39, Math.sin(a) * 0.56);
    p.castShadow = true;
    pavilion.add(p);
  }

  // Soft forest-green scalloped pavilion roof
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x6398a9,
    roughness: 0.5,
    metalness: 0.08,
  });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.84, 0.44, 6), roofMat);
  roof.position.y = 0.96;
  roof.rotation.y = Math.PI / 6;
  roof.castShadow = true;
  pavilion.add(roof);

  // Warm orange cupola lantern finial
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xf9b95c,
    roughness: 0.25,
    metalness: 0.65,
    emissive: 0xd17e2c,
    emissiveIntensity: 0.28,
  });
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), brassMat);
  finial.position.y = 1.24;
  pavilion.add(finial);

  // Warm glowing central sharing table
  const tableTop = new THREE.Mesh(
    new THREE.CylinderGeometry(0.32, 0.32, 0.06, 20),
    woodMat,
  );
  tableTop.position.y = 0.26;
  tableTop.castShadow = true;
  pavilion.add(tableTop);

  const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.24, 14), trimMat);
  tableLeg.position.y = 0.12;
  pavilion.add(tableLeg);

  // Tiny stacked donation parcels on the sharing table
  const parcelMat = new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.68 });
  const parcel = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.18), parcelMat);
  parcel.position.set(0.06, 0.36, 0.02);
  parcel.rotation.y = 0.3;
  parcel.castShadow = true;
  pavilion.add(parcel);

  const bowlMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.32 });
  const bowl = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6), bowlMat);
  bowl.position.set(-0.12, 0.32, -0.05);
  bowl.rotation.x = Math.PI;
  pavilion.add(bowl);

  group.add(pavilion);

  // Stylized garden trees around the perimeter
  const treeCoords: [number, number, number][] = [
    [-1.42, 0.0, -0.58],
    [-1.18, 0.0, 1.05],
    [1.36, 0.0, -0.72],
    [1.24, 0.0, 0.96],
    [-0.18, 0.0, -1.55],
    [0.38, 0.0, 1.48],
    [-1.56, 0.0, 0.22],
    [1.62, 0.0, 0.14],
  ];
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6f4e37, roughness: 0.9 });
  const canopyPalette = [0x6398a9, 0x96c7b3, 0x3b9c6e, 0x1e6648];
  treeCoords.forEach(([x, y, z], idx) => {
    const tGroup = new THREE.Group();
    const scale = 0.78 + (idx % 3) * 0.16;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 0.3, 8), trunkMat);
    trunk.position.y = 0.15;
    trunk.castShadow = true;
    tGroup.add(trunk);

    const cMat = new THREE.MeshStandardMaterial({
      color: canopyPalette[idx % canopyPalette.length],
      roughness: 0.72 + (idx % 2) * 0.12,
      metalness: 0.0,
    });
    const mainCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), cMat);
    mainCanopy.position.y = 0.4;
    mainCanopy.castShadow = true;
    tGroup.add(mainCanopy);

    const subCanopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.15, 1), cMat);
    subCanopy.position.set(0.12, 0.32, 0.08);
    tGroup.add(subCanopy);

    tGroup.scale.setScalar(scale);
    tGroup.position.set(x, y, z);
    group.add(tGroup);
  });

  // Subtle decorative terracotta stone paths
  const stepMat = new THREE.MeshStandardMaterial({ color: 0xdfd7c0, roughness: 0.9 });
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    for (let s = 1; s <= 2; s++) {
      const stone = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.03, 12), stepMat);
      stone.position.set(Math.cos(angle) * (1.02 + s * 0.3), 0.015, Math.sin(angle) * (1.02 + s * 0.3));
      group.add(stone);
    }
  }

  return group;
}

function buildDonationBoxNode(): THREE.Group {
  const g = new THREE.Group();
  const boxMat = new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.65, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.38), boxMat);
  body.castShadow = true;
  g.add(body);

  // Cream open top lid flaps
  const flapMat = new THREE.MeshStandardMaterial({ color: 0xdfa064, roughness: 0.72 });
  const flapGeo = new THREE.BoxGeometry(0.24, 0.03, 0.36);
  const flapL = new THREE.Mesh(flapGeo, flapMat);
  flapL.position.set(-0.24, 0.21, 0);
  flapL.rotation.z = 0.45;
  g.add(flapL);

  const flapR = new THREE.Mesh(flapGeo, flapMat);
  flapR.position.set(0.24, 0.21, 0);
  flapR.rotation.z = -0.45;
  g.add(flapR);

  // Forest-green ribbon wrap
  const strapMat = new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.42, metalness: 0.1 });
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.4), strapMat);
  g.add(strap);

  // Folded sweater / food parcel peeking out
  const sweaterMat = new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.85 });
  const item = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), sweaterMat);
  item.position.y = 0.2;
  item.rotation.y = 0.18;
  g.add(item);

  return g;
}

function buildKitchenRestaurantNode(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55 });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.38, 0.46), wallMat);
  base.castShadow = true;
  g.add(base);

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.45, metalness: 0.1 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.09, 0.52), roofMat);
  roof.position.y = 0.22;
  g.add(roof);

  // Warm orange awning
  const awningMat = new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.58 });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, 0.2), awningMat);
  awning.position.set(0, 0.09, 0.28);
  awning.rotation.x = 0.42;
  g.add(awning);

  // Lit storefront window
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xffefd4,
    emissive: 0xf9b95c,
    emissiveIntensity: 0.42,
    roughness: 0.2,
  });
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.02), winMat);
  win.position.set(0, -0.05, 0.235);
  g.add(win);

  return g;
}

function buildVolunteerCourierNode(): THREE.Group {
  const g = new THREE.Group();
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x252b27, roughness: 0.78 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xf9b95c, roughness: 0.3, metalness: 0.65 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x6398a9, roughness: 0.38, metalness: 0.35 });
  const crateMat = new THREE.MeshStandardMaterial({ color: 0xc99660, roughness: 0.75 });

  // Two wheels
  const wheelGeo = new THREE.TorusGeometry(0.14, 0.032, 10, 22);
  const wFront = new THREE.Mesh(wheelGeo, wheelMat);
  wFront.position.set(0.26, -0.1, 0);
  g.add(wFront);

  const wBack = new THREE.Mesh(wheelGeo, wheelMat);
  wBack.position.set(-0.24, -0.1, 0);
  g.add(wBack);

  const hubGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.06, 10);
  const hF = new THREE.Mesh(hubGeo, rimMat);
  hF.rotation.x = Math.PI / 2;
  hF.position.set(0.26, -0.1, 0);
  g.add(hF);

  const hB = new THREE.Mesh(hubGeo, rimMat);
  hB.rotation.x = Math.PI / 2;
  hB.position.set(-0.24, -0.1, 0);
  g.add(hB);

  // Chassis bar
  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.055, 0.08), frameMat);
  frame.position.set(0, -0.02, 0);
  g.add(frame);

  // Front cargo crate carrying rescued food
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), crateMat);
  crate.position.set(0.16, 0.12, 0);
  crate.castShadow = true;
  g.add(crate);

  // Emerald parcel lid
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.07, 0.24),
    new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.6 }),
  );
  lid.position.set(0.16, 0.26, 0);
  g.add(lid);

  return g;
}

function buildShelterHomeNode(): THREE.Group {
  const g = new THREE.Group();
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xf4f8f7, roughness: 0.72 });
  const walls = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.36, 0.44), wallMat);
  walls.castShadow = true;
  g.add(walls);

  const roofMat = new THREE.MeshStandardMaterial({ color: 0x96c7b3, roughness: 0.48, metalness: 0.06 });
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.44, 0.32, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.position.y = 0.34;
  roof.castShadow = true;
  g.add(roof);

  const doorMat = new THREE.MeshStandardMaterial({
    color: 0xf9b95c,
    roughness: 0.4,
    emissive: 0xc2772e,
    emissiveIntensity: 0.28,
  });
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.03), doorMat);
  door.position.set(0, -0.07, 0.225);
  g.add(door);

  return g;
}

export function CommunityOrbit3D({ className = '' }: { className?: string }) {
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

    // Procedural Studio PMREM Environment Map (mandatory for metallic/glossy accents)
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    camera.position.set(0, 3.65, 8.6);
    camera.lookAt(0, 0.15, 0);

    // Balanced 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(0xfefcf2, 0x3d6e7e, 0.95);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.15);
    keyLight.position.set(6, 9, 6);
    keyLight.castShadow = !isSoftwareGl;
    if (keyLight.castShadow) {
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 24;
      keyLight.shadow.camera.left = -4.5;
      keyLight.shadow.camera.right = 4.5;
      keyLight.shadow.camera.top = 4.5;
      keyLight.shadow.camera.bottom = -4.5;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x96c7b3, 0.72);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);

    // Master rotating diorama root
    const world = new THREE.Group();
    scene.add(world);

    const island = buildCommunityIsland();
    world.add(island);

    // Soft grounded halo shadow disc under the floating island
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 2.75, 48),
      new THREE.MeshBasicMaterial({
        color: 0x6398a9,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.82;
    world.add(halo);

    // Two tilted circular orbital pathway rings (donation journey flow)
    const orbitCurveA = new THREE.CatmullRomCurve3(
      Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * 3.05, Math.sin(a * 2) * 0.22 + 0.36, Math.sin(a) * 2.55);
      }),
      true,
    );
    const orbitTubeA = new THREE.Mesh(
      new THREE.TubeGeometry(orbitCurveA, 96, 0.026, 8, true),
      new THREE.MeshStandardMaterial({
        color: 0xf9b95c,
        roughness: 0.32,
        metalness: 0.45,
        emissive: 0xd7897f,
        emissiveIntensity: 0.18,
      }),
    );
    world.add(orbitTubeA);

    const orbitCurveB = new THREE.CatmullRomCurve3(
      Array.from({ length: 48 }, (_, i) => {
        const a = (i / 48) * Math.PI * 2;
        return new THREE.Vector3(Math.cos(a) * 2.68, Math.cos(a * 2) * 0.2 + 0.56, Math.sin(a) * 2.95);
      }),
      true,
    );
    const orbitTubeB = new THREE.Mesh(
      new THREE.TubeGeometry(orbitCurveB, 96, 0.018, 8, true),
      new THREE.MeshStandardMaterial({
        color: 0x96c7b3,
        roughness: 0.4,
        metalness: 0.25,
        transparent: true,
        opacity: 0.72,
      }),
    );
    world.add(orbitTubeB);

    // Four composite journey stations gliding around the orbital path
    const stations = [
      { mesh: buildKitchenRestaurantNode(), offset: 0.0 },
      { mesh: buildDonationBoxNode(), offset: 0.25 },
      { mesh: buildVolunteerCourierNode(), offset: 0.5 },
      { mesh: buildShelterHomeNode(), offset: 0.75 },
    ];
    stations.forEach((s) => world.add(s.mesh));

    // Travelling golden pulse orbs along the orbit path
    const pulseOrbs = Array.from({ length: 4 }, (_, i) => {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.068, 14, 12),
        new THREE.MeshStandardMaterial({
          color: i % 2 === 0 ? 0xf9b95c : 0x96c7b3,
          emissive: i % 2 === 0 ? 0xf9b95c : 0x96c7b3,
          emissiveIntensity: 0.55,
          roughness: 0.2,
        }),
      );
      world.add(m);
      return { mesh: m, offset: i * 0.25 + 0.125 };
    });

    // Instanced ambient floating leaves & warm golden particles (36 instances)
    const particleCount = 36;
    const leafGeo = new THREE.OctahedronGeometry(0.055, 0);
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.45,
      metalness: 0.1,
    });
    const instanced = new THREE.InstancedMesh(leafGeo, leafMat, particleCount);
    instanced.frustumCulled = false;

    const particleMeta = Array.from({ length: particleCount }, (_, i) => {
      const radius = 2.4 + ((i * 37) % 100) / 72;
      const angle = (i / particleCount) * Math.PI * 2;
      const baseY = -0.3 + ((i * 19) % 100) / 48;
      const speed = 0.35 + (i % 5) * 0.08;
      const sc = 0.65 + (i % 4) * 0.22;
      const palette = [0x6398a9, 0x96c7b3, 0xf9b95c, 0x96c7b3];
      _color.setHex(palette[i % palette.length]);
      instanced.setColorAt(i, _color);
      return { radius, angle, baseY, speed, sc, phase: i * 0.7 };
    });
    if (instanced.instanceColor) instanced.instanceColor.needsUpdate = true;
    world.add(instanced);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer interaction (hover parallax + drag tilt)
    let pointerX = 0;
    let pointerY = 0;
    let dragOffsetY = 0;
    let isDragging = false;
    let lastClientX = 0;

    const onPointerMove = (e: PointerEvent) => {
      const rect = container.getBoundingClientRect();
      pointerX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
      pointerY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
      if (isDragging) {
        dragOffsetY += (e.clientX - lastClientX) * 0.008;
        lastClientX = e.clientX;
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      isDragging = true;
      lastClientX = e.clientX;
    };
    const onPointerUp = () => {
      isDragging = false;
    };
    const onPointerLeave = () => {
      isDragging = false;
      pointerX = 0;
      pointerY = 0;
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);
    container.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      const w = Math.max(280, container.clientWidth);
      const h = Math.max(280, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Render loop with software-WebGL pacing & zero per-frame allocations
    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let smoothRotX = 0.08;
    let smoothRotY = -0.35;

    function updateScene(elapsed: number, dt: number) {
      const targetRotY = elapsed * 0.16 + pointerX * 0.42 + dragOffsetY;
      const targetRotX = 0.06 + pointerY * 0.18;
      smoothRotY = THREE.MathUtils.damp(smoothRotY, targetRotY, 3.8, dt);
      smoothRotX = THREE.MathUtils.damp(smoothRotX, targetRotX, 3.8, dt);

      world.rotation.y = smoothRotY;
      world.rotation.x = smoothRotX;
      world.position.y = Math.sin(elapsed * 0.85) * 0.08;

      stations.forEach((s, idx) => {
        const t = (s.offset + elapsed * 0.042) % 1;
        orbitCurveA.getPointAt(t, _vec3);
        s.mesh.position.copy(_vec3);
        s.mesh.position.y += Math.sin(elapsed * 1.5 + idx * 1.6) * 0.07;
        s.mesh.rotation.y = -t * Math.PI * 2 + Math.PI / 2;
      });

      pulseOrbs.forEach((o) => {
        const t = (o.offset + elapsed * 0.085) % 1;
        orbitCurveB.getPointAt(t, _vec3);
        o.mesh.position.copy(_vec3);
      });

      for (let i = 0; i < particleCount; i++) {
        const p = particleMeta[i];
        const a = p.angle + elapsed * 0.12 * p.speed;
        _vec3.set(
          Math.cos(a) * p.radius,
          p.baseY + Math.sin(elapsed * p.speed + p.phase) * 0.18,
          Math.sin(a) * p.radius,
        );
        _euler.set(elapsed * 0.4 + p.phase, elapsed * 0.6, p.phase);
        _quat.setFromEuler(_euler);
        _scale.set(p.sc, p.sc * 0.6, p.sc);
        _mat4.compose(_vec3, _quat, _scale);
        instanced.setMatrixAt(i, _mat4);
      }
      instanced.instanceMatrix.needsUpdate = true;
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
      const elapsed = clock.getElapsedTime();
      updateScene(elapsed, dt);
      renderer.render(scene, camera);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    if (prefersReduced) {
      updateScene(1.2, 0.016);
      renderer.render(scene, camera);
    } else {
      tick();
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointerup', onPointerUp);
      container.removeEventListener('pointerleave', onPointerLeave);
      window.removeEventListener('resize', onResize);

      scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          mats.forEach((m) => {
            const std = m as THREE.MeshStandardMaterial;
            if (std.map) std.map.dispose();
            m.dispose();
          });
        }
      });
      envTex.dispose();
      renderer.dispose();
    };
  }, []);

  if (fallbackMode) {
    return (
      <div
        className={`flex items-center justify-center rounded-3xl bg-[#3D6E7E]/5 border border-[#CFDDE0] p-8 ${className}`}
        aria-label="Community circular donation visual"
      >
        <div className="text-center space-y-2">
          <div className="mx-auto w-24 h-24 rounded-full border-4 border-[#F9B95C] bg-[#2E6A56]/15 flex items-center justify-center">
            <div className="w-12 h-12 rounded-full bg-[#3D6E7E]" />
          </div>
          <p className="text-xs font-medium text-[#3D6E7E]">
            Circular community exchange
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      className={`relative w-full h-full cursor-grab active:cursor-grabbing select-none touch-none ${className}`}
      aria-label="Interactive 3D illustration of ReUseHub connecting kitchens, donation boxes, volunteers, and shelters"
      role="img"
    />
  );
}
