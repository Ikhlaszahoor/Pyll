import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { PulEmotion, PulReaction, RobotExpressionState } from '../types/pul';

interface PulRobotCanvasProps {
  expressionState: RobotExpressionState;
  emotion: PulEmotion;
  reaction: PulReaction;
  speechLevelRef: React.MutableRefObject<number>;
  speechToneRef: React.MutableRefObject<number>;
  micLevelRef: React.MutableRefObject<number>;
  onTapCharacter?: () => void;
}

interface PaletteConfig {
  eyePrimary: string;
  eyeSecondary: string;
  eyeGlow: string;
  eyeCore: string;
  browColor: string;
  cheekColor: string;
  glowHex: number;
}

interface TearDrop {
  side: -1 | 1;
  y: number;
  speed: number;
  size: number;
  alpha: number;
}

interface SparkleParticle {
  x: number;
  y: number;
  phase: number;
  scale: number;
}

function getEmotionPalette(
  state: RobotExpressionState,
  emotion: PulEmotion,
  reaction: PulReaction
): PaletteConfig {
  if (reaction === 'laugh') {
    return {
      eyePrimary: '#67E8F9',
      eyeSecondary: '#F472B6',
      eyeGlow: 'rgba(103, 232, 249, 0.28)',
      eyeCore: '#0B1736',
      browColor: '#A5F3FC',
      cheekColor: 'rgba(244, 114, 182, 0.66)',
      glowHex: 0x38bdf8,
    };
  }
  if (reaction === 'cry' || state === 'empathy' || (state === 'speaking' && emotion === 'Empathic sadness')) {
    return {
      eyePrimary: '#93C5FD',
      eyeSecondary: '#C4B5FD',
      eyeGlow: 'rgba(147, 197, 253, 0.26)',
      eyeCore: '#0A132B',
      browColor: '#BFDBFE',
      cheekColor: 'rgba(244, 114, 182, 0.44)',
      glowHex: 0x818cf8,
    };
  }
  if (state === 'listening') {
    return {
      eyePrimary: '#60A5FA',
      eyeSecondary: '#38BDF8',
      eyeGlow: 'rgba(56, 189, 248, 0.3)',
      eyeCore: '#07142C',
      browColor: '#93C5FD',
      cheekColor: 'rgba(244, 114, 182, 0.46)',
      glowHex: 0x38bdf8,
    };
  }
  if (state === 'thinking' || reaction === 'think') {
    return {
      eyePrimary: '#A78BFA',
      eyeSecondary: '#60A5FA',
      eyeGlow: 'rgba(167, 139, 250, 0.28)',
      eyeCore: '#0D1029',
      browColor: '#C4B5FD',
      cheekColor: 'rgba(192, 132, 252, 0.38)',
      glowHex: 0x8b5cf6,
    };
  }
  if (reaction === 'concern' || state === 'concern' || (state === 'speaking' && emotion === 'Concern')) {
    return {
      eyePrimary: '#FBBF24',
      eyeSecondary: '#7DD3FC',
      eyeGlow: 'rgba(251, 191, 36, 0.26)',
      eyeCore: '#11162B',
      browColor: '#FDE68A',
      cheekColor: 'rgba(251, 146, 60, 0.34)',
      glowHex: 0xf59e0b,
    };
  }
  if (reaction === 'hope' || state === 'hope' || (state === 'speaking' && emotion === 'Hope')) {
    return {
      eyePrimary: '#67E8F9',
      eyeSecondary: '#6EE7B7',
      eyeGlow: 'rgba(103, 232, 249, 0.28)',
      eyeCore: '#081730',
      browColor: '#A7F3D0',
      cheekColor: 'rgba(244, 114, 182, 0.52)',
      glowHex: 0x2dd4bf,
    };
  }

  return {
    eyePrimary: '#60A5FA',
    eyeSecondary: '#67E8F9',
    eyeGlow: 'rgba(96, 165, 250, 0.26)',
    eyeCore: '#08142E',
    browColor: '#BAE6FD',
    cheekColor: 'rgba(244, 114, 182, 0.46)',
    glowHex: 0x6366f1,
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSparkleStar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  color: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const outerX = Math.cos(angle) * r;
    const outerY = Math.sin(angle) * r;
    const innerAngle = angle + Math.PI / 4;
    const innerX = Math.cos(innerAngle) * (r * 0.28);
    const innerY = Math.sin(innerAngle) * (r * 0.28);
    if (i === 0) ctx.moveTo(outerX, outerY);
    else ctx.lineTo(outerX, outerY);
    ctx.lineTo(innerX, innerY);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

export const PulRobotCanvas: React.FC<PulRobotCanvasProps> = ({
  expressionState,
  emotion,
  reaction,
  speechLevelRef,
  speechToneRef,
  micLevelRef,
  onTapCharacter,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<RobotExpressionState>(expressionState);
  const emotionRef = useRef<PulEmotion>(emotion);
  const reactionRef = useRef<PulReaction>(reaction);
  const onTapRef = useRef(onTapCharacter);
  const [webglFallback, setWebglFallback] = useState(false);

  useEffect(() => {
    stateRef.current = expressionState;
  }, [expressionState]);

  useEffect(() => {
    emotionRef.current = emotion;
  }, [emotion]);

  useEffect(() => {
    reactionRef.current = reaction;
  }, [reaction]);

  useEffect(() => {
    onTapRef.current = onTapCharacter;
  }, [onTapCharacter]);

  useEffect(() => {
    const mount = containerRef.current;
    if (!mount) return;

    // Detect software WebGL and low-power laptop GPUs to keep Windows Chrome/Edge silky smooth
    let isSoftwareGl = false;
    let isLowPowerGpu = false;
    let webglSupported = true;
    try {
      const probeCanvas = document.createElement('canvas');
      const gl =
        probeCanvas.getContext('webgl2') ||
        probeCanvas.getContext('webgl');
      if (!gl) {
        webglSupported = false;
        isSoftwareGl = true;
      } else {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param) || '');
        isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
        const nav = navigator as Navigator & { deviceMemory?: number };
        const lowHardware =
          (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency <= 4) ||
          (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 4);
        isLowPowerGpu =
          isSoftwareGl ||
          lowHardware ||
          /Intel.*(HD|UHD|GMA)|Radeon.*R[2-5]|Mali-4|Adreno [34]/i.test(gpu);
        gl.getExtension('WEBGL_lose_context')?.loseContext();
      }
    } catch {
      webglSupported = false;
    }

    if (!webglSupported) {
      setWebglFallback(true);
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isLowPowerGpu ? 'low-power' : 'high-performance',
        alpha: true,
        preserveDrawingBuffer: false,
      });
    } catch {
      setWebglFallback(true);
      return;
    }

    const width = mount.clientWidth || 600;
    const height = mount.clientHeight || 500;

    const scene = new THREE.Scene();
    scene.background = null;

    const camera = new THREE.PerspectiveCamera(31, width / height, 0.1, 40);
    camera.position.set(0, 0.18, 5.55);
    camera.lookAt(0, 0.05, 0);

    const maxDpr = isLowPowerGpu ? 1 : Math.min(window.devicePixelRatio || 1, 1.75);
    renderer.setSize(width, height);
    renderer.setPixelRatio(maxDpr);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    const useShadows = !isLowPowerGpu;
    renderer.shadowMap.enabled = useShadows;
    if (useShadows) {
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    renderer.setClearColor(0x000000, 0);

    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.cursor = 'pointer';
    mount.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    const handleContextRestored = () => {
      setWebglFallback(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envTex = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmremGenerator.dispose();

    // Balanced Studio Lighting Rig (warm key, cool fill, crisp rim)
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0xdbeafe, 1.0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff9f5, 1.9);
    keyLight.position.set(2.9, 4.4, 4.2);
    if (useShadows) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.width = 512;
      keyLight.shadow.mapSize.height = 512;
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 14;
      keyLight.shadow.camera.left = -2.4;
      keyLight.shadow.camera.right = 2.4;
      keyLight.shadow.camera.top = 2.4;
      keyLight.shadow.camera.bottom = -2.4;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0xc7d2fe, 0.92);
    fillLight.position.set(-3.6, 2.0, 2.8);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xe0f2fe, 0.9);
    rimLight.position.set(0.4, 2.8, -3.5);
    scene.add(rimLight);

    // Industrial Companion PBR Materials (high contrast roughness/metalness)
    const porcelainMat = new THREE.MeshPhysicalMaterial({
      color: 0xfbfbff,
      roughness: 0.2,
      metalness: 0.04,
      clearcoat: isLowPowerGpu ? 0.5 : 0.95,
      clearcoatRoughness: 0.12,
    });

    const matteShellMat = new THREE.MeshStandardMaterial({
      color: 0xe6e8f2,
      roughness: 0.52,
      metalness: 0.12,
    });

    const brushedTitaniumMat = new THREE.MeshStandardMaterial({
      color: 0xd0d7e6,
      roughness: 0.24,
      metalness: 0.78,
    });

    const anodizedJointMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.36,
      metalness: 0.65,
    });

    const pastelAccentMat = new THREE.MeshStandardMaterial({
      color: 0xc4b5fd,
      roughness: 0.38,
      metalness: 0.14,
    });

    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xf3efff,
      roughness: 0.72,
      metalness: 0.02,
    });

    const visorGlassMat = new THREE.MeshPhysicalMaterial({
      color: 0x090e1c,
      roughness: 0.06,
      metalness: 0.12,
      clearcoat: isLowPowerGpu ? 0.4 : 1.0,
      clearcoatRoughness: 0.04,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
    });

    const visorBezelMat = new THREE.MeshStandardMaterial({
      color: 0x0a0f1f,
      roughness: 0.18,
      metalness: 0.42,
      side: THREE.DoubleSide,
    });

    const accentGlowMat = new THREE.MeshStandardMaterial({
      color: 0x60a5fa,
      emissive: 0x60a5fa,
      emissiveIntensity: 1.5,
      roughness: 0.18,
    });

    // Crisp 512x256 OLED Facial Canvas (4x lighter upload & zero shadowBlur lag!)
    const FACE_W = 512;
    const FACE_H = 256;
    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = FACE_W;
    faceCanvas.height = FACE_H;
    const faceCtx = faceCanvas.getContext('2d', { alpha: false })!;

    // Pre-bake dark OLED backdrop + subtle scanlines ONCE
    const bgCanvas = document.createElement('canvas');
    bgCanvas.width = FACE_W;
    bgCanvas.height = FACE_H;
    const bgCtx = bgCanvas.getContext('2d', { alpha: false })!;
    const bgGrad = bgCtx.createRadialGradient(
      FACE_W / 2,
      FACE_H * 0.45,
      16,
      FACE_W / 2,
      FACE_H * 0.5,
      245
    );
    bgGrad.addColorStop(0, '#0F1B38');
    bgGrad.addColorStop(0.7, '#070D1D');
    bgGrad.addColorStop(1, '#040711');
    bgCtx.fillStyle = bgGrad;
    bgCtx.fillRect(0, 0, FACE_W, FACE_H);
    bgCtx.fillStyle = 'rgba(255, 255, 255, 0.018)';
    for (let sy = 0; sy < FACE_H; sy += 4) {
      bgCtx.fillRect(0, sy, FACE_W, 1);
    }

    const faceTexture = new THREE.CanvasTexture(faceCanvas);
    faceTexture.colorSpace = THREE.SRGBColorSpace;
    faceTexture.minFilter = THREE.LinearFilter;
    faceTexture.magFilter = THREE.LinearFilter;
    faceTexture.generateMipmaps = false;

    const faceDisplayMat = new THREE.MeshBasicMaterial({
      map: faceTexture,
      toneMapped: false,
    });

    const disposables: Array<{ dispose: () => void }> = [
      porcelainMat,
      matteShellMat,
      brushedTitaniumMat,
      anodizedJointMat,
      pastelAccentMat,
      cloudMat,
      visorGlassMat,
      visorBezelMat,
      accentGlowMat,
      faceDisplayMat,
      faceTexture,
      envTex,
    ];

    const rootGroup = new THREE.Group();
    scene.add(rootGroup);

    // 1. Soft Ground Contact Shadow
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const sCtx = shadowCanvas.getContext('2d')!;
    const sGrad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
    sGrad.addColorStop(0, 'rgba(99, 102, 241, 0.2)');
    sGrad.addColorStop(0.55, 'rgba(148, 163, 184, 0.13)');
    sGrad.addColorStop(1, 'rgba(246, 245, 250, 0)');
    sCtx.fillStyle = sGrad;
    sCtx.fillRect(0, 0, 128, 128);
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    shadowTex.colorSpace = THREE.SRGBColorSpace;
    const shadowPlaneMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const shadowPlaneGeo = new THREE.PlaneGeometry(3.4, 3.4);
    disposables.push(shadowTex, shadowPlaneMat, shadowPlaneGeo);
    const shadowPlane = new THREE.Mesh(shadowPlaneGeo, shadowPlaneMat);
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -1.4;
    rootGroup.add(shadowPlane);

    // 2. Sculpted Cloud Cushion Base
    const cloudGroup = new THREE.Group();
    cloudGroup.position.y = -1.07;
    const puffGeo = new THREE.SphereGeometry(0.3, 16, 14);
    disposables.push(puffGeo);
    const puffCoords: Array<[number, number, number, number]> = [
      [0, 0.0, 0, 1.32],
      [-0.44, -0.03, 0.08, 0.94],
      [0.44, -0.03, 0.08, 0.94],
      [-0.76, -0.08, -0.04, 0.7],
      [0.76, -0.08, -0.04, 0.7],
      [-0.24, 0.04, -0.22, 0.86],
      [0.24, 0.04, -0.22, 0.86],
      [0, -0.05, 0.24, 0.9],
    ];
    puffCoords.forEach(([x, y, z, s]) => {
      const puff = new THREE.Mesh(puffGeo, cloudMat);
      puff.position.set(x, y, z);
      puff.scale.set(s * 1.15, s * 0.7, s);
      puff.receiveShadow = useShadows;
      cloudGroup.add(puff);
    });
    rootGroup.add(cloudGroup);

    // Living Full-Body Companion Rig
    const companionGroup = new THREE.Group();
    companionGroup.position.y = 0.05;
    rootGroup.add(companionGroup);

    // 3. Sculpted Ceramic Torso with Collar Ring & Recessed Core Module
    const torsoPoints = [
      new THREE.Vector2(0.0, -0.52),
      new THREE.Vector2(0.27, -0.5),
      new THREE.Vector2(0.43, -0.34),
      new THREE.Vector2(0.46, -0.08),
      new THREE.Vector2(0.41, 0.14),
      new THREE.Vector2(0.26, 0.23),
      new THREE.Vector2(0.0, 0.23),
    ];
    const torsoGeo = new THREE.LatheGeometry(torsoPoints, 32);
    const chestPlateGeo = new THREE.CylinderGeometry(0.145, 0.135, 0.032, 24);
    const chestRingGeo = new THREE.TorusGeometry(0.138, 0.015, 10, 24);
    const chestCoreGeo = new THREE.SphereGeometry(0.068, 16, 14);
    const collarGeo = new THREE.TorusGeometry(0.26, 0.022, 10, 28);
    const waistBandGeo = new THREE.TorusGeometry(0.425, 0.014, 8, 28);
    disposables.push(
      torsoGeo,
      chestPlateGeo,
      chestRingGeo,
      chestCoreGeo,
      collarGeo,
      waistBandGeo
    );

    const torsoMesh = new THREE.Mesh(torsoGeo, porcelainMat);
    torsoMesh.scale.set(1.04, 1.0, 0.9);
    torsoMesh.castShadow = useShadows;
    torsoMesh.receiveShadow = useShadows;
    companionGroup.add(torsoMesh);

    const waistBand = new THREE.Mesh(waistBandGeo, matteShellMat);
    waistBand.rotation.x = Math.PI / 2;
    waistBand.scale.set(1.03, 0.9, 1.0);
    waistBand.position.y = -0.29;
    companionGroup.add(waistBand);

    const collarRing = new THREE.Mesh(collarGeo, brushedTitaniumMat);
    collarRing.rotation.x = Math.PI / 2;
    collarRing.scale.set(1.05, 0.92, 1.0);
    collarRing.position.y = 0.215;
    companionGroup.add(collarRing);

    const chestPlate = new THREE.Mesh(chestPlateGeo, anodizedJointMat);
    chestPlate.rotation.x = Math.PI / 2;
    chestPlate.position.set(0, -0.055, 0.395);
    companionGroup.add(chestPlate);

    const chestRing = new THREE.Mesh(chestRingGeo, brushedTitaniumMat);
    chestRing.position.set(0, -0.055, 0.412);
    companionGroup.add(chestRing);

    const chestCore = new THREE.Mesh(chestCoreGeo, accentGlowMat);
    chestCore.scale.set(1.15, 0.95, 0.42);
    chestCore.position.set(0, -0.055, 0.416);
    companionGroup.add(chestCore);

    // 4. Articulated Industrial-Grade Arms & Expressive Multi-Part Hands
    const shoulderCapGeo = new THREE.SphereGeometry(0.1, 14, 12);
    const shoulderSocketGeo = new THREE.SphereGeometry(0.088, 12, 10);
    const upperArmGeo = new THREE.CapsuleGeometry(0.078, 0.175, 8, 14);
    const elbowJointGeo = new THREE.SphereGeometry(0.068, 12, 10);
    const forearmGeo = new THREE.CapsuleGeometry(0.068, 0.085, 8, 14);
    const cuffGeo = new THREE.TorusGeometry(0.078, 0.015, 8, 18);
    const handGeo = new THREE.SphereGeometry(0.095, 16, 12);
    const thumbGeo = new THREE.CapsuleGeometry(0.028, 0.052, 6, 10);
    const fingerGeo = new THREE.CapsuleGeometry(0.02, 0.044, 5, 8);
    const palmPadGeo = new THREE.SphereGeometry(0.056, 12, 10);
    disposables.push(
      shoulderCapGeo,
      shoulderSocketGeo,
      upperArmGeo,
      elbowJointGeo,
      forearmGeo,
      cuffGeo,
      handGeo,
      thumbGeo,
      fingerGeo,
      palmPadGeo
    );

    function createArticulatedArm(side: -1 | 1) {
      const shoulderPivot = new THREE.Group();
      shoulderPivot.position.set(side * 0.505, 0.085, 0.02);

      const socket = new THREE.Mesh(shoulderSocketGeo, anodizedJointMat);
      shoulderPivot.add(socket);

      const shoulderCap = new THREE.Mesh(shoulderCapGeo, brushedTitaniumMat);
      shoulderCap.scale.set(0.75, 1.0, 1.0);
      shoulderCap.position.set(side * 0.045, 0.01, 0);
      shoulderPivot.add(shoulderCap);

      const upperArm = new THREE.Mesh(upperArmGeo, porcelainMat);
      upperArm.position.set(side * 0.05, -0.14, 0.015);
      upperArm.rotation.z = side * 0.2;
      upperArm.castShadow = useShadows;
      shoulderPivot.add(upperArm);

      const elbowPivot = new THREE.Group();
      elbowPivot.position.set(side * 0.085, -0.265, 0.03);
      shoulderPivot.add(elbowPivot);

      const elbowJoint = new THREE.Mesh(elbowJointGeo, anodizedJointMat);
      elbowPivot.add(elbowJoint);

      const forearm = new THREE.Mesh(forearmGeo, porcelainMat);
      forearm.position.set(0, -0.075, 0.025);
      forearm.rotation.x = 0.3;
      forearm.castShadow = useShadows;
      elbowPivot.add(forearm);

      const cuff = new THREE.Mesh(cuffGeo, pastelAccentMat);
      cuff.rotation.x = Math.PI / 2 - 0.28;
      cuff.position.set(0, -0.11, 0.045);
      elbowPivot.add(cuff);

      const wristPivot = new THREE.Group();
      wristPivot.position.set(0, -0.145, 0.062);
      elbowPivot.add(wristPivot);

      const palm = new THREE.Mesh(handGeo, porcelainMat);
      palm.scale.set(0.95, 1.06, 0.68);
      palm.position.set(0, -0.045, 0.018);
      palm.castShadow = useShadows;
      wristPivot.add(palm);

      const palmPad = new THREE.Mesh(palmPadGeo, matteShellMat);
      palmPad.scale.set(0.86, 0.85, 0.42);
      palmPad.position.set(-side * 0.01, -0.05, 0.068);
      wristPivot.add(palmPad);

      const thumb = new THREE.Mesh(thumbGeo, porcelainMat);
      thumb.position.set(-side * 0.082, -0.012, 0.042);
      thumb.rotation.z = -side * 0.62;
      thumb.rotation.x = 0.22;
      wristPivot.add(thumb);

      [-0.046, 0, 0.046].forEach((fx, i) => {
        const finger = new THREE.Mesh(fingerGeo, porcelainMat);
        finger.scale.set(1.0, i === 1 ? 1.12 : 0.94, 0.92);
        finger.position.set(fx, -0.125, 0.025 + (i === 1 ? 0.008 : 0));
        finger.rotation.x = -0.12;
        wristPivot.add(finger);
      });

      return { shoulderPivot, elbowPivot, wristPivot };
    }

    const leftArm = createArticulatedArm(-1);
    const rightArm = createArticulatedArm(1);
    companionGroup.add(leftArm.shoulderPivot, rightArm.shoulderPivot);

    // 5. Articulated Legs & Sleek Rounded Feet
    const hipGeo = new THREE.SphereGeometry(0.088, 12, 10);
    const legGeo = new THREE.CapsuleGeometry(0.084, 0.16, 8, 14);
    const ankleJointGeo = new THREE.SphereGeometry(0.062, 12, 10);
    const footGeo = new THREE.SphereGeometry(0.122, 16, 12);
    const soleGeo = new THREE.CylinderGeometry(0.102, 0.108, 0.032, 18);
    disposables.push(hipGeo, legGeo, ankleJointGeo, footGeo, soleGeo);

    function createArticulatedLeg(side: -1 | 1) {
      const hipPivot = new THREE.Group();
      hipPivot.position.set(side * 0.2, -0.48, 0.02);

      hipPivot.add(new THREE.Mesh(hipGeo, anodizedJointMat));

      const legMesh = new THREE.Mesh(legGeo, porcelainMat);
      legMesh.position.set(0, -0.15, 0.02);
      legMesh.castShadow = useShadows;
      hipPivot.add(legMesh);

      const anklePivot = new THREE.Group();
      anklePivot.position.set(0, -0.29, 0.04);
      hipPivot.add(anklePivot);

      anklePivot.add(new THREE.Mesh(ankleJointGeo, brushedTitaniumMat));

      const footMesh = new THREE.Mesh(footGeo, porcelainMat);
      footMesh.scale.set(0.88, 0.66, 1.32);
      footMesh.position.set(0, -0.03, 0.07);
      footMesh.castShadow = useShadows;
      anklePivot.add(footMesh);

      const soleTrim = new THREE.Mesh(soleGeo, matteShellMat);
      soleTrim.scale.set(0.86, 1.0, 1.28);
      soleTrim.position.set(0, -0.095, 0.07);
      anklePivot.add(soleTrim);

      return { hipPivot, anklePivot };
    }

    const leftLeg = createArticulatedLeg(-1);
    const rightLeg = createArticulatedLeg(1);
    companionGroup.add(leftLeg.hipPivot, rightLeg.hipPivot);

    // 6. Articulated Neck Column
    const neckGeo = new THREE.CylinderGeometry(0.155, 0.19, 0.145, 22);
    disposables.push(neckGeo);
    const neckMesh = new THREE.Mesh(neckGeo, anodizedJointMat);
    neckMesh.position.y = 0.245;
    companionGroup.add(neckMesh);

    // Head Assembly
    const headGroup = new THREE.Group();
    headGroup.position.y = 0.72;
    companionGroup.add(headGroup);

    // 7. Porcelain Rounded Helmet Shell
    const headGeo = new THREE.SphereGeometry(0.65, 36, 28);
    disposables.push(headGeo);
    const headMesh = new THREE.Mesh(headGeo, porcelainMat);
    headMesh.scale.set(1.24, 0.96, 0.92);
    headMesh.castShadow = useShadows;
    headMesh.receiveShadow = useShadows;
    headGroup.add(headMesh);

    // 8. Spring-Driven Antenna Assembly
    const antennaGroup = new THREE.Group();
    antennaGroup.position.set(0, 0.59, -0.02);
    headGroup.add(antennaGroup);

    const antBaseGeo = new THREE.CylinderGeometry(0.055, 0.068, 0.04, 16);
    const antStemGeo = new THREE.CylinderGeometry(0.02, 0.026, 0.18, 12);
    const antTipGeo = new THREE.SphereGeometry(0.058, 16, 12);
    disposables.push(antBaseGeo, antStemGeo, antTipGeo);
    const antBase = new THREE.Mesh(antBaseGeo, brushedTitaniumMat);
    antBase.position.set(0, 0.01, 0);
    const antStem = new THREE.Mesh(antStemGeo, brushedTitaniumMat);
    antStem.position.set(0, 0.1, 0);
    const antTip = new THREE.Mesh(antTipGeo, accentGlowMat);
    antTip.position.set(0, 0.21, 0);
    antennaGroup.add(antBase, antStem, antTip);

    // 9. Sculpted Audio Ear-Pods with Reactive Glow Rings
    const earGeo = new THREE.CylinderGeometry(0.175, 0.175, 0.145, 24);
    const earTrimGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.035, 22);
    const earRimGeo = new THREE.TorusGeometry(0.142, 0.015, 10, 24);
    disposables.push(earGeo, earTrimGeo, earRimGeo);
    [-1, 1].forEach((side) => {
      const ear = new THREE.Mesh(earGeo, porcelainMat);
      ear.rotation.z = Math.PI / 2;
      ear.position.set(side * 0.805, 0.0, 0);
      ear.castShadow = useShadows;
      headGroup.add(ear);

      const earTrim = new THREE.Mesh(earTrimGeo, anodizedJointMat);
      earTrim.rotation.z = Math.PI / 2;
      earTrim.position.set(side * 0.875, 0.0, 0);
      headGroup.add(earTrim);

      const earRim = new THREE.Mesh(earRimGeo, accentGlowMat);
      earRim.rotation.y = Math.PI / 2;
      earRim.position.set(side * 0.892, 0.0, 0);
      headGroup.add(earRim);
    });

    // 10. Curved Glossy OLED Visor Face Screen & Bezel (facing +Z)
    const visorBezelGeo = new THREE.SphereGeometry(
      0.66,
      32,
      24,
      Math.PI * 0.165,
      Math.PI * 0.67,
      Math.PI * 0.255,
      Math.PI * 0.49
    );
    const visorGeo = new THREE.SphereGeometry(
      0.66,
      32,
      24,
      Math.PI * 0.18,
      Math.PI * 0.64,
      Math.PI * 0.27,
      Math.PI * 0.46
    );
    disposables.push(visorBezelGeo, visorGeo);

    const visorBezel = new THREE.Mesh(visorBezelGeo, visorBezelMat);
    visorBezel.scale.set(1.2, 0.92, 0.96);
    visorBezel.position.set(0, -0.01, 0.052);
    headGroup.add(visorBezel);

    const faceScreen = new THREE.Mesh(visorGeo, faceDisplayMat);
    faceScreen.scale.set(1.18, 0.9, 0.98);
    faceScreen.position.set(0, -0.01, 0.062);
    faceScreen.renderOrder = 1;
    headGroup.add(faceScreen);

    const outerVisor = new THREE.Mesh(visorGeo, visorGlassMat);
    outerVisor.scale.set(1.195, 0.915, 0.995);
    outerVisor.position.set(0, -0.01, 0.072);
    outerVisor.renderOrder = 2;
    headGroup.add(outerVisor);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Pointer / Gaze Tracking + Organic Saccades + Tap Reactions
    let targetPointerX = 0;
    let targetPointerY = 0;
    let lastPointerMoveAt = -10;
    let tapBurstUntil = -10;
    let tapBurstKind: 'wave' | 'laugh' = 'wave';

    let saccadeX = 0;
    let saccadeY = 0;
    let nextSaccadeAt = 1.4;

    const handlePointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      targetPointerX = THREE.MathUtils.clamp((e.clientX / w) * 2 - 1, -1, 1);
      targetPointerY = THREE.MathUtils.clamp((e.clientY / h) * 2 - 1, -1, 1);
      lastPointerMoveAt = performance.now() / 1000;
    };

    const handleCanvasTap = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      targetPointerX = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -1, 1);
      targetPointerY = THREE.MathUtils.clamp(((e.clientY - rect.top) / rect.height) * 2 - 1, -1, 1);
      lastPointerMoveAt = performance.now() / 1000;
      tapBurstUntil = lastPointerMoveAt + 2.4;
      tapBurstKind = tapBurstKind === 'wave' ? 'laugh' : 'wave';
      onTapRef.current?.();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    renderer.domElement.addEventListener('pointerdown', handleCanvasTap);

    // Full-Body Kinematic State
    let smoothHeadYaw = 0;
    let smoothHeadPitch = 0;
    let smoothHeadRoll = 0;
    let smoothBodyY = 0;
    let smoothBodyYaw = 0;
    let smoothBodyPitch = 0;
    let smoothSpeech = 0;
    let smoothTone = 0.5;
    let smoothGazeX = 0;
    let smoothGazeY = 0;
    let smoothAntX = 0;
    let smoothAntZ = 0;

    let smoothLArmX = 0;
    let smoothLArmZ = 0;
    let smoothLElbowX = 0;
    let smoothLWristZ = 0;
    let smoothLWristX = 0;
    let smoothRArmX = 0;
    let smoothRArmZ = 0;
    let smoothRElbowX = 0;
    let smoothRWristZ = 0;
    let smoothRWristX = 0;

    let smoothLLegX = 0;
    let smoothRLegX = 0;
    let smoothLFootX = 0;
    let smoothRFootX = 0;

    let blinkTimer = 0;
    let nextBlinkAt = 2.6;
    let doubleBlinkPending = false;

    // Coordinates scaled cleanly for 512x256 canvas
    const tearDrops: TearDrop[] = [
      { side: -1, y: 0, speed: 48, size: 6, alpha: 0.9 },
      { side: 1, y: 20, speed: 52, size: 5.5, alpha: 0.85 },
      { side: -1, y: 34, speed: 44, size: 4.5, alpha: 0.72 },
    ];
    const sparkles: SparkleParticle[] = [
      { x: 84, y: 72, phase: 0.2, scale: 7.5 },
      { x: 428, y: 74, phase: 1.9, scale: 8 },
      { x: 108, y: 178, phase: 3.1, scale: 5.5 },
      { x: 404, y: 176, phase: 4.5, scale: 6 },
    ];

    const targetGlowColor = new THREE.Color(0x60a5fa);
    const currentGlowColor = new THREE.Color(0x60a5fa);

    // Ultra-fast 2D face renderer (zero shadowBlur!)
    function drawCuteFace(
      elapsed: number,
      faceDt: number,
      state: RobotExpressionState,
      emotionVal: PulEmotion,
      activeReaction: PulReaction,
      speechAmp: number,
      speechTone: number,
      micAmp: number,
      blinkScale: number,
      gazeNormX: number,
      gazeNormY: number
    ) {
      const palette = getEmotionPalette(state, emotionVal, activeReaction);
      const w = FACE_W;
      const h = FACE_H;

      const isLaughing = activeReaction === 'laugh';
      const isCrying =
        activeReaction === 'cry' ||
        state === 'empathy' ||
        (state === 'speaking' && emotionVal === 'Empathic sadness');
      const isSmiling =
        activeReaction === 'smile' ||
        activeReaction === 'wave' ||
        activeReaction === 'hope' ||
        state === 'hope';
      const isConcern =
        activeReaction === 'concern' ||
        state === 'concern' ||
        (state === 'speaking' && emotionVal === 'Concern');
      const isThinking = state === 'thinking' || activeReaction === 'think';

      // Blit pre-baked OLED backdrop
      faceCtx.drawImage(bgCanvas, 0, 0);

      // Rosy Animated Cheeks
      const cheekBoost = isLaughing ? 1.32 : isSmiling ? 1.16 : 1.0;
      const cheekR = 31 * (cheekBoost + speechAmp * 0.2);
      [w * 0.2, w * 0.8].forEach((cx) => {
        const blushGrad = faceCtx.createRadialGradient(cx, h * 0.65, 2, cx, h * 0.65, cheekR);
        blushGrad.addColorStop(0, palette.cheekColor);
        blushGrad.addColorStop(1, 'rgba(0,0,0,0)');
        faceCtx.fillStyle = blushGrad;
        faceCtx.beginPath();
        faceCtx.arc(cx, h * 0.65, cheekR, 0, Math.PI * 2);
        faceCtx.fill();
      });

      // Sparkle Stars when Laughing, Hopeful, or Waving
      if (isLaughing || activeReaction === 'hope' || activeReaction === 'wave') {
        sparkles.forEach((sp) => {
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 4.2 + sp.phase));
          drawSparkleStar(
            faceCtx,
            sp.x + Math.sin(elapsed * 2 + sp.phase) * 2.5,
            sp.y + Math.cos(elapsed * 2.5 + sp.phase) * 2.5,
            sp.scale * twinkle,
            '#E0F2FE',
            twinkle * 0.85
          );
        });
      }

      const leftX = w * 0.33;
      const rightX = w * 0.67;
      const baseY = h * 0.46;

      const socketOffsetX = gazeNormX * 8;
      const socketOffsetY = gazeNormY * 5;
      const pupilOffsetX = gazeNormX * 13;
      const pupilOffsetY = gazeNormY * 8;

      // Animated Glowing Eyebrows (layered stroke instead of expensive shadowBlur)
      [leftX, rightX].forEach((cx, idx) => {
        const isLeft = idx === 0;
        const browX = cx + socketOffsetX * 0.85;
        let browY = baseY - 51 + socketOffsetY * 0.55;
        let browAngle = 0;
        let browCurve = -6;

        if (isLaughing) {
          browY -= 6 + Math.sin(elapsed * 16) * 2;
          browCurve = -10;
        } else if (isCrying) {
          browY += 1;
          browAngle = isLeft ? -0.28 : 0.28;
          browCurve = -3;
        } else if (isConcern) {
          browAngle = isLeft ? -0.2 : 0.2;
          browCurve = -4;
        } else if (isThinking) {
          browY += isLeft ? 2 : -5;
          browAngle = isLeft ? 0.14 : -0.1;
          browCurve = isLeft ? -2 : -9;
        } else if (state === 'listening') {
          browY -= 4 + micAmp * 5;
          browCurve = -9;
        } else if (state === 'speaking') {
          browY -= 2 + speechAmp * 6;
          browCurve = -7.5 - speechAmp * 3;
        } else if (activeReaction === 'hope' || state === 'hope') {
          browY -= 3.5;
          browCurve = -9;
        }

        faceCtx.save();
        faceCtx.translate(browX, browY);
        faceCtx.rotate(browAngle);
        faceCtx.lineCap = 'round';
        // Soft cheap glow under-stroke
        faceCtx.strokeStyle = palette.eyeGlow;
        faceCtx.lineWidth = 10;
        faceCtx.beginPath();
        faceCtx.moveTo(-22, 0);
        faceCtx.quadraticCurveTo(0, browCurve, 22, 0);
        faceCtx.stroke();

        faceCtx.strokeStyle = palette.browColor;
        faceCtx.lineWidth = 5;
        faceCtx.stroke();
        faceCtx.restore();
      });

      // Eyes
      [leftX, rightX].forEach((cx, idx) => {
        const isLeft = idx === 0;
        const eyeX = cx + socketOffsetX;
        const eyeY = baseY + socketOffsetY;

        faceCtx.save();
        faceCtx.translate(eyeX, eyeY);
        faceCtx.scale(1, Math.max(0.08, blinkScale));

        if (isLaughing) {
          const bounceY = Math.sin(elapsed * 16) * 2.5;
          faceCtx.translate(0, bounceY);
          faceCtx.lineCap = 'round';
          faceCtx.strokeStyle = palette.eyeGlow;
          faceCtx.lineWidth = 21;
          faceCtx.beginPath();
          faceCtx.arc(0, 12, 31, Math.PI * 1.15, Math.PI * 1.85);
          faceCtx.stroke();

          faceCtx.strokeStyle = palette.eyePrimary;
          faceCtx.lineWidth = 13;
          faceCtx.stroke();

          faceCtx.strokeStyle = '#FFFFFF';
          faceCtx.lineWidth = 5;
          faceCtx.beginPath();
          faceCtx.arc(0, 12, 31, Math.PI * 1.24, Math.PI * 1.76);
          faceCtx.stroke();
        } else {
          const eyeW = state === 'listening' ? 62 : 59;
          const eyeH =
            state === 'listening'
              ? 68
              : isCrying
                ? 56
                : isThinking
                  ? 54
                  : 64;

          // Cheap outer halo glow rect
          faceCtx.fillStyle = palette.eyeGlow;
          drawRoundedRect(faceCtx, -eyeW / 2 - 6, -eyeH / 2 - 6, eyeW + 12, eyeH + 12, 34);
          faceCtx.fill();

          const outerGrad = faceCtx.createLinearGradient(0, -eyeH / 2, 0, eyeH / 2);
          outerGrad.addColorStop(0, '#FFFFFF');
          outerGrad.addColorStop(0.28, palette.eyePrimary);
          outerGrad.addColorStop(1, palette.eyeSecondary);
          faceCtx.fillStyle = outerGrad;
          drawRoundedRect(faceCtx, -eyeW / 2, -eyeH / 2, eyeW, eyeH, 28);
          faceCtx.fill();

          faceCtx.save();
          drawRoundedRect(faceCtx, -eyeW / 2 + 3, -eyeH / 2 + 3, eyeW - 6, eyeH - 6, 25);
          faceCtx.clip();

          faceCtx.fillStyle = palette.eyeCore;
          const pupilScale = state === 'listening' ? 1.08 + micAmp * 0.1 : 1.0;
          faceCtx.beginPath();
          faceCtx.ellipse(
            pupilOffsetX * 0.72,
            pupilOffsetY * 0.7,
            17.5 * pupilScale,
            20.5 * pupilScale,
            0,
            0,
            Math.PI * 2
          );
          faceCtx.fill();

          const irisGrad = faceCtx.createRadialGradient(
            pupilOffsetX * 0.72,
            pupilOffsetY * 0.7 + 9,
            2,
            pupilOffsetX * 0.72,
            pupilOffsetY * 0.7 + 9,
            22
          );
          irisGrad.addColorStop(0, palette.eyeSecondary);
          irisGrad.addColorStop(1, 'rgba(255,255,255,0)');
          faceCtx.fillStyle = irisGrad;
          faceCtx.beginPath();
          faceCtx.arc(pupilOffsetX * 0.72, pupilOffsetY * 0.7 + 9, 22, 0, Math.PI * 2);
          faceCtx.fill();

          faceCtx.fillStyle = '#FFFFFF';
          faceCtx.beginPath();
          faceCtx.arc(-10 + pupilOffsetX * 0.44, -12 + pupilOffsetY * 0.44, 8, 0, Math.PI * 2);
          faceCtx.fill();

          faceCtx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          faceCtx.beginPath();
          faceCtx.arc(10 + pupilOffsetX * 0.48, 10 + pupilOffsetY * 0.48, 4, 0, Math.PI * 2);
          faceCtx.fill();

          if (isSmiling) {
            drawSparkleStar(
              faceCtx,
              9 + pupilOffsetX * 0.42,
              -10 + pupilOffsetY * 0.42,
              5.5,
              '#FFFFFF',
              0.94
            );
          }

          if (isCrying) {
            const wobble = Math.sin(elapsed * 6 + idx) * 1.5;
            faceCtx.fillStyle = 'rgba(186, 230, 253, 0.85)';
            faceCtx.beginPath();
            faceCtx.ellipse(0, eyeH * 0.36 + wobble * 0.4, eyeW * 0.48, 10, 0, 0, Math.PI * 2);
            faceCtx.fill();
          }

          faceCtx.restore();

          if (isSmiling && !isCrying && !isConcern) {
            faceCtx.fillStyle = '#090F22';
            faceCtx.beginPath();
            faceCtx.arc(0, eyeH * 0.72, eyeW * 0.68, Math.PI * 1.15, Math.PI * 1.85);
            faceCtx.fill();
          }

          if (isCrying || isConcern) {
            faceCtx.fillStyle = '#070D1D';
            const slant = isCrying ? 0.3 : 0.2;
            faceCtx.rotate(isLeft ? -slant : slant);
            faceCtx.fillRect(-eyeW * 0.75, -eyeH * 0.84, eyeW * 1.5, eyeH * 0.35);
            faceCtx.rotate(isLeft ? slant : -slant);
          } else if (isThinking) {
            faceCtx.fillStyle = '#070D1D';
            faceCtx.fillRect(-eyeW * 0.65, -eyeH * 0.76, eyeW * 1.3, eyeH * 0.26);
          }

          if (state === 'listening' || isThinking) {
            faceCtx.strokeStyle = palette.eyeSecondary;
            faceCtx.lineWidth = 2.2;
            const ringR =
              state === 'listening'
                ? 37 + Math.sin(elapsed * 5) * 1.5 + micAmp * 7
                : 36;
            const startAng = isThinking ? elapsed * 2.5 : 0;
            const endAng = isThinking ? startAng + Math.PI * 1.35 : Math.PI * 2;
            faceCtx.beginPath();
            faceCtx.arc(0, 0, ringR, startAng, endAng);
            faceCtx.stroke();
          }
        }

        faceCtx.restore();

        if (isCrying) {
          tearDrops.forEach((drop) => {
            if ((drop.side === -1 && isLeft) || (drop.side === 1 && !isLeft)) {
              drop.y += drop.speed * faceDt;
              if (drop.y > 59) drop.y = 0;
              const fade = 1 - Math.max(0, (drop.y - 38) / 22);
              const dx = eyeX + (isLeft ? -9 : 9);
              const dy = eyeY + 23 + drop.y;
              faceCtx.save();
              faceCtx.globalAlpha = drop.alpha * fade;
              faceCtx.fillStyle = '#E0F2FE';
              faceCtx.beginPath();
              faceCtx.moveTo(dx, dy - drop.size * 1.4);
              faceCtx.quadraticCurveTo(dx + drop.size, dy + drop.size * 0.3, dx, dy + drop.size);
              faceCtx.quadraticCurveTo(dx - drop.size, dy + drop.size * 0.3, dx, dy - drop.size * 1.4);
              faceCtx.fill();
              faceCtx.restore();
            }
          });
        }
      });

      // Expressive Vowel-Aware Lip-Sync Mouth
      const mouthY = h * 0.745;
      faceCtx.save();
      faceCtx.translate(w / 2, mouthY);

      if (isLaughing) {
        const giggle = 0.78 + 0.22 * Math.abs(Math.sin(elapsed * 15)) + speechAmp * 0.35;
        const mw = 28;
        const mh = 18 * giggle;

        faceCtx.fillStyle = '#1E1B4B';
        faceCtx.beginPath();
        faceCtx.moveTo(-mw, -3);
        faceCtx.quadraticCurveTo(0, -5, mw, -3);
        faceCtx.quadraticCurveTo(mw * 0.85, mh, 0, mh);
        faceCtx.quadraticCurveTo(-mw * 0.85, mh, -mw, -3);
        faceCtx.closePath();
        faceCtx.fill();

        faceCtx.fillStyle = '#FB7185';
        faceCtx.beginPath();
        faceCtx.ellipse(0, mh * 0.62, mw * 0.48, mh * 0.32, 0, 0, Math.PI * 2);
        faceCtx.fill();

        faceCtx.strokeStyle = '#E0F2FE';
        faceCtx.lineWidth = 3;
        faceCtx.lineCap = 'round';
        faceCtx.beginPath();
        faceCtx.moveTo(-mw, -3);
        faceCtx.quadraticCurveTo(0, -5, mw, -3);
        faceCtx.quadraticCurveTo(mw * 0.85, mh, 0, mh);
        faceCtx.quadraticCurveTo(-mw * 0.85, mh, -mw, -3);
        faceCtx.stroke();
      } else if (state === 'speaking') {
        const openAmt = Math.max(0.08, Math.min(1, speechAmp * 1.45));
        const vowelWide = 0.78 + speechTone * 0.48;
        const mouthW = (15 + openAmt * 11) * vowelWide;
        const mouthH = 3.5 + openAmt * 17;

        if (openAmt < 0.16) {
          faceCtx.strokeStyle = '#E0F2FE';
          faceCtx.lineWidth = 3.2;
          faceCtx.lineCap = 'round';
          faceCtx.beginPath();
          faceCtx.moveTo(-17, -1);
          faceCtx.quadraticCurveTo(0, isConcern ? 1 : 6.5, 17, -1);
          faceCtx.stroke();
        } else {
          faceCtx.fillStyle = '#161B38';
          faceCtx.beginPath();
          if (isCrying || isConcern || speechTone < 0.32) {
            faceCtx.ellipse(0, 2, mouthW * 0.72, mouthH * 0.68, 0, 0, Math.PI * 2);
          } else {
            faceCtx.moveTo(-mouthW, -2.5);
            faceCtx.quadraticCurveTo(0, -4, mouthW, -2.5);
            faceCtx.quadraticCurveTo(mouthW * 0.78, mouthH, 0, mouthH);
            faceCtx.quadraticCurveTo(-mouthW * 0.78, mouthH, -mouthW, -2.5);
            faceCtx.closePath();
          }
          faceCtx.fill();

          faceCtx.strokeStyle = '#E0F2FE';
          faceCtx.lineWidth = 3;
          faceCtx.lineCap = 'round';
          faceCtx.stroke();

          if (openAmt > 0.32) {
            faceCtx.fillStyle = '#F472B6';
            faceCtx.beginPath();
            faceCtx.ellipse(0, mouthH * 0.45, mouthW * 0.38, mouthH * 0.28, 0, 0, Math.PI * 2);
            faceCtx.fill();
          }
        }
      } else if (isCrying) {
        const quiver = Math.sin(elapsed * 10) * 1.2;
        faceCtx.strokeStyle = '#CBD5E1';
        faceCtx.lineWidth = 3.5;
        faceCtx.lineCap = 'round';
        faceCtx.beginPath();
        faceCtx.moveTo(-19, 6 + quiver);
        faceCtx.quadraticCurveTo(0, -7 + quiver, 19, 6 + quiver);
        faceCtx.stroke();
      } else if (state === 'listening') {
        const wMod = 17 + micAmp * 9;
        faceCtx.strokeStyle = palette.eyePrimary;
        faceCtx.lineWidth = 3.5;
        faceCtx.lineCap = 'round';
        faceCtx.beginPath();
        faceCtx.moveTo(-wMod, -1);
        faceCtx.quadraticCurveTo(0, 7 + micAmp * 6.5, wMod, -1);
        faceCtx.stroke();
      } else if (isThinking) {
        faceCtx.strokeStyle = palette.eyePrimary;
        faceCtx.lineWidth = 3.5;
        faceCtx.lineCap = 'round';
        faceCtx.beginPath();
        faceCtx.moveTo(-13, 1);
        faceCtx.quadraticCurveTo(-4, -3, 3, 2);
        faceCtx.quadraticCurveTo(9, 5, 14, -0.5);
        faceCtx.stroke();
      } else if (isConcern) {
        faceCtx.strokeStyle = '#E0F2FE';
        faceCtx.lineWidth = 3.5;
        faceCtx.lineCap = 'round';
        faceCtx.beginPath();
        faceCtx.moveTo(-15, 3);
        faceCtx.quadraticCurveTo(0, -2, 15, 3);
        faceCtx.stroke();
      } else {
        faceCtx.strokeStyle = '#E0F2FE';
        faceCtx.lineWidth = 3.8;
        faceCtx.lineCap = 'round';
        faceCtx.beginPath();
        faceCtx.moveTo(-20, -3);
        faceCtx.quadraticCurveTo(0, 12, 20, -3);
        faceCtx.stroke();
      }

      faceCtx.restore();
      faceTexture.needsUpdate = true;
    }

    const clock = new THREE.Clock();
    let frameId = 0;
    let isDisposed = false;
    let lastFaceDrawMs = 0;
    let lastRenderMs = 0;
    const faceDrawIntervalMs = isLowPowerGpu ? 62 : 40; // ~16 FPS low-power, ~25 FPS normal
    const frameMinIntervalMs = isLowPowerGpu ? 33 : 0; // Cap 30 FPS on old laptops

    function scheduleNext(cb: () => void) {
      if (isDisposed) return;
      if (isSoftwareGl) {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (gl && typeof gl.fenceSync === 'function') {
          const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
          gl.flush();
          const poll = () => {
            if (isDisposed) return;
            const s = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
            if (s === gl.UNSIGNALED) {
              frameId = window.setTimeout(poll, 8);
            } else {
              if (sync) gl.deleteSync(sync);
              frameId = window.setTimeout(cb, 80);
            }
          };
          frameId = window.setTimeout(poll, 8);
          return;
        }
        frameId = window.setTimeout(cb, 80);
      } else {
        frameId = requestAnimationFrame(cb);
      }
    }

    function tick() {
      if (isDisposed) return;

      // Skip rendering when tab / Edge app window is minimized or hidden
      if (document.hidden) {
        frameId = window.setTimeout(tick, 250);
        return;
      }

      const nowMs = performance.now();
      if (frameMinIntervalMs > 0 && nowMs - lastRenderMs < frameMinIntervalMs) {
        scheduleNext(tick);
        return;
      }
      lastRenderMs = nowMs;

      const delta = Math.min(clock.getDelta(), 0.08);
      const elapsed = clock.getElapsedTime();
      const nowSec = nowMs / 1000;

      const curState = stateRef.current;
      const curEmotion = emotionRef.current;
      let activeReaction = reactionRef.current;

      if (nowSec < tapBurstUntil) {
        activeReaction = tapBurstKind;
      }

      const targetSpeech = curState === 'speaking' ? speechLevelRef.current : 0;
      const targetTone = curState === 'speaking' ? speechToneRef.current : 0.5;
      const targetMic = curState === 'listening' ? micLevelRef.current : 0;
      smoothSpeech = THREE.MathUtils.damp(smoothSpeech, targetSpeech, 20, delta);
      smoothTone = THREE.MathUtils.damp(smoothTone, targetTone, 12, delta);

      if (elapsed >= nextSaccadeAt) {
        saccadeX = (Math.random() - 0.5) * 0.28;
        saccadeY = (Math.random() - 0.5) * 0.16;
        nextSaccadeAt = elapsed + 1.2 + Math.random() * 2.2;
      }

      let desiredGazeX = 0;
      let desiredGazeY = 0;
      if (nowSec - lastPointerMoveAt < 3.6) {
        desiredGazeX = targetPointerX + saccadeX * 0.25;
        desiredGazeY = targetPointerY + saccadeY * 0.2;
      } else if (curState === 'thinking' || activeReaction === 'think') {
        desiredGazeX = 0.58 + saccadeX * 0.5;
        desiredGazeY = -0.48 + saccadeY * 0.4;
      } else if (curState === 'listening') {
        desiredGazeX = saccadeX * 0.45;
        desiredGazeY = 0.04 + saccadeY * 0.3;
      } else {
        desiredGazeX = Math.sin(elapsed * 0.45) * 0.28 + saccadeX;
        desiredGazeY = Math.cos(elapsed * 0.35) * 0.14 + saccadeY;
      }

      smoothGazeX = THREE.MathUtils.damp(smoothGazeX, desiredGazeX, 8.0, delta);
      smoothGazeY = THREE.MathUtils.damp(smoothGazeY, desiredGazeY, 8.0, delta);

      blinkTimer += delta;
      let blinkScale = 1;
      if (blinkTimer >= nextBlinkAt) {
        const bElapsed = blinkTimer - nextBlinkAt;
        if (bElapsed < 0.13) {
          blinkScale = Math.abs(Math.cos((bElapsed / 0.13) * Math.PI));
        } else {
          blinkTimer = 0;
          if (!doubleBlinkPending && Math.random() < 0.22) {
            doubleBlinkPending = true;
            nextBlinkAt = 0.18;
          } else {
            doubleBlinkPending = false;
            nextBlinkAt = 2.4 + Math.random() * 2.6;
          }
        }
      }

      let tHeadYaw = smoothGazeX * 0.22 + Math.sin(elapsed * 0.65) * 0.04;
      let tHeadPitch = smoothGazeY * 0.12 + Math.sin(elapsed * 1.1) * 0.02;
      let tHeadRoll = Math.sin(elapsed * 0.5) * 0.032;
      let tBodyY = Math.sin(elapsed * 1.65) * 0.042;
      let tBodyYaw = smoothGazeX * 0.085 + Math.sin(elapsed * 0.4) * 0.028;
      let tBodyPitch = 0;

      let tLArmX = -0.14 + Math.sin(elapsed * 1.35) * 0.04;
      let tLArmZ = -0.09 - Math.sin(elapsed * 1.35) * 0.03;
      let tLElbowX = -0.28;
      let tLWristZ = 0;
      let tLWristX = 0;

      let tRArmX = -0.14 + Math.cos(elapsed * 1.35) * 0.04;
      let tRArmZ = 0.09 + Math.cos(elapsed * 1.35) * 0.03;
      let tRElbowX = -0.28;
      let tRWristZ = 0;
      let tRWristX = 0;

      let tLLegX = -0.12 + Math.sin(elapsed * 1.7) * 0.055;
      let tRLegX = -0.12 - Math.sin(elapsed * 1.7) * 0.055;
      let tLFootX = 0.13 + Math.sin(elapsed * 1.7 + 0.6) * 0.06;
      let tRFootX = 0.13 - Math.sin(elapsed * 1.7 + 0.6) * 0.06;

      if (activeReaction === 'wave') {
        tHeadRoll = -0.11;
        tHeadPitch = -0.04;
        tBodyY += Math.abs(Math.sin(elapsed * 4.2)) * 0.038;
        tRArmX = -0.78;
        tRArmZ = 1.12 + Math.sin(elapsed * 8.6) * 0.24;
        tRElbowX = -0.42;
        tRWristZ = Math.sin(elapsed * 8.6 + 0.45) * 0.34;
        tRWristX = -0.1;
        tLArmX = -0.24;
        tLArmZ = -0.14;
        tLElbowX = -0.38;
        tLLegX = -0.16 + Math.sin(elapsed * 4.2) * 0.09;
        tRLegX = -0.16 - Math.sin(elapsed * 4.2) * 0.09;
      } else if (activeReaction === 'laugh') {
        const gigglePulse = Math.sin(elapsed * 14.5);
        tBodyY += Math.abs(gigglePulse) * 0.068;
        tBodyPitch = -0.05 + gigglePulse * 0.04;
        tHeadPitch = -0.07 + gigglePulse * 0.06;
        tHeadRoll = Math.sin(elapsed * 7.2) * 0.085;
        tLArmX = -0.66 + gigglePulse * 0.12;
        tLArmZ = -0.22;
        tLElbowX = -0.78;
        tRArmX = -0.66 - gigglePulse * 0.12;
        tRArmZ = 0.22;
        tRElbowX = -0.78;
        tLLegX = -0.22 + Math.sin(elapsed * 9.5) * 0.15;
        tRLegX = -0.22 - Math.sin(elapsed * 9.5) * 0.15;
      } else if (activeReaction === 'cry') {
        tHeadPitch = 0.11 + Math.sin(elapsed * 2.1) * 0.025;
        tHeadRoll = 0.07;
        tBodyPitch = 0.055;
        tLArmX = -0.52;
        tLArmZ = 0.22;
        tLElbowX = -0.78;
        tRArmX = -0.52;
        tRArmZ = -0.22;
        tRElbowX = -0.78;
        tLLegX = -0.08;
        tRLegX = -0.08;
      } else if (curState === 'listening') {
        tHeadYaw = smoothGazeX * 0.2 - 0.05;
        tHeadPitch = 0.06 + smoothGazeY * 0.08 + targetMic * 0.07;
        tHeadRoll = 0.085;
        tBodyPitch = 0.04;
        tBodyY += 0.025;
        tLArmX = -0.34;
        tLArmZ = 0.1;
        tLElbowX = -0.46;
        tRArmX = -0.34;
        tRArmZ = -0.1;
        tRElbowX = -0.46;
      } else if (curState === 'thinking' || activeReaction === 'think') {
        tHeadYaw = 0.15 + Math.sin(elapsed * 0.9) * 0.05;
        tHeadPitch = -0.08;
        tHeadRoll = -0.095;
        tBodyYaw = 0.07;
        tRArmX = -0.88 + Math.sin(elapsed * 1.8) * 0.035;
        tRArmZ = -0.26;
        tRElbowX = -0.92;
        tRWristX = -0.25;
        tLArmX = -0.22;
        tLArmZ = 0.08;
        tLElbowX = -0.42;
        tRLegX = -0.15 + Math.sin(elapsed * 2.8) * 0.07;
      } else if (curState === 'speaking') {
        const phrasePhase = Math.floor(elapsed / 2.8) % 3;
        const energy = 0.35 + smoothSpeech * 0.9;
        const beat = Math.sin(elapsed * 4.1) * energy;
        const counterBeat = Math.cos(elapsed * 2.9) * energy;

        tHeadYaw = smoothGazeX * 0.14 + Math.sin(elapsed * 1.55) * 0.08;
        tHeadPitch = Math.sin(elapsed * 3.2) * (0.04 + smoothSpeech * 0.07);
        tHeadRoll = Math.cos(elapsed * 1.35) * 0.065;
        tBodyY += Math.sin(elapsed * 3.1) * 0.025 * energy;
        tBodyYaw = Math.sin(elapsed * 1.15) * 0.065;
        tBodyPitch = 0.025 * energy;

        if (phrasePhase === 0) {
          tRArmX = -0.62 - beat * 0.22;
          tRArmZ = 0.24 + counterBeat * 0.16;
          tRElbowX = -0.62 - smoothSpeech * 0.26;
          tRWristZ = -beat * 0.26;
          tRWristX = -0.18 * energy;
          tLArmX = -0.28 + counterBeat * 0.08;
          tLArmZ = -0.1;
          tLElbowX = -0.44;
        } else if (phrasePhase === 1) {
          tLArmX = -0.54 - beat * 0.18;
          tLArmZ = -0.26 - smoothSpeech * 0.18;
          tLElbowX = -0.5 - smoothSpeech * 0.2;
          tLWristZ = beat * 0.22;
          tRArmX = -0.54 - beat * 0.18;
          tRArmZ = 0.26 + smoothSpeech * 0.18;
          tRElbowX = -0.5 - smoothSpeech * 0.2;
          tRWristZ = -beat * 0.22;
        } else {
          tLArmX = -0.6 - beat * 0.22;
          tLArmZ = -0.22 - counterBeat * 0.14;
          tLElbowX = -0.66 - smoothSpeech * 0.24;
          tLWristZ = beat * 0.24;
          tLWristX = -0.15 * energy;
          tRArmX = -0.36;
          tRArmZ = -0.06;
          tRElbowX = -0.62;
        }

        tLLegX = -0.14 + Math.sin(elapsed * 2.4) * 0.1 * energy;
        tRLegX = -0.14 - Math.sin(elapsed * 2.4) * 0.1 * energy;
        tLFootX = 0.14 + Math.cos(elapsed * 2.4) * 0.08;
        tRFootX = 0.14 - Math.cos(elapsed * 2.4) * 0.08;
      } else if (activeReaction === 'hope' || curState === 'hope') {
        tBodyY += 0.045;
        tHeadPitch = -0.045;
        tLArmX = -0.64 + Math.sin(elapsed * 2.2) * 0.06;
        tLArmZ = -0.26;
        tLElbowX = -0.38;
        tRArmX = -0.64 + Math.sin(elapsed * 2.2 + 0.5) * 0.06;
        tRArmZ = 0.26;
        tRElbowX = -0.38;
      } else if (activeReaction === 'concern' || curState === 'concern' || curState === 'empathy') {
        tHeadPitch = 0.055;
        tHeadRoll = 0.055;
        tBodyPitch = 0.035;
        tLArmX = -0.4;
        tLArmZ = 0.18;
        tLElbowX = -0.58;
        tRArmX = -0.4;
        tRArmZ = -0.18;
        tRElbowX = -0.58;
      }

      const dampRate = 7.8;
      smoothHeadYaw = THREE.MathUtils.damp(smoothHeadYaw, tHeadYaw, dampRate, delta);
      smoothHeadPitch = THREE.MathUtils.damp(smoothHeadPitch, tHeadPitch, dampRate, delta);
      smoothHeadRoll = THREE.MathUtils.damp(smoothHeadRoll, tHeadRoll, dampRate, delta);
      smoothBodyY = THREE.MathUtils.damp(smoothBodyY, tBodyY, 6.2, delta);
      smoothBodyYaw = THREE.MathUtils.damp(smoothBodyYaw, tBodyYaw, 6.0, delta);
      smoothBodyPitch = THREE.MathUtils.damp(smoothBodyPitch, tBodyPitch, 6.0, delta);

      smoothAntX = THREE.MathUtils.damp(smoothAntX, -smoothHeadPitch * 1.45, 4.8, delta);
      smoothAntZ = THREE.MathUtils.damp(smoothAntZ, -smoothHeadRoll * 1.7, 4.8, delta);

      smoothLArmX = THREE.MathUtils.damp(smoothLArmX, tLArmX, dampRate, delta);
      smoothLArmZ = THREE.MathUtils.damp(smoothLArmZ, tLArmZ, dampRate, delta);
      smoothLElbowX = THREE.MathUtils.damp(smoothLElbowX, tLElbowX, dampRate, delta);
      smoothLWristZ = THREE.MathUtils.damp(smoothLWristZ, tLWristZ, dampRate, delta);
      smoothLWristX = THREE.MathUtils.damp(smoothLWristX, tLWristX, dampRate, delta);

      smoothRArmX = THREE.MathUtils.damp(smoothRArmX, tRArmX, dampRate, delta);
      smoothRArmZ = THREE.MathUtils.damp(smoothRArmZ, tRArmZ, dampRate, delta);
      smoothRElbowX = THREE.MathUtils.damp(smoothRElbowX, tRElbowX, dampRate, delta);
      smoothRWristZ = THREE.MathUtils.damp(smoothRWristZ, tRWristZ, dampRate, delta);
      smoothRWristX = THREE.MathUtils.damp(smoothRWristX, tRWristX, dampRate, delta);

      smoothLLegX = THREE.MathUtils.damp(smoothLLegX, tLLegX, dampRate, delta);
      smoothRLegX = THREE.MathUtils.damp(smoothRLegX, tRLegX, dampRate, delta);
      smoothLFootX = THREE.MathUtils.damp(smoothLFootX, tLFootX, dampRate, delta);
      smoothRFootX = THREE.MathUtils.damp(smoothRFootX, tRFootX, dampRate, delta);

      headGroup.rotation.set(smoothHeadPitch, smoothHeadYaw, smoothHeadRoll);
      antennaGroup.rotation.set(smoothAntX, 0, smoothAntZ);
      companionGroup.position.y = 0.05 + smoothBodyY;
      companionGroup.rotation.set(smoothBodyPitch, smoothBodyYaw, 0);

      const breath = 1 + Math.sin(elapsed * 2.15) * 0.014;
      torsoMesh.scale.set(1.04 * breath, 1.0, 0.9 * breath);

      cloudGroup.position.y = -1.07 + smoothBodyY * 0.22;

      leftArm.shoulderPivot.rotation.set(smoothLArmX, 0, smoothLArmZ);
      leftArm.elbowPivot.rotation.set(smoothLElbowX, 0, 0);
      leftArm.wristPivot.rotation.set(smoothLWristX, 0, smoothLWristZ);

      rightArm.shoulderPivot.rotation.set(smoothRArmX, 0, smoothRArmZ);
      rightArm.elbowPivot.rotation.set(smoothRElbowX, 0, 0);
      rightArm.wristPivot.rotation.set(smoothRWristX, 0, smoothRWristZ);

      leftLeg.hipPivot.rotation.set(smoothLLegX, 0, 0);
      leftLeg.anklePivot.rotation.set(smoothLFootX, 0, 0);
      rightLeg.hipPivot.rotation.set(smoothRLegX, 0, 0);
      rightLeg.anklePivot.rotation.set(smoothRFootX, 0, 0);

      const palette = getEmotionPalette(curState, curEmotion, activeReaction);
      targetGlowColor.setHex(palette.glowHex);
      currentGlowColor.lerp(targetGlowColor, 1 - Math.exp(-5 * delta));
      accentGlowMat.color.copy(currentGlowColor);
      accentGlowMat.emissive.copy(currentGlowColor);
      accentGlowMat.emissiveIntensity =
        1.25 + smoothSpeech * 1.45 + targetMic * 0.85;

      // Throttled OLED face texture update eliminates 60Hz CPU stalls on old laptops!
      const faceElapsedMs = nowMs - lastFaceDrawMs;
      if (lastFaceDrawMs === 0 || faceElapsedMs >= faceDrawIntervalMs) {
        const faceDt = lastFaceDrawMs === 0 ? delta : Math.min(faceElapsedMs / 1000, 0.15);
        lastFaceDrawMs = nowMs;
        drawCuteFace(
          elapsed,
          faceDt,
          curState,
          curEmotion,
          activeReaction,
          smoothSpeech,
          smoothTone,
          targetMic,
          blinkScale,
          smoothGazeX,
          smoothGazeY
        );
      }

      renderer.render(scene, camera);
      scheduleNext(tick);
    }

    tick();

    const handleResize = () => {
      if (!mount || isDisposed) return;
      const w = mount.clientWidth || 600;
      const h = mount.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(maxDpr);
    };

    const resizeObserver =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(mount);
    window.addEventListener('resize', handleResize);

    return () => {
      isDisposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver?.disconnect();
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('pointermove', handlePointerMove);
      renderer.domElement.removeEventListener('pointerdown', handleCanvasTap);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) {
        mount.removeChild(renderer.domElement);
      }
    };
  }, [speechLevelRef, speechToneRef, micLevelRef]);

  if (webglFallback) {
    return (
      <div className="w-full h-full flex items-center justify-center">
        <img
          src="/pwa-512x512.png"
          alt="PUL avatar"
          className="w-44 h-44 md:w-56 md:h-56 object-contain rounded-[2.5rem] shadow-[0_18px_40px_rgba(20,20,31,0.08)]"
        />
      </div>
    );
  }

  return <div ref={containerRef} className="w-full h-full" />;
};

export default PulRobotCanvas;
