import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { AuditoriumSpec, CameraMode, MovieItem, Seat3D } from "../types/theater";
import { renderScreenFrame } from "../utils/screenRenderer";

interface TheaterCanvasProps {
  auditorium: AuditoriumSpec;
  movie: MovieItem;
  seats: Seat3D[];
  selectedSeatIds: string[];
  previewSeatId: string | null;
  cameraMode: CameraMode;
  lightsDimmed: boolean;
  showCalibrationGrid: boolean;
  povFov: number;
  resetGazeNonce: number;
  onPovFovChange?: (fov: number) => void;
  onSelectSeat: (seat: Seat3D) => void;
  onEnterSeatPov: (seat: Seat3D) => void;
  onHoverSeatChange?: (seat: Seat3D | null) => void;
}

interface SeatVisualEntry {
  seat: Seat3D;
  group: THREE.Group;
  cushionMat: THREE.MeshStandardMaterial;
  trimMat: THREE.MeshStandardMaterial;
  hitMesh: THREE.Mesh;
  beaconRing: THREE.Mesh;
}

interface HoveredTooltipState {
  seat: Seat3D;
  x: number;
  y: number;
}

function createCurvedScreenGeometry(
  width: number,
  height: number,
  curveDepth: number
): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(width, height, 32, 12);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const normX = x / (width / 2);
    pos.setZ(i, normX * normX * curveDepth);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function createRowLabelTexture(label: string): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "rgba(15, 16, 22, 0.92)";
  ctx.beginPath();
  ctx.arc(32, 32, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(212, 168, 83, 0.7)";
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = "#e7c47a";
  ctx.font = '600 28px "Inter", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 32, 33);
  const tex = new THREE.CanvasTexture(canvas);
  tex.needsUpdate = true;
  return tex;
}

export const TheaterCanvas: React.FC<TheaterCanvasProps> = ({
  auditorium,
  movie,
  seats,
  selectedSeatIds,
  previewSeatId,
  cameraMode,
  lightsDimmed,
  showCalibrationGrid,
  povFov,
  resetGazeNonce,
  onPovFovChange,
  onSelectSeat,
  onEnterSeatPov,
  onHoverSeatChange,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredTooltip, setHoveredTooltip] = useState<HoveredTooltipState | null>(null);

  const propsRef = useRef({
    auditorium,
    movie,
    seats,
    selectedSeatIds,
    previewSeatId,
    cameraMode,
    lightsDimmed,
    showCalibrationGrid,
    povFov,
    onPovFovChange,
    onSelectSeat,
    onEnterSeatPov,
    onHoverSeatChange,
  });
  propsRef.current = {
    auditorium,
    movie,
    seats,
    selectedSeatIds,
    previewSeatId,
    cameraMode,
    lightsDimmed,
    showCalibrationGrid,
    povFov,
    onPovFovChange,
    onSelectSeat,
    onEnterSeatPov,
    onHoverSeatChange,
  };

  const seatEntriesRef = useRef<Map<string, SeatVisualEntry>>(new Map());
  const sightlineGroupRef = useRef<THREE.Group | null>(null);
  const gazeTargetRef = useRef({ yaw: 0, pitch: 0 });
  const gazeCurrentRef = useRef({ yaw: 0, pitch: 0 });
  const transitionRef = useRef({
    active: false,
    progress: 1,
    fromPos: new THREE.Vector3(),
    fromTarget: new THREE.Vector3(),
    toPos: new THREE.Vector3(),
    toTarget: new THREE.Vector3(),
  });
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const hoveredIdRef = useRef<string | null>(null);
  const dimFactorRef = useRef(lightsDimmed ? 0.14 : 1.0);
  const interactionWakeUntilRef = useRef<number>(0);

  const wakeRenderer = (durationMs = 900) => {
    interactionWakeUntilRef.current = performance.now() + durationMs;
  };

  useEffect(() => {
    gazeTargetRef.current = { yaw: 0, pitch: 0 };
    wakeRenderer(900);
  }, [resetGazeNonce, previewSeatId, lightsDimmed, showCalibrationGrid, povFov, movie.id]);

  useEffect(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    const currentSeat =
      seats.find((s) => s.id === previewSeatId) ??
      seats.find((s) => s.id === "F7") ??
      seats[Math.floor(seats.length / 2)];

    let nextPos = new THREE.Vector3(8.2, 8.6, 10.6);
    let nextTarget = new THREE.Vector3(0, 3.3, -4.5);

    if (cameraMode === "seat-pov" && currentSeat) {
      nextPos = new THREE.Vector3(
        currentSeat.eyePosition.x,
        currentSeat.eyePosition.y,
        currentSeat.eyePosition.z
      );
      nextTarget = new THREE.Vector3(0, auditorium.screenCenterY, auditorium.screenZ);
      ctrl.enabled = false;
    } else if (cameraMode === "side-profile") {
      nextPos = new THREE.Vector3(16.5, 5.2, -2.5);
      nextTarget = new THREE.Vector3(0, 4.0, -3.5);
      ctrl.enabled = true;
    } else {
      ctrl.enabled = true;
    }

    transitionRef.current = {
      active: true,
      progress: 0,
      fromPos: cam.position.clone(),
      fromTarget: ctrl.target.clone(),
      toPos: nextPos,
      toTarget: nextTarget,
    };
    wakeRenderer(1200);
  }, [cameraMode, previewSeatId, auditorium.id]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#070709");
    scene.fog = new THREE.FogExp2("#070709", 0.013);

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(8.2, 8.6, 10.6);
    cameraRef.current = camera;

    // Low-power friendly renderer: no shadow maps, pixel ratio capped at 1.5
    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: "default",
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = false;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 3.3, -4.5);
    controls.minDistance = 4;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minPolarAngle = 0.15;
    controls.addEventListener("change", () => wakeRenderer(700));
    controlsRef.current = controls;

    // --- 3-LIGHT ARCHITECTURAL RIG (Zero extra point-light passes) ---
    const hemiLight = new THREE.HemisphereLight("#e2e8f0", "#111115", 0.7);
    scene.add(hemiLight);

    const overheadKey = new THREE.DirectionalLight("#fafaf9", 0.85);
    overheadKey.position.set(6, 16, 8);
    scene.add(overheadKey);

    const screenBounceLight = new THREE.PointLight("#d4a853", 2.4, 28, 1.4);
    screenBounceLight.position.set(0, auditorium.screenCenterY, auditorium.screenZ + 4.2);
    scene.add(screenBounceLight);

    // Wall groups for clean cutaway when orbiting outside
    const leftWallGroup = new THREE.Group();
    const rightWallGroup = new THREE.Group();
    const backWallGroup = new THREE.Group();
    const ceilingGroup = new THREE.Group();
    scene.add(leftWallGroup, rightWallGroup, backWallGroup, ceilingGroup);

    const sconceMat = new THREE.MeshBasicMaterial({ color: "#c29648" });
    [-10.6, 10.6].forEach((wallX) => {
      const targetGroup = wallX < 0 ? leftWallGroup : rightWallGroup;
      [-7.5, -2.0, 3.5, 8.5].forEach((wallZ) => {
        const sconce = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.8, 0.22), sconceMat);
        sconce.position.set(wallX, 5.2, wallZ);
        targetGroup.add(sconce);
      });
    });

    const wallMat = new THREE.MeshStandardMaterial({
      color: "#0c0d11",
      roughness: 0.9,
      metalness: 0.08,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: "#15171e",
      roughness: 0.8,
      metalness: 0.12,
    });

    const baseFloor = new THREE.Mesh(
      new THREE.PlaneGeometry(24, 34),
      new THREE.MeshStandardMaterial({ color: "#090a0d", roughness: 0.95 })
    );
    baseFloor.rotation.x = -Math.PI / 2;
    baseFloor.position.set(0, 0, -2);
    scene.add(baseFloor);

    [-11.0, 11.0].forEach((xPos) => {
      const targetGroup = xPos < 0 ? leftWallGroup : rightWallGroup;
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 14, 34), wallMat);
      wall.position.set(xPos, 6.5, -2);
      targetGroup.add(wall);

      for (let z = -14; z <= 12; z += 2.0) {
        const rib = new THREE.Mesh(new THREE.BoxGeometry(0.2, 12.2, 0.28), ribMat);
        rib.position.set(xPos > 0 ? xPos - 0.22 : xPos + 0.22, 6.0, z);
        targetGroup.add(rib);
      }
    });

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(22.4, 14, 0.5), wallMat);
    backWall.position.set(0, 6.5, 13.8);
    backWallGroup.add(backWall);

    const boothGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(3.0, 1.0),
      new THREE.MeshBasicMaterial({ color: "#93c5fd", transparent: true, opacity: 0.22 })
    );
    boothGlass.position.set(0, 8.8, 13.52);
    boothGlass.rotation.y = Math.PI;
    backWallGroup.add(boothGlass);

    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(22.4, 34), wallMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 12.6, -2);
    ceilingGroup.add(ceiling);

    // --- CURVED CINEMA SCREEN (Lightweight 640x300 CanvasTexture) ---
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 640;
    screenCanvas.height = 300;
    const screenCtx = screenCanvas.getContext("2d")!;
    const screenTexture = new THREE.CanvasTexture(screenCanvas);
    screenTexture.minFilter = THREE.LinearFilter;
    screenTexture.magFilter = THREE.LinearFilter;
    screenTexture.colorSpace = THREE.SRGBColorSpace;

    const screenGeo = createCurvedScreenGeometry(
      auditorium.screenWidth,
      auditorium.screenHeight,
      auditorium.screenCurveDepth
    );
    const screenMat = new THREE.MeshBasicMaterial({
      map: screenTexture,
      toneMapped: false,
    });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, auditorium.screenCenterY, auditorium.screenZ);
    scene.add(screenMesh);

    const maskGeo = createCurvedScreenGeometry(
      auditorium.screenWidth + 0.85,
      auditorium.screenHeight + 0.8,
      auditorium.screenCurveDepth * 0.98
    );
    const maskMesh = new THREE.Mesh(
      maskGeo,
      new THREE.MeshStandardMaterial({ color: "#040406", roughness: 0.95 })
    );
    maskMesh.position.set(0, auditorium.screenCenterY, auditorium.screenZ - 0.09);
    scene.add(maskMesh);

    const stage = new THREE.Mesh(
      new THREE.BoxGeometry(auditorium.screenWidth + 2, 0.55, 2.2),
      new THREE.MeshStandardMaterial({ color: "#0b0c10", roughness: 0.85 })
    );
    stage.position.set(0, 0.27, auditorium.screenZ + 1.0);
    scene.add(stage);

    // --- STEPPED RISERS + BRASS AISLE STRIPS ---
    const rowMap = new Map<string, { y: number; z: number }>();
    seats.forEach((s) => {
      if (!rowMap.has(s.row)) {
        rowMap.set(s.row, { y: s.position.y, z: s.position.z });
      }
    });

    const riserMat = new THREE.MeshStandardMaterial({
      color: "#121319",
      roughness: 0.9,
      metalness: 0.06,
    });
    const stepLedMat = new THREE.MeshBasicMaterial({ color: "#b58938" });

    rowMap.forEach((info, rowLabel) => {
      const riserHeight = Math.max(0.22, info.y);
      const riser = new THREE.Mesh(new THREE.BoxGeometry(20.6, riserHeight, 1.65), riserMat);
      riser.position.set(0, riserHeight / 2, info.z);
      scene.add(riser);

      [-4.25, 4.25].forEach((ax) => {
        const led = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 1.3), stepLedMat);
        led.position.set(ax, info.y + 0.02, info.z);
        scene.add(led);
      });

      const labelTex = createRowLabelTexture(rowLabel);
      const labelPlane = new THREE.Mesh(
        new THREE.PlaneGeometry(0.4, 0.4),
        new THREE.MeshBasicMaterial({ map: labelTex, transparent: true })
      );
      labelPlane.rotation.x = -Math.PI / 2;
      labelPlane.position.set(-4.25, info.y + 0.03, info.z - 0.45);
      scene.add(labelPlane);
    });

    // --- 3D SEATS ---
    const seatEntries = new Map<string, SeatVisualEntry>();
    const hitMeshes: THREE.Mesh[] = [];

    const stdCushionGeo = new THREE.BoxGeometry(0.62, 0.14, 0.56);
    const stdBackGeo = new THREE.BoxGeometry(0.6, 0.72, 0.13);
    const stdArmGeo = new THREE.BoxGeometry(0.08, 0.22, 0.5);
    const vipCushionGeo = new THREE.BoxGeometry(0.84, 0.18, 0.72);
    const vipBackGeo = new THREE.BoxGeometry(0.82, 0.88, 0.17);
    const vipFootGeo = new THREE.BoxGeometry(0.76, 0.1, 0.42);
    const beaconGeo = new THREE.RingGeometry(0.38, 0.45, 24);
    beaconGeo.rotateX(-Math.PI / 2);

    const legMat = new THREE.MeshStandardMaterial({
      color: "#090a0e",
      roughness: 0.75,
      metalness: 0.4,
    });

    seats.forEach((seat) => {
      const group = new THREE.Group();
      group.position.set(seat.position.x, seat.position.y, seat.position.z);
      const yawToScreen =
        Math.atan2(-seat.position.x, Math.abs(auditorium.screenZ - seat.position.z)) * 0.35;
      group.rotation.y = yawToScreen;

      const isVip = seat.tier === "vip";
      const cushionMat = new THREE.MeshStandardMaterial({
        color: "#2c3342",
        roughness: 0.78,
        metalness: 0.08,
      });
      const trimMat = new THREE.MeshStandardMaterial({
        color: "#3f4654",
        roughness: 0.55,
        metalness: 0.25,
      });

      const ped = new THREE.Mesh(
        new THREE.BoxGeometry(isVip ? 0.5 : 0.36, 0.32, 0.32),
        legMat
      );
      ped.position.set(0, 0.16, 0.04);
      group.add(ped);

      const cushion = new THREE.Mesh(isVip ? vipCushionGeo : stdCushionGeo, cushionMat);
      cushion.position.set(0, 0.37, 0);
      group.add(cushion);

      const back = new THREE.Mesh(isVip ? vipBackGeo : stdBackGeo, cushionMat);
      back.position.set(0, isVip ? 0.78 : 0.7, isVip ? 0.28 : 0.23);
      back.rotation.x = isVip ? 0.22 : 0.14;
      group.add(back);

      if (isVip) {
        const foot = new THREE.Mesh(vipFootGeo, cushionMat);
        foot.position.set(0, 0.28, -0.45);
        foot.rotation.x = -0.3;
        group.add(foot);
      }

      const armX = isVip ? 0.44 : 0.33;
      [-armX, armX].forEach((ax) => {
        const arm = new THREE.Mesh(stdArmGeo, trimMat);
        arm.position.set(ax, 0.52, -0.02);
        group.add(arm);
      });

      const beaconMat = new THREE.MeshBasicMaterial({
        color: "#d4a853",
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
      });
      const beaconRing = new THREE.Mesh(beaconGeo, beaconMat);
      beaconRing.position.set(0, 0.03, 0);
      group.add(beaconRing);

      const hitMesh = new THREE.Mesh(
        new THREE.BoxGeometry(isVip ? 0.96 : 0.74, 1.2, 0.85),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hitMesh.position.set(0, 0.6, 0);
      hitMesh.userData = { seatId: seat.id };
      group.add(hitMesh);
      hitMeshes.push(hitMesh);

      scene.add(group);
      seatEntries.set(seat.id, {
        seat,
        group,
        cushionMat,
        trimMat,
        hitMesh,
        beaconRing,
      });
    });

    seatEntriesRef.current = seatEntries;

    const sightlineGroup = new THREE.Group();
    scene.add(sightlineGroup);
    sightlineGroupRef.current = sightlineGroup;

    // --- INTERACTION ---
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let isDraggingPov = false;
    let pointerDownPos = { x: 0, y: 0 };
    let lastPointer = { x: 0, y: 0 };
    let didDrag = false;

    const getHitSeat = (clientX: number, clientY: number): Seat3D | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const intersects = raycaster.intersectObjects(hitMeshes, false);
      if (intersects.length > 0) {
        const seatId = intersects[0].object.userData.seatId as string;
        return propsRef.current.seats.find((s) => s.id === seatId) ?? null;
      }
      return null;
    };

    const handlePointerDown = (e: PointerEvent) => {
      wakeRenderer(1000);
      pointerDownPos = { x: e.clientX, y: e.clientY };
      lastPointer = { x: e.clientX, y: e.clientY };
      didDrag = false;
      if (propsRef.current.cameraMode === "seat-pov") {
        isDraggingPov = true;
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      wakeRenderer(500);
      const moveDist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
      if (moveDist > 5) didDrag = true;

      if (isDraggingPov && propsRef.current.cameraMode === "seat-pov") {
        const dx = e.clientX - lastPointer.x;
        const dy = e.clientY - lastPointer.y;
        lastPointer = { x: e.clientX, y: e.clientY };

        gazeTargetRef.current.yaw = Math.max(
          -0.88,
          Math.min(0.88, gazeTargetRef.current.yaw - dx * 0.0032)
        );
        gazeTargetRef.current.pitch = Math.max(
          -0.42,
          Math.min(0.42, gazeTargetRef.current.pitch - dy * 0.0028)
        );
      }

      const hit = getHitSeat(e.clientX, e.clientY);
      hoveredIdRef.current = hit ? hit.id : null;
      renderer.domElement.style.cursor = hit
        ? hit.status === "occupied"
          ? "not-allowed"
          : "pointer"
        : propsRef.current.cameraMode === "seat-pov"
        ? "grab"
        : "default";

      if (hit) {
        const rect = container.getBoundingClientRect();
        setHoveredTooltip({
          seat: hit,
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
        });
        propsRef.current.onHoverSeatChange?.(hit);
      } else {
        setHoveredTooltip(null);
        propsRef.current.onHoverSeatChange?.(null);
      }
    };

    const handlePointerUp = (e: PointerEvent) => {
      isDraggingPov = false;
      if (didDrag) return;
      const hit = getHitSeat(e.clientX, e.clientY);
      if (hit) {
        wakeRenderer(800);
        propsRef.current.onSelectSeat(hit);
      }
    };

    const handleDoubleClick = (e: MouseEvent) => {
      const hit = getHitSeat(e.clientX, e.clientY);
      if (hit) {
        wakeRenderer(1200);
        propsRef.current.onEnterSeatPov(hit);
      }
    };

    const handleWheel = (e: WheelEvent) => {
      if (propsRef.current.cameraMode !== "seat-pov") return;
      e.preventDefault();
      wakeRenderer(600);
      const next = Math.max(46, Math.min(74, Math.round(propsRef.current.povFov + e.deltaY * 0.03)));
      propsRef.current.onPovFovChange?.(next);
    };

    const domEl = renderer.domElement;
    domEl.addEventListener("pointerdown", handlePointerDown);
    domEl.addEventListener("pointermove", handlePointerMove);
    domEl.addEventListener("pointerup", handlePointerUp);
    domEl.addEventListener("dblclick", handleDoubleClick);
    domEl.addEventListener("wheel", handleWheel, { passive: false });

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      wakeRenderer(600);
    };
    window.addEventListener("resize", handleResize);

    // --- LOW-POWER ADAPTIVE ANIMATION LOOP ---
    let rafId = 0;
    const clock = new THREE.Clock();
    const lookTarget = new THREE.Vector3();
    let lastScreenDrawMs = -1000;
    let lastIdleRenderMs = -1000;

    // Initial screen frame immediately
    renderScreenFrame(
      screenCtx,
      screenCanvas.width,
      screenCanvas.height,
      0,
      propsRef.current.movie.screenTheme,
      propsRef.current.movie.title,
      propsRef.current.showCalibrationGrid
    );
    screenTexture.needsUpdate = true;

    const animate = () => {
      rafId = requestAnimationFrame(animate);
      if (document.hidden) return;

      const now = performance.now();
      const isInteracting =
        transitionRef.current.active ||
        isDraggingPov ||
        now < interactionWakeUntilRef.current;

      // When completely idle, throttle rendering & screen animation to ~12fps to save battery
      if (!isInteracting && now - lastIdleRenderMs < 82) {
        return;
      }
      lastIdleRenderMs = now;

      const dt = Math.min(0.08, clock.getDelta());
      const elapsed = clock.getElapsedTime();
      const {
        auditorium: curAud,
        movie: curMovie,
        seats: curSeats,
        selectedSeatIds: curSelected,
        previewSeatId: curPreviewId,
        cameraMode: curMode,
        lightsDimmed: curDimmed,
        showCalibrationGrid: curGrid,
        povFov: curFov,
      } = propsRef.current;

      // Throttle 2D movie screen canvas redraws to ~12fps
      if (now - lastScreenDrawMs >= 80) {
        lastScreenDrawMs = now;
        const { bounceColorHex } = renderScreenFrame(
          screenCtx,
          screenCanvas.width,
          screenCanvas.height,
          elapsed,
          curMovie.screenTheme,
          curMovie.title,
          curGrid
        );
        screenTexture.needsUpdate = true;
        screenBounceLight.color.set(bounceColorHex);
      }

      // Cutaway walls outside POV
      if (curMode === "seat-pov") {
        leftWallGroup.visible = true;
        rightWallGroup.visible = true;
        backWallGroup.visible = true;
        ceilingGroup.visible = true;
      } else {
        rightWallGroup.visible = camera.position.x < 9.5;
        leftWallGroup.visible = camera.position.x > -9.5;
        backWallGroup.visible = camera.position.z < 12.2;
        ceilingGroup.visible = camera.position.y < 11.2;
      }

      const targetDim =
        curDimmed && curMode === "seat-pov" ? 0.14 : curMode !== "seat-pov" ? 0.92 : 1.0;
      dimFactorRef.current += (targetDim - dimFactorRef.current) * Math.min(1, dt * 6);
      const df = dimFactorRef.current;
      hemiLight.intensity = 0.65 * df + 0.08;
      overheadKey.intensity = 0.8 * df;
      sconceMat.color.setRGB(0.76 * df + 0.08, 0.58 * df + 0.06, 0.28 * df + 0.03);

      const selectedSet = new Set(curSelected);
      curSeats.forEach((s) => {
        const entry = seatEntries.get(s.id);
        if (!entry) return;
        const isSelected = selectedSet.has(s.id);
        const isPreview = curPreviewId === s.id;
        const isHovered = hoveredIdRef.current === s.id;
        const isOccupied = s.status === "occupied";

        entry.group.visible = !(curMode === "seat-pov" && isPreview);

        if (isOccupied) {
          entry.cushionMat.color.set("#16171c");
          entry.cushionMat.emissive.set("#000000");
          entry.trimMat.color.set("#1e2028");
        } else if (isSelected) {
          entry.cushionMat.color.set("#d4a853");
          entry.cushionMat.emissive.set("#6b4f18");
          entry.cushionMat.emissiveIntensity = 0.45;
          entry.trimMat.color.set("#e7c47a");
        } else if (s.tier === "vip") {
          entry.cushionMat.color.set(isHovered ? "#78354e" : "#4c2334");
          entry.cushionMat.emissive.set(isHovered ? "#3f1726" : "#18090f");
          entry.cushionMat.emissiveIntensity = isHovered ? 0.5 : 0.15;
          entry.trimMat.color.set("#c29648");
        } else if (s.tier === "prime") {
          entry.cushionMat.color.set(isHovered ? "#3b598a" : "#273b5e");
          entry.cushionMat.emissive.set(isHovered ? "#1e3254" : "#0c1424");
          entry.cushionMat.emissiveIntensity = isHovered ? 0.5 : 0.15;
          entry.trimMat.color.set("#516c99");
        } else {
          entry.cushionMat.color.set(isHovered ? "#4a5568" : "#2c3342");
          entry.cushionMat.emissive.set(isHovered ? "#1e293b" : "#000000");
          entry.cushionMat.emissiveIntensity = isHovered ? 0.35 : 0;
          entry.trimMat.color.set("#3f4654");
        }

        const beaconMat = entry.beaconRing.material as THREE.MeshBasicMaterial;
        if (isPreview) {
          beaconMat.color.set("#e7c47a");
          beaconMat.opacity = 0.85;
        } else if (isSelected) {
          beaconMat.color.set("#d4a853");
          beaconMat.opacity = 0.5;
        } else {
          beaconMat.opacity = 0;
        }
      });

      const targetFov = curMode === "seat-pov" ? curFov : 48;
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 8);
        camera.updateProjectionMatrix();
      }

      if (transitionRef.current.active) {
        transitionRef.current.progress = Math.min(
          1,
          transitionRef.current.progress + dt * 1.8
        );
        const t = transitionRef.current.progress;
        const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

        camera.position.lerpVectors(
          transitionRef.current.fromPos,
          transitionRef.current.toPos,
          ease
        );
        lookTarget.lerpVectors(
          transitionRef.current.fromTarget,
          transitionRef.current.toTarget,
          ease
        );
        controls.target.copy(lookTarget);
        if (curMode === "seat-pov") {
          camera.lookAt(lookTarget);
        } else {
          controls.update();
        }
        if (t >= 1) {
          transitionRef.current.active = false;
        }
      } else if (curMode === "seat-pov") {
        // Smooth inertial head-look damping
        const lerpAmt = Math.min(1, dt * 12);
        gazeCurrentRef.current.yaw +=
          (gazeTargetRef.current.yaw - gazeCurrentRef.current.yaw) * lerpAmt;
        gazeCurrentRef.current.pitch +=
          (gazeTargetRef.current.pitch - gazeCurrentRef.current.pitch) * lerpAmt;

        const baseTarget = new THREE.Vector3(0, curAud.screenCenterY, curAud.screenZ);
        const dir = baseTarget.clone().sub(camera.position).normalize();
        const baseYaw = Math.atan2(dir.x, dir.z);
        const basePitch = Math.asin(Math.max(-1, Math.min(1, dir.y)));

        const finalYaw = baseYaw + gazeCurrentRef.current.yaw;
        const finalPitch = Math.max(
          -1.1,
          Math.min(1.1, basePitch + gazeCurrentRef.current.pitch)
        );
        const cosP = Math.cos(finalPitch);
        const lookVec = new THREE.Vector3(
          Math.sin(finalYaw) * cosP,
          Math.sin(finalPitch),
          Math.cos(finalYaw) * cosP
        );
        camera.lookAt(camera.position.clone().add(lookVec.multiplyScalar(15)));
      } else {
        controls.update();
      }

      renderer.render(scene, camera);
    };

    animate();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      domEl.removeEventListener("pointerdown", handlePointerDown);
      domEl.removeEventListener("pointermove", handlePointerMove);
      domEl.removeEventListener("pointerup", handlePointerUp);
      domEl.removeEventListener("dblclick", handleDoubleClick);
      domEl.removeEventListener("wheel", handleWheel);
      controls.dispose();
      screenTexture.dispose();
      renderer.dispose();
      if (domEl.parentNode === container) {
        container.removeChild(domEl);
      }
    };
  }, [auditorium.id, seats]);

  useEffect(() => {
    const group = sightlineGroupRef.current;
    if (!group) return;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
    if (cameraMode !== "side-profile" || !previewSeatId) return;

    const seat = seats.find((s) => s.id === previewSeatId);
    if (!seat) return;

    const eye = new THREE.Vector3(seat.eyePosition.x, seat.eyePosition.y, seat.eyePosition.z);
    const topEdge = new THREE.Vector3(
      0,
      auditorium.screenCenterY + auditorium.screenHeight / 2,
      auditorium.screenZ
    );
    const center = new THREE.Vector3(0, auditorium.screenCenterY, auditorium.screenZ);
    const bottomEdge = new THREE.Vector3(
      0,
      auditorium.screenCenterY - auditorium.screenHeight / 2,
      auditorium.screenZ
    );

    const makeRay = (target: THREE.Vector3, color: string) => {
      const geo = new THREE.BufferGeometry().setFromPoints([eye, target]);
      const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85 });
      return new THREE.Line(geo, mat);
    };

    group.add(makeRay(topEdge, "#93c5fd"));
    group.add(makeRay(center, "#d4a853"));
    group.add(makeRay(bottomEdge, "#93c5fd"));
    wakeRenderer(600);
  }, [cameraMode, previewSeatId, seats, auditorium]);

  return (
    <div ref={containerRef} className="relative w-full h-full select-none">
      {hoveredTooltip && (
        <div
          className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-[125%] rounded-lg border border-white/15 bg-zinc-950/95 px-2.5 py-1 shadow-xl"
          style={{
            left: `${hoveredTooltip.x}px`,
            top: `${hoveredTooltip.y}px`,
          }}
        >
          <div className="flex items-center gap-1.5 text-xs text-zinc-100 whitespace-nowrap">
            <span className="font-mono font-semibold text-[#e7c47a]">
              {hoveredTooltip.seat.id}
            </span>
            <span className="text-zinc-500">·</span>
            {hoveredTooltip.seat.status === "occupied" ? (
              <span className="text-zinc-500">Taken</span>
            ) : (
              <span className="font-mono text-zinc-200">${hoveredTooltip.seat.price}</span>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
