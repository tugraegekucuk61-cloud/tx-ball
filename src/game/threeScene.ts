import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { BrickSwatch, GameTheme, THEMES } from './themes';
import {
  Ball,
  Brick,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FallingFireball,
  Paddle,
  Particle,
  PlayerId,
  PowerUpCapsule,
  PowerUpType,
  ThemeId,
} from './types';

export const ARENA_W = 24;
export const ARENA_D = 15;
const MAX_PARTICLES = 200;

// Pre-allocated scratch helpers (zero GC inside tick)
const _vec3 = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

export function toWorldX(x2d: number): number {
  return (x2d / CANVAS_WIDTH - 0.5) * ARENA_W;
}

export function toWorldZ(y2d: number): number {
  return (y2d / CANVAS_HEIGHT - 0.5) * ARENA_D;
}

export function toWorldW(w2d: number): number {
  return (w2d / CANVAS_WIDTH) * ARENA_W;
}

export function toWorldD(h2d: number): number {
  return (h2d / CANVAS_HEIGHT) * ARENA_D;
}

export function resolveBrickSwatch(brick: Brick, theme: GameTheme): BrickSwatch {
  if (brick.paletteKey === 'A') return theme.armored2;
  if (brick.paletteKey === 'S') return theme.armored3;
  if (brick.paletteKey === 'E') return theme.explosive;
  return (
    theme.standardPalette[brick.paletteKey as '1' | '2' | '3' | '4' | '5'] ??
    theme.standardPalette['1']
  );
}

const CAPSULE_COLORS: Record<PowerUpType, { body: number; ring: number }> = {
  WIDE: { body: 0x0284c7, ring: 0x7dd3fc },
  MULTI: { body: 0x059669, ring: 0x6ee7b7 },
  FIRE: { body: 0xd97706, ring: 0xfde68a },
  SLOW: { body: 0x4f46e5, ring: 0xa5b4fc },
  LIFE: { body: 0xe11d48, ring: 0xfda4af },
};

export interface ThreeSceneSyncInput {
  bricks: Brick[];
  balls: Ball[];
  paddles: Paddle[];
  capsules: PowerUpCapsule[];
  fallingFireballs: FallingFireball[];
  particles: Particle[];
  shakeTime: number;
  p1WideActive: boolean;
  p2WideActive: boolean;
  isSlowActive: boolean;
  isHazardExpanded: boolean;
  theme: GameTheme;
  elapsedTime: number;
}

interface BrickVisual {
  group: THREE.Group;
  bodyMesh: THREE.Mesh;
  bodyMat: THREE.MeshPhysicalMaterial;
  plateMat?: THREE.MeshStandardMaterial;
  crackMesh?: THREE.Mesh;
  crystalMesh?: THREE.Mesh;
  baseY: number;
}

interface PaddleVisual {
  group: THREE.Group;
  bodyMat: THREE.MeshStandardMaterial;
  capMat: THREE.MeshStandardMaterial;
  railMat: THREE.MeshStandardMaterial;
  playerId: PlayerId;
}

interface BallVisual {
  group: THREE.Group;
  sphereMat: THREE.MeshStandardMaterial;
  auraMat: THREE.MeshBasicMaterial;
  trailMeshes: THREE.Mesh[];
}

interface CapsuleVisual {
  group: THREE.Group;
}

interface FireballVisual {
  group: THREE.Group;
  flameCones: THREE.Mesh[];
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

function createBeveledUnitBrickGeometry(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const w = 0.92;
  const h = 0.88;
  const r = 0.08;
  shape.moveTo(-w / 2 + r, -h / 2);
  shape.lineTo(w / 2 - r, -h / 2);
  shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  shape.lineTo(w / 2, h / 2 - r);
  shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  shape.lineTo(-w / 2 + r, h / 2);
  shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  shape.lineTo(-w / 2, -h / 2 + r);
  shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.78,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.center();
  return geo;
}

function createFloorTexture(theme: GameTheme, maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = theme.floorBase;
  ctx.fillRect(0, 0, 512, 512);

  ctx.strokeStyle = theme.floorLine;
  ctx.lineWidth = theme.id === 'cyber' ? 2.5 : 1.5;

  const step = 64;
  ctx.beginPath();
  for (let i = 0; i <= 512; i += step) {
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 512);
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
  }
  ctx.stroke();

  if (theme.id === 'volcanic') {
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 120);
    ctx.lineTo(140, 190);
    ctx.lineTo(290, 155);
    ctx.lineTo(512, 230);
    ctx.stroke();
  } else if (theme.id === 'abyss') {
    ctx.fillStyle = 'rgba(45, 212, 191, 0.08)';
    ctx.beginPath();
    ctx.arc(160, 180, 90, 0, Math.PI * 2);
    ctx.arc(390, 360, 110, 0, Math.PI * 2);
    ctx.fill();
  } else if (theme.id === 'cyber') {
    ctx.fillStyle = 'rgba(236, 72, 153, 0.15)';
    ctx.fillRect(0, 0, 512, 4);
    ctx.fillRect(0, 0, 4, 512);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 4);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export class ThreeArenaManager {
  public readonly renderer: THREE.WebGLRenderer;
  public readonly scene: THREE.Scene;
  public readonly camera: THREE.PerspectiveCamera;
  public readonly isSoftwareGl: boolean;

  private container: HTMLElement;
  private envRT: THREE.WebGLRenderTarget | null = null;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;

  private arenaGroup: THREE.Group;
  private propsGroup: THREE.Group;
  private floorMat: THREE.MeshStandardMaterial;
  private floorTex: THREE.CanvasTexture | null = null;
  private outerGroundMat: THREE.MeshStandardMaterial;
  private wallMat: THREE.MeshStandardMaterial;
  private wallTrimMat: THREE.MeshStandardMaterial;

  // Shared geometries
  private brickUnitGeo: THREE.BufferGeometry;
  private plateUnitGeo: THREE.BoxGeometry;
  private crackUnitGeo: THREE.BoxGeometry;
  private crystalGeo: THREE.OctahedronGeometry;
  private ballGeo: THREE.SphereGeometry;
  private auraGeo: THREE.SphereGeometry;
  private trailGeo: THREE.SphereGeometry;
  private capsuleBodyGeo: THREE.CapsuleGeometry;
  private capsuleRingGeo: THREE.TorusGeometry;
  private fireballCoreGeo: THREE.SphereGeometry;
  private fireballConeGeo: THREE.ConeGeometry;

  // Active entity visual pools
  private brickVisuals = new Map<number, BrickVisual>();
  private paddleVisuals = new Map<PlayerId, PaddleVisual>();
  private ballVisuals = new Map<number, BallVisual>();
  private capsuleVisuals = new Map<number, CapsuleVisual>();
  private fireballVisuals = new Map<number, FireballVisual>();

  // Pooled 3D Particles
  private particleMesh: THREE.InstancedMesh;
  private particleGeo: THREE.BoxGeometry;
  private particleMat: THREE.MeshStandardMaterial;

  private currentThemeId: ThemeId = 'midnight';
  private baseCamPos = new THREE.Vector3(0, 14.8, 13.6);
  private camLookAt = new THREE.Vector3(0, -0.2, 0.55);

  constructor(container: HTMLElement, initialTheme: GameTheme) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2)
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(initialTheme.fogColor);
    this.scene.fog = new THREE.FogExp2(initialTheme.fogColor, 0.019);

    const width = container.clientWidth || 960;
    const height = container.clientHeight || 600;
    this.camera = new THREE.PerspectiveCamera(44, width / height, 0.1, 140);
    this.camera.position.copy(this.baseCamPos);
    this.camera.lookAt(this.camLookAt);
    this.renderer.setSize(width, height, false);

    // Mandatory Studio Environment Map
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = pmrem.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // 3-Point Studio Lighting Rig
    this.hemiLight = new THREE.HemisphereLight(
      initialTheme.hemiSky,
      initialTheme.hemiGround,
      0.85
    );
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(initialTheme.keyLight, 2.0);
    this.keyLight.position.set(7, 18, 9);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(1024, 1024);
      this.keyLight.shadow.camera.near = 2;
      this.keyLight.shadow.camera.far = 42;
      this.keyLight.shadow.camera.left = -16;
      this.keyLight.shadow.camera.right = 16;
      this.keyLight.shadow.camera.top = 12;
      this.keyLight.shadow.camera.bottom = -12;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(initialTheme.rimLight, 1.15);
    this.rimLight.position.set(-6, 9, -14);
    this.scene.add(this.rimLight);

    // Shared geometries
    this.brickUnitGeo = createBeveledUnitBrickGeometry();
    this.plateUnitGeo = new THREE.BoxGeometry(0.68, 0.14, 0.6);
    this.crackUnitGeo = new THREE.BoxGeometry(0.66, 0.06, 0.07);
    this.crystalGeo = new THREE.OctahedronGeometry(0.18, 0);
    this.ballGeo = new THREE.SphereGeometry(0.22, 24, 18);
    this.auraGeo = new THREE.SphereGeometry(0.32, 16, 12);
    this.trailGeo = new THREE.SphereGeometry(0.16, 10, 8);
    this.capsuleBodyGeo = new THREE.CapsuleGeometry(0.2, 0.6, 6, 12);
    this.capsuleBodyGeo.rotateZ(Math.PI / 2);
    this.capsuleRingGeo = new THREE.TorusGeometry(0.22, 0.04, 8, 16);
    this.capsuleRingGeo.rotateY(Math.PI / 2);
    this.fireballCoreGeo = new THREE.SphereGeometry(0.32, 18, 14);
    this.fireballConeGeo = new THREE.ConeGeometry(0.22, 0.72, 10);

    // Arena Stage & Materials
    this.arenaGroup = new THREE.Group();
    this.propsGroup = new THREE.Group();
    this.scene.add(this.arenaGroup);
    this.scene.add(this.propsGroup);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.floorTex = createFloorTexture(initialTheme, maxAniso);

    this.floorMat = new THREE.MeshStandardMaterial({
      map: this.floorTex,
      roughness: 0.35,
      metalness: 0.45,
    });
    this.outerGroundMat = new THREE.MeshStandardMaterial({
      color: initialTheme.fogColor,
      roughness: 0.85,
      metalness: 0.15,
    });
    this.wallMat = new THREE.MeshStandardMaterial({
      color: initialTheme.wallColor,
      roughness: 0.3,
      metalness: 0.75,
    });
    this.wallTrimMat = new THREE.MeshStandardMaterial({
      color: initialTheme.wallTrim,
      emissive: initialTheme.wallTrim,
      emissiveIntensity: 0.9,
      roughness: 0.25,
      metalness: 0.5,
    });

    this.buildArenaStage();
    this.rebuildEnvironmentProps(initialTheme);

    // Instanced Particle Pool
    this.particleGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    this.particleMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.2,
    });
    this.particleMesh = new THREE.InstancedMesh(
      this.particleGeo,
      this.particleMat,
      MAX_PARTICLES
    );
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.count = 0;
    this.scene.add(this.particleMesh);

    this.currentThemeId = initialTheme.id;

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private buildArenaStage() {
    // Outer grounded floor extending into fog
    const outerGeo = new THREE.PlaneGeometry(160, 140);
    outerGeo.rotateX(-Math.PI / 2);
    const outerFloor = new THREE.Mesh(outerGeo, this.outerGroundMat);
    outerFloor.position.y = -0.36;
    outerFloor.receiveShadow = true;
    this.arenaGroup.add(outerFloor);

    // Playable Arena Deck
    const deckGeo = new THREE.BoxGeometry(ARENA_W + 0.6, 0.34, ARENA_D + 0.6);
    const deck = new THREE.Mesh(deckGeo, this.floorMat);
    deck.position.y = -0.17;
    deck.receiveShadow = true;
    this.arenaGroup.add(deck);

    // Chamfered side & top bumper walls (composite rails + glowing trims)
    const wallHeight = 0.75;
    const wallThick = 0.55;

    const leftWallGeo = new THREE.BoxGeometry(wallThick, wallHeight, ARENA_D + wallThick * 2);
    const leftWall = new THREE.Mesh(leftWallGeo, this.wallMat);
    leftWall.position.set(-ARENA_W / 2 - wallThick / 2, wallHeight / 2 - 0.1, 0);
    leftWall.castShadow = !this.isSoftwareGl;
    leftWall.receiveShadow = true;
    this.arenaGroup.add(leftWall);

    const rightWall = new THREE.Mesh(leftWallGeo, this.wallMat);
    rightWall.position.set(ARENA_W / 2 + wallThick / 2, wallHeight / 2 - 0.1, 0);
    rightWall.castShadow = !this.isSoftwareGl;
    rightWall.receiveShadow = true;
    this.arenaGroup.add(rightWall);

    const topWallGeo = new THREE.BoxGeometry(ARENA_W + wallThick * 2, wallHeight, wallThick);
    const topWall = new THREE.Mesh(topWallGeo, this.wallMat);
    topWall.position.set(0, wallHeight / 2 - 0.1, -ARENA_D / 2 - wallThick / 2);
    topWall.castShadow = !this.isSoftwareGl;
    topWall.receiveShadow = true;
    this.arenaGroup.add(topWall);

    // Glowing inner trim strips along walls
    const sideTrimGeo = new THREE.BoxGeometry(0.08, 0.12, ARENA_D);
    const leftTrim = new THREE.Mesh(sideTrimGeo, this.wallTrimMat);
    leftTrim.position.set(-ARENA_W / 2 - 0.02, 0.42, 0);
    this.arenaGroup.add(leftTrim);

    const rightTrim = new THREE.Mesh(sideTrimGeo, this.wallTrimMat);
    rightTrim.position.set(ARENA_W / 2 + 0.02, 0.42, 0);
    this.arenaGroup.add(rightTrim);

    const topTrimGeo = new THREE.BoxGeometry(ARENA_W, 0.12, 0.08);
    const topTrim = new THREE.Mesh(topTrimGeo, this.wallTrimMat);
    topTrim.position.set(0, 0.42, -ARENA_D / 2 - 0.02);
    this.arenaGroup.add(topTrim);

    // Subtle bottom danger line flush on deck (polygonOffset to prevent Z-fighting)
    const dangerGeo = new THREE.PlaneGeometry(ARENA_W, 0.22);
    dangerGeo.rotateX(-Math.PI / 2);
    const dangerMat = new THREE.MeshBasicMaterial({
      color: 0xef4444,
      transparent: true,
      opacity: 0.35,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const dangerStrip = new THREE.Mesh(dangerGeo, dangerMat);
    dangerStrip.position.set(0, 0.015, ARENA_D / 2 - 0.15);
    this.arenaGroup.add(dangerStrip);
  }

  private rebuildEnvironmentProps(theme: GameTheme) {
    // Dispose previous outer prop geometries/materials
    while (this.propsGroup.children.length > 0) {
      const child = this.propsGroup.children[0];
      this.propsGroup.remove(child);
      child.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          m.geometry.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material.dispose();
        }
      });
    }

    const pillarMat = new THREE.MeshStandardMaterial({
      color: theme.propColor,
      roughness: theme.id === 'volcanic' ? 0.88 : 0.3,
      metalness: theme.id === 'volcanic' ? 0.15 : 0.72,
    });
    const glowMat = new THREE.MeshStandardMaterial({
      color: theme.propEmissive,
      emissive: theme.propEmissive,
      emissiveIntensity: 1.3,
      roughness: 0.2,
    });

    // 8 surrounding architectural/environmental pillars outside the arena rails
    const positions: [number, number][] = [
      [-14.8, -6.5],
      [-15.2, -1.5],
      [-15.2, 3.8],
      [-14.6, 8.0],
      [14.8, -6.5],
      [15.2, -1.5],
      [15.2, 3.8],
      [14.6, 8.0],
    ];

    positions.forEach(([px, pz], idx) => {
      const pylon = new THREE.Group();
      const baseH = 1.4 + (idx % 3) * 0.75;

      const baseGeo = new THREE.CylinderGeometry(0.75, 0.95, 0.5, theme.id === 'volcanic' ? 6 : 8);
      const baseMesh = new THREE.Mesh(baseGeo, pillarMat);
      baseMesh.position.y = -0.1;
      pylon.add(baseMesh);

      const shaftGeo =
        theme.id === 'abyss'
          ? new THREE.ConeGeometry(0.5, baseH * 1.4, 6)
          : new THREE.BoxGeometry(0.85, baseH, 0.85);
      const shaftMesh = new THREE.Mesh(shaftGeo, pillarMat);
      shaftMesh.position.y = baseH / 2 + 0.1;
      pylon.add(shaftMesh);

      const capGeo =
        theme.id === 'cyber'
          ? new THREE.TorusGeometry(0.45, 0.08, 8, 16)
          : new THREE.OctahedronGeometry(0.26, 0);
      const capMesh = new THREE.Mesh(capGeo, glowMat);
      capMesh.position.y = baseH + 0.55;
      pylon.add(capMesh);

      pylon.position.set(px, 0, pz);
      this.propsGroup.add(pylon);
    });

    // Distant horizon focal feature behind top wall
    if (theme.id === 'cyber') {
      const sunGeo = new THREE.CircleGeometry(4.2, 32);
      const sunMat = new THREE.MeshBasicMaterial({
        color: 0xec4899,
        transparent: true,
        opacity: 0.45,
      });
      const sun = new THREE.Mesh(sunGeo, sunMat);
      sun.position.set(0, 2.2, -14.5);
      this.propsGroup.add(sun);
    } else if (theme.id === 'volcanic') {
      const ridgeGeo = new THREE.BoxGeometry(30, 0.25, 1.4);
      const ridge = new THREE.Mesh(ridgeGeo, glowMat);
      ridge.position.set(0, -0.25, -10.2);
      this.propsGroup.add(ridge);
    }
  }

  public applyTheme(theme: GameTheme) {
    if (this.currentThemeId === theme.id) return;
    this.currentThemeId = theme.id;

    this.scene.background = new THREE.Color(theme.fogColor);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, 0.019);

    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.keyLight.color.set(theme.keyLight);
    this.rimLight.color.set(theme.rimLight);

    if (this.floorTex) this.floorTex.dispose();
    this.floorTex = createFloorTexture(
      theme,
      this.renderer.capabilities.getMaxAnisotropy()
    );
    this.floorMat.map = this.floorTex;
    this.floorMat.needsUpdate = true;

    this.outerGroundMat.color.set(theme.fogColor);
    this.wallMat.color.set(theme.wallColor);
    this.wallTrimMat.color.set(theme.wallTrim);
    this.wallTrimMat.emissive.set(theme.wallTrim);

    this.rebuildEnvironmentProps(theme);
  }

  private createPaddleVisual(playerId: PlayerId, theme: GameTheme): PaddleVisual {
    const group = new THREE.Group();

    const bodyGeo = new THREE.BoxGeometry(1, 0.36, 0.46);
    const bodyMat = new THREE.MeshStandardMaterial({
      color: theme.paddleMid,
      roughness: 0.22,
      metalness: 0.86,
    });
    const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
    bodyMesh.castShadow = !this.isSoftwareGl;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    const capColor = playerId === 1 ? theme.paddleCap : '#22D3EE';
    const capMat = new THREE.MeshStandardMaterial({
      color: capColor,
      emissive: capColor,
      emissiveIntensity: 0.35,
      roughness: 0.28,
      metalness: 0.7,
    });
    const capGeo = new THREE.BoxGeometry(0.14, 0.42, 0.52);
    const leftCap = new THREE.Mesh(capGeo, capMat);
    leftCap.position.x = -0.46;
    group.add(leftCap);

    const rightCap = new THREE.Mesh(capGeo, capMat);
    rightCap.position.x = 0.46;
    group.add(rightCap);

    const railGeo = new THREE.BoxGeometry(0.76, 0.08, 0.14);
    const railMat = new THREE.MeshStandardMaterial({
      color: capColor,
      emissive: capColor,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });
    const rail = new THREE.Mesh(railGeo, railMat);
    rail.position.y = 0.2;
    group.add(rail);

    const thrusterGeo = new THREE.BoxGeometry(0.7, 0.06, 0.24);
    const thruster = new THREE.Mesh(thrusterGeo, railMat);
    thruster.position.y = -0.19;
    group.add(thruster);

    this.scene.add(group);
    return { group, bodyMat, capMat, railMat, playerId };
  }

  private createBrickVisual(brick: Brick, theme: GameTheme): BrickVisual {
    const group = new THREE.Group();
    const swatch = resolveBrickSwatch(brick, theme);

    const isGlass = theme.brickStyle === 'glass';
    const isStone = theme.brickStyle === 'stone';
    const isCircuit = theme.brickStyle === 'circuit';

    const bodyMat = new THREE.MeshPhysicalMaterial({
      color: swatch.color,
      roughness: isStone ? 0.82 : isGlass ? 0.12 : isCircuit ? 0.25 : 0.28,
      metalness: isStone ? 0.12 : isGlass ? 0.1 : 0.65,
      clearcoat: isGlass ? 1.0 : isCircuit ? 0.6 : 0.3,
      clearcoatRoughness: 0.12,
      emissive: isCircuit ? swatch.color : '#000000',
      emissiveIntensity: isCircuit ? 0.25 : 0,
    });

    const w3 = toWorldW(brick.width);
    const d3 = toWorldD(brick.height);
    const h3 = 0.48;

    const bodyMesh = new THREE.Mesh(this.brickUnitGeo, bodyMat);
    bodyMesh.scale.set(w3, h3, d3);
    bodyMesh.castShadow = !this.isSoftwareGl;
    bodyMesh.receiveShadow = true;
    group.add(bodyMesh);

    const visual: BrickVisual = {
      group,
      bodyMesh,
      bodyMat,
      baseY: h3 * 0.5 + 0.02,
    };

    if (brick.type === 'armored') {
      const plateMat = new THREE.MeshStandardMaterial({
        color: swatch.highlight,
        roughness: 0.2,
        metalness: 0.9,
      });
      const plateMesh = new THREE.Mesh(this.plateUnitGeo, plateMat);
      plateMesh.scale.set(w3, 1, d3);
      plateMesh.position.y = h3 * 0.5 + 0.04;
      group.add(plateMesh);
      visual.plateMat = plateMat;

      const crackMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
      const crackMesh = new THREE.Mesh(this.crackUnitGeo, crackMat);
      crackMesh.scale.set(w3, 1, 1);
      crackMesh.position.y = h3 * 0.5 + 0.11;
      crackMesh.rotation.y = 0.25;
      crackMesh.visible = false;
      group.add(crackMesh);
      visual.crackMesh = crackMesh;
    }

    if (brick.type === 'explosive') {
      const crystalMat = new THREE.MeshStandardMaterial({
        color: swatch.highlight,
        emissive: swatch.highlight,
        emissiveIntensity: 1.1,
        roughness: 0.15,
        metalness: 0.3,
      });
      const crystalMesh = new THREE.Mesh(this.crystalGeo, crystalMat);
      crystalMesh.position.y = h3 * 0.5 + 0.2;
      group.add(crystalMesh);
      visual.crystalMesh = crystalMesh;
    }

    group.position.set(
      toWorldX(brick.x + brick.width / 2),
      visual.baseY,
      toWorldZ(brick.y + brick.height / 2)
    );
    this.scene.add(group);
    return visual;
  }

  private createBallVisual(ball: Ball, theme: GameTheme): BallVisual {
    const group = new THREE.Group();
    const sphereMat = new THREE.MeshStandardMaterial({
      color: theme.ballMid,
      emissive: theme.ballEdge,
      emissiveIntensity: 0.55,
      roughness: 0.15,
      metalness: 0.85,
    });
    const sphere = new THREE.Mesh(this.ballGeo, sphereMat);
    sphere.castShadow = !this.isSoftwareGl;
    group.add(sphere);

    const auraMat = new THREE.MeshBasicMaterial({
      color: theme.ballEdge,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    });
    const aura = new THREE.Mesh(this.auraGeo, auraMat);
    group.add(aura);

    const trailMeshes: THREE.Mesh[] = [];
    for (let i = 0; i < 6; i++) {
      const tMat = new THREE.MeshBasicMaterial({
        color: theme.ballMid,
        transparent: true,
        opacity: 0.22 * (1 - i / 6),
        depthWrite: false,
      });
      const tMesh = new THREE.Mesh(this.trailGeo, tMat);
      tMesh.visible = false;
      this.scene.add(tMesh);
      trailMeshes.push(tMesh);
    }

    this.scene.add(group);
    return { group, sphereMat, auraMat, trailMeshes };
  }

  private createCapsuleVisual(cap: PowerUpCapsule): CapsuleVisual {
    const group = new THREE.Group();
    const palette = CAPSULE_COLORS[cap.type];

    const bodyMat = new THREE.MeshStandardMaterial({
      color: palette.body,
      emissive: palette.body,
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.65,
    });
    const body = new THREE.Mesh(this.capsuleBodyGeo, bodyMat);
    body.castShadow = !this.isSoftwareGl;
    group.add(body);

    const ringMat = new THREE.MeshStandardMaterial({
      color: palette.ring,
      emissive: palette.ring,
      emissiveIntensity: 0.8,
      roughness: 0.2,
      metalness: 0.8,
    });
    const leftRing = new THREE.Mesh(this.capsuleRingGeo, ringMat);
    leftRing.position.x = -0.22;
    group.add(leftRing);

    const rightRing = new THREE.Mesh(this.capsuleRingGeo, ringMat);
    rightRing.position.x = 0.22;
    group.add(rightRing);

    this.scene.add(group);
    return { group };
  }

  private createFireballVisual(fb: FallingFireball): FireballVisual {
    const group = new THREE.Group();
    const isYellow = fb.variant === 'yellow';
    const coreHex = isYellow ? 0xfacc15 : 0xef4444;
    const flameHex = isYellow ? 0xfef08a : 0xfca5a5;
    const outerHex = isYellow ? 0xea580c : 0x991b1b;

    const coreMat = new THREE.MeshStandardMaterial({
      color: coreHex,
      emissive: coreHex,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.25,
    });
    const core = new THREE.Mesh(this.fireballCoreGeo, coreMat);
    core.castShadow = !this.isSoftwareGl;
    group.add(core);

    const flameMat = new THREE.MeshStandardMaterial({
      color: outerHex,
      emissive: flameHex,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.85,
      roughness: 0.3,
    });

    const flameCones: THREE.Mesh[] = [];
    const offsets: [number, number, number][] = [
      [0, 0.35, -0.15],
      [-0.14, 0.28, -0.1],
      [0.14, 0.28, -0.1],
    ];
    offsets.forEach(([ox, oy, oz], idx) => {
      const cone = new THREE.Mesh(this.fireballConeGeo, flameMat);
      cone.position.set(ox, oy, oz);
      cone.rotation.x = -0.35;
      cone.rotation.z = idx === 1 ? 0.25 : idx === 2 ? -0.25 : 0;
      group.add(cone);
      flameCones.push(cone);
    });

    this.scene.add(group);
    return { group, flameCones };
  }

  public projectToCanvas(
    x2d: number,
    y2d: number,
    yWorld: number,
    widthPx: number,
    heightPx: number
  ): { x: number; y: number } {
    _vec3.set(toWorldX(x2d), yWorld, toWorldZ(y2d));
    _vec3.project(this.camera);
    return {
      x: (_vec3.x * 0.5 + 0.5) * widthPx,
      y: (-_vec3.y * 0.5 + 0.5) * heightPx,
    };
  }

  public syncAndRender(input: ThreeSceneSyncInput) {
    const { theme, elapsedTime } = input;
    this.applyTheme(theme);

    // Subtle camera shake on explosions / hazard hits
    if (input.shakeTime > 0) {
      const mag = Math.min(0.24, input.shakeTime * 1.4);
      this.camera.position.set(
        this.baseCamPos.x + (Math.random() - 0.5) * mag,
        this.baseCamPos.y + (Math.random() - 0.5) * mag,
        this.baseCamPos.z
      );
    } else {
      this.camera.position.copy(this.baseCamPos);
    }
    this.camera.lookAt(this.camLookAt);

    // 1. Sync Bricks
    const activeBrickIds = new Set<number>();
    for (const brick of input.bricks) {
      activeBrickIds.add(brick.id);
      let vis = this.brickVisuals.get(brick.id);
      if (!vis) {
        vis = this.createBrickVisual(brick, theme);
        this.brickVisuals.set(brick.id, vis);
      }

      const swatch = resolveBrickSwatch(brick, theme);
      if (brick.hitFlash > 0) {
        vis.bodyMat.color.setHex(0xffffff);
        vis.bodyMat.emissive.setHex(0xffffff);
        vis.bodyMat.emissiveIntensity = 0.85;
      } else {
        vis.bodyMat.color.set(swatch.color);
        vis.bodyMat.emissive.set(theme.brickStyle === 'circuit' ? swatch.color : '#000000');
        vis.bodyMat.emissiveIntensity = theme.brickStyle === 'circuit' ? 0.25 : 0;
      }

      if (vis.plateMat) {
        vis.plateMat.color.set(swatch.highlight);
      }
      if (vis.crackMesh) {
        vis.crackMesh.visible = brick.hp < brick.maxHp;
      }
      if (vis.crystalMesh) {
        vis.crystalMesh.rotation.y = elapsedTime * 2.4 + brick.id;
        const pulse = 1 + Math.sin(elapsedTime * 5 + brick.id) * 0.12;
        vis.crystalMesh.scale.setScalar(pulse);
      }

      const bounceY = brick.hitFlash > 0 ? 0.14 : 0;
      vis.group.position.set(
        toWorldX(brick.x + brick.width / 2),
        vis.baseY + bounceY,
        toWorldZ(brick.y + brick.height / 2)
      );
    }

    for (const [id, vis] of this.brickVisuals.entries()) {
      if (!activeBrickIds.has(id)) {
        this.scene.remove(vis.group);
        vis.bodyMat.dispose();
        vis.plateMat?.dispose();
        if (vis.crackMesh) (vis.crackMesh.material as THREE.Material).dispose();
        if (vis.crystalMesh) (vis.crystalMesh.material as THREE.Material).dispose();
        this.brickVisuals.delete(id);
      }
    }

    // 2. Sync Paddles (1P or 2P)
    const activePaddleIds = new Set<PlayerId>();
    for (const paddle of input.paddles) {
      activePaddleIds.add(paddle.playerId);
      let vis = this.paddleVisuals.get(paddle.playerId);
      if (!vis) {
        vis = this.createPaddleVisual(paddle.playerId, theme);
        this.paddleVisuals.set(paddle.playerId, vis);
      }

      const isWide =
        paddle.playerId === 1 ? input.p1WideActive : input.p2WideActive;
      const capHex =
        paddle.hazardFlash > 0
          ? '#EF4444'
          : isWide
            ? '#38BDF8'
            : paddle.playerId === 1
              ? theme.paddleCap
              : '#22D3EE';

      if (paddle.hazardFlash > 0) {
        vis.bodyMat.color.set('#FCA5A5');
        vis.bodyMat.emissive.set('#EF4444');
        vis.bodyMat.emissiveIntensity = 0.6;
      } else if (paddle.hitFlash > 0) {
        vis.bodyMat.color.set('#FEF3C7');
        vis.bodyMat.emissive.set('#F59E0B');
        vis.bodyMat.emissiveIntensity = 0.35;
      } else {
        vis.bodyMat.color.set(isWide ? '#38BDF8' : theme.paddleMid);
        vis.bodyMat.emissive.set('#000000');
        vis.bodyMat.emissiveIntensity = 0;
      }

      vis.capMat.color.set(capHex);
      vis.capMat.emissive.set(capHex);
      vis.railMat.color.set(capHex);
      vis.railMat.emissive.set(capHex);

      const w3 = toWorldW(paddle.width);
      vis.group.scale.set(w3, 1, 1);
      vis.group.position.set(
        toWorldX(paddle.x + paddle.width / 2),
        0.24,
        toWorldZ(paddle.y + paddle.height / 2)
      );
    }

    for (const [pid, vis] of this.paddleVisuals.entries()) {
      if (!activePaddleIds.has(pid)) {
        this.scene.remove(vis.group);
        vis.bodyMat.dispose();
        vis.capMat.dispose();
        vis.railMat.dispose();
        this.paddleVisuals.delete(pid);
      }
    }

    // 3. Sync Balls & 3D Trails
    const activeBallIds = new Set<number>();
    for (const ball of input.balls) {
      activeBallIds.add(ball.id);
      let vis = this.ballVisuals.get(ball.id);
      if (!vis) {
        vis = this.createBallVisual(ball, theme);
        this.ballVisuals.set(ball.id, vis);
      }

      if (ball.isFireball) {
        vis.sphereMat.color.set('#FDBA74');
        vis.sphereMat.emissive.set('#F97316');
        vis.sphereMat.emissiveIntensity = 1.1;
        vis.auraMat.color.set('#F97316');
        vis.auraMat.opacity = 0.35;
      } else if (input.isSlowActive) {
        vis.sphereMat.color.set('#A5B4FC');
        vis.sphereMat.emissive.set('#6366F1');
        vis.sphereMat.emissiveIntensity = 0.7;
        vis.auraMat.color.set('#818CF8');
        vis.auraMat.opacity = 0.25;
      } else {
        const ownerTint =
          input.paddles.length > 1
            ? ball.lastHitBy === 2
              ? '#67E8F9'
              : theme.ballMid
            : theme.ballMid;
        const edgeTint =
          input.paddles.length > 1
            ? ball.lastHitBy === 2
              ? '#06B6D4'
              : theme.ballEdge
            : theme.ballEdge;
        vis.sphereMat.color.set(ownerTint);
        vis.sphereMat.emissive.set(edgeTint);
        vis.sphereMat.emissiveIntensity = 0.55;
        vis.auraMat.color.set(edgeTint);
        vis.auraMat.opacity = 0.24;
      }

      vis.group.position.set(toWorldX(ball.x), 0.28, toWorldZ(ball.y));
      vis.group.rotation.x += 0.08;
      vis.group.rotation.z -= 0.06;

      for (let i = 0; i < vis.trailMeshes.length; i++) {
        const tMesh = vis.trailMeshes[i];
        const pt = ball.trail[ball.trail.length - 1 - i];
        if (pt) {
          tMesh.visible = true;
          tMesh.position.set(toWorldX(pt.x), 0.26, toWorldZ(pt.y));
          const s = Math.max(0.25, 1 - i * 0.14);
          tMesh.scale.setScalar(s);
          (tMesh.material as THREE.MeshBasicMaterial).color.set(
            ball.isFireball ? '#F97316' : theme.ballMid
          );
        } else {
          tMesh.visible = false;
        }
      }
    }

    for (const [id, vis] of this.ballVisuals.entries()) {
      if (!activeBallIds.has(id)) {
        this.scene.remove(vis.group);
        vis.sphereMat.dispose();
        vis.auraMat.dispose();
        vis.trailMeshes.forEach((m) => {
          this.scene.remove(m);
          (m.material as THREE.Material).dispose();
        });
        this.ballVisuals.delete(id);
      }
    }

    // 4. Sync Power-up Capsules
    const activeCapIds = new Set<number>();
    for (const cap of input.capsules) {
      activeCapIds.add(cap.id);
      let vis = this.capsuleVisuals.get(cap.id);
      if (!vis) {
        vis = this.createCapsuleVisual(cap);
        this.capsuleVisuals.set(cap.id, vis);
      }
      vis.group.position.set(
        toWorldX(cap.x + cap.width / 2),
        0.34 + Math.sin(elapsedTime * 5 + cap.id) * 0.06,
        toWorldZ(cap.y + cap.height / 2)
      );
      vis.group.rotation.y = elapsedTime * 2.8 + cap.id;
    }

    for (const [id, vis] of this.capsuleVisuals.entries()) {
      if (!activeCapIds.has(id)) {
        this.scene.remove(vis.group);
        vis.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
          }
        });
        this.capsuleVisuals.delete(id);
      }
    }

    // 5. Sync Falling Hazard Fireballs (Yellow -50 / Red -100)
    const activeFbIds = new Set<number>();
    for (const fb of input.fallingFireballs) {
      activeFbIds.add(fb.id);
      let vis = this.fireballVisuals.get(fb.id);
      if (!vis) {
        vis = this.createFireballVisual(fb);
        this.fireballVisuals.set(fb.id, vis);
      }
      vis.group.position.set(toWorldX(fb.x), 0.42, toWorldZ(fb.y));
      vis.group.rotation.y = Math.sin(elapsedTime * 8 + fb.wobblePhase) * 0.25;
      vis.flameCones.forEach((cone, idx) => {
        const stretch = 0.85 + Math.sin(elapsedTime * 22 + fb.wobblePhase + idx * 1.7) * 0.3;
        cone.scale.set(1, stretch, 1);
      });
    }

    for (const [id, vis] of this.fireballVisuals.entries()) {
      if (!activeFbIds.has(id)) {
        this.scene.remove(vis.group);
        vis.group.traverse((obj) => {
          if ((obj as THREE.Mesh).isMesh) {
            const mat = (obj as THREE.Mesh).material;
            if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
            else mat.dispose();
          }
        });
        this.fireballVisuals.delete(id);
      }
    }

    // 6. Sync Instanced 3D Particles (1 draw call, zero GC)
    const count = Math.min(MAX_PARTICLES, input.particles.length);
    this.particleMesh.count = count;
    for (let i = 0; i < count; i++) {
      const p = input.particles[i];
      _vec3.set(toWorldX(p.x), Math.max(0.08, p.z), toWorldZ(p.y));
      const s = Math.max(0.05, (p.size / 4.5) * Math.max(0.2, p.alpha));
      _scale.set(s, s, s);
      _quat.setFromAxisAngle(
        _vec3.set(0, 1, 0),
        elapsedTime * 5 + i
      );
      _vec3.set(toWorldX(p.x), Math.max(0.08, p.z), toWorldZ(p.y));
      _mat4.compose(_vec3, _quat, _scale);
      this.particleMesh.setMatrixAt(i, _mat4);
      _color.set(p.color);
      this.particleMesh.setColorAt(i, _color);
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) {
      this.particleMesh.instanceColor.needsUpdate = true;
    }

    // 7. Render 3D Scene
    this.renderer.render(this.scene, this.camera);
  }

  public resize() {
    const w = this.container.clientWidth || 960;
    const h = this.container.clientHeight || 600;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  public dispose() {
    this.brickVisuals.forEach((vis) => {
      vis.bodyMat.dispose();
      vis.plateMat?.dispose();
      if (vis.crackMesh) (vis.crackMesh.material as THREE.Material).dispose();
      if (vis.crystalMesh) (vis.crystalMesh.material as THREE.Material).dispose();
    });
    this.paddleVisuals.forEach((vis) => {
      vis.bodyMat.dispose();
      vis.capMat.dispose();
      vis.railMat.dispose();
    });
    this.ballVisuals.forEach((vis) => {
      vis.sphereMat.dispose();
      vis.auraMat.dispose();
      vis.trailMeshes.forEach((m) => (m.material as THREE.Material).dispose());
    });

    this.brickUnitGeo.dispose();
    this.plateUnitGeo.dispose();
    this.crackUnitGeo.dispose();
    this.crystalGeo.dispose();
    this.ballGeo.dispose();
    this.auraGeo.dispose();
    this.trailGeo.dispose();
    this.capsuleBodyGeo.dispose();
    this.capsuleRingGeo.dispose();
    this.fireballCoreGeo.dispose();
    this.fireballConeGeo.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();

    this.floorTex?.dispose();
    this.floorMat.dispose();
    this.outerGroundMat.dispose();
    this.wallMat.dispose();
    this.wallTrimMat.dispose();
    this.envRT?.dispose();

    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
