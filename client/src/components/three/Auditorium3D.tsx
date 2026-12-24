import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  buildSeatMeshGroup,
  createSharedSeatGeometries,
  disposeSharedSeatGeometries,
  getSeatStateColor,
} from "./SeatModel";
import {
  hasActiveAccessibilityFilter,
  seatMatchesFilter,
  type AccessibilityFilter,
  type AuditoriumLayoutConfig,
  type ShowSeat,
} from "./types";

export type CameraMode = "OVERVIEW" | "BALCONY" | "POV";

interface Auditorium3DProps {
  seats: ShowSeat[];
  layoutConfig: AuditoriumLayoutConfig;
  selectedSeatIds: number[];
  recommendedSeatIds: number[];
  focusedSeat: ShowSeat | null;
  filter: AccessibilityFilter;
  cameraMode: CameraMode;
  reducedMotion: boolean;
  onToggleSeat: (seat: ShowSeat) => void;
  onFocusSeat: (seat: ShowSeat) => void;
  onWebGLFailed: () => void;
}

function isWebGLSupported(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl2") || canvas.getContext("webgl")),
    );
  } catch {
    return false;
  }
}

class SceneErrorBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  componentDidCatch() {
    this.props.onError();
  }
  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

function AuditoriumCanvas({
  seats,
  layoutConfig,
  selectedSeatIds,
  recommendedSeatIds,
  focusedSeat,
  filter,
  cameraMode,
  reducedMotion,
  onToggleSeat,
  onFocusSeat,
  onWebGLFailed,
}: Auditorium3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const materialsRef = useRef<Map<number, THREE.MeshStandardMaterial>>(new Map());
  const cameraTargetRef = useRef<{ pos: THREE.Vector3; look: THREE.Vector3 } | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const callbacksRef = useRef({ onToggleSeat, onFocusSeat, seats });
  callbacksRef.current = { onToggleSeat, onFocusSeat, seats };

  const [contextLost, setContextLost] = useState(false);

  // Build scene once per show layout
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    if (!isWebGLSupported()) {
      onWebGLFailed();
      return;
    }

    const width = container.clientWidth || 720;
    const height = container.clientHeight || 460;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x09090d);
    scene.fog = new THREE.FogExp2(0x09090d, 0.022);

    const camera = new THREE.PerspectiveCamera(48, width / height, 0.1, 100);
    camera.position.set(0, 8.8, 19.5);
    cameraRef.current = camera;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      onWebGLFailed();
      return;
    }
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
      onWebGLFailed();
    };
    renderer.domElement.addEventListener("webglcontextlost", handleContextLost);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !reducedMotion;
    controls.dampingFactor = 0.07;
    controls.minDistance = 0.5;
    controls.maxDistance = 32;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.target.set(0, 3.2, 4.0);
    controls.update();
    controlsRef.current = controls;

    // Lighting — moody cinema room with subtle warm screen bounce
    scene.add(new THREE.AmbientLight(0xbcc4d0, 0.55));
    const screenGlowLight = new THREE.PointLight(0xffece4, 22, 28, 1.4);
    screenGlowLight.position.set(0, 4.4, 2.2);
    scene.add(screenGlowLight);

    const overhead = new THREE.DirectionalLight(0xdbe2f0, 0.75);
    overhead.position.set(4, 14, 10);
    scene.add(overhead);

    // Curved procedural screen with branded canvas texture
    const screenCanvas = document.createElement("canvas");
    screenCanvas.width = 512;
    screenCanvas.height = 224;
    const ctx = screenCanvas.getContext("2d");
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 512, 224);
      grad.addColorStop(0, "#170b0c");
      grad.addColorStop(0.5, "#311517");
      grad.addColorStop(1, "#121319");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 512, 224);
      ctx.strokeStyle = "rgba(224,35,28,0.55)";
      ctx.lineWidth = 3;
      ctx.strokeRect(10, 10, 492, 204);
      ctx.fillStyle = "#dfe7e0";
      ctx.font = "500 28px Onest, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("SEATVISION BY 3CLICK", 256, 108);
      ctx.fillStyle = "rgba(223,231,224,0.65)";
      ctx.font = "300 14px Onest, sans-serif";
      ctx.fillText("3D SIGHTLINE & ACOUSTIC PREVIEW", 256, 138);
    }
    const screenTex = new THREE.CanvasTexture(screenCanvas);
    const screenGeo = new THREE.PlaneGeometry(layoutConfig.screenWidthM, layoutConfig.screenHeightM, 20, 1);
    const posAttr = screenGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      posAttr.setZ(i, (x * x) * 0.012);
    }
    screenGeo.computeVertexNormals();
    const screenMat = new THREE.MeshBasicMaterial({ map: screenTex });
    const screenMesh = new THREE.Mesh(screenGeo, screenMat);
    screenMesh.position.set(0, 1.6 + layoutConfig.screenHeightM * 0.5, 0);
    scene.add(screenMesh);

    // Base floor & subtle side walls
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x101015, roughness: 0.92, metalness: 0.05 });
    const floorMesh = new THREE.Mesh(new THREE.BoxGeometry(24, 0.3, 24), floorMat);
    floorMesh.position.set(0, -0.18, 9.5);
    scene.add(floorMesh);

    // Stepped row risers
    const maxZByRow = new Map<string, { z: number; y: number }>();
    seats.forEach((s) => {
      const cur = maxZByRow.get(s.rowLabel);
      if (!cur || s.posZ > cur.z) maxZByRow.set(s.rowLabel, { z: s.posZ, y: s.posY });
    });
    const riserGeo = new THREE.BoxGeometry(19, 0.22, 1.12);
    const riserMat = new THREE.MeshStandardMaterial({ color: 0x14151b, roughness: 0.9 });
    const aisleStripMat = new THREE.MeshBasicMaterial({ color: 0xe0231c });
    maxZByRow.forEach(({ z, y }) => {
      const riser = new THREE.Mesh(riserGeo, riserMat);
      riser.position.set(0, y - 0.11, z);
      scene.add(riser);

      const leftStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.8), aisleStripMat);
      leftStrip.position.set(-8.9, y + 0.01, z);
      scene.add(leftStrip);
      const rightStrip = leftStrip.clone();
      rightStrip.position.x = 8.9;
      scene.add(rightStrip);
    });

    // Illuminated Emergency Exit beacons
    const exitMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const exitGeo = new THREE.BoxGeometry(0.75, 0.28, 0.14);
    (layoutConfig.exits ?? []).forEach((ex) => {
      const marker = new THREE.Mesh(exitGeo, exitMat);
      marker.position.set(ex.x, ex.y + 1.9, ex.z);
      marker.lookAt(0, ex.y + 1.9, 8);
      scene.add(marker);
    });

    // Seats
    const geos = createSharedSeatGeometries();
    const darkFrameMat = new THREE.MeshStandardMaterial({ color: 0x18191e, roughness: 0.6, metalness: 0.35 });
    const seatMaterials = new Map<number, THREE.MeshStandardMaterial>();
    const seatGroupRoot = new THREE.Group();
    const filterActive = hasActiveAccessibilityFilter(filter);

    seats.forEach((seat) => {
      const mat = new THREE.MeshStandardMaterial({
        color: getSeatStateColor(
          seat,
          selectedSeatIds.includes(seat.id),
          recommendedSeatIds.includes(seat.id),
          filterActive && !seatMatchesFilter(seat, filter),
        ),
        roughness: 0.68,
        metalness: 0.14,
      });
      seatMaterials.set(seat.id, mat);
      const meshGroup = buildSeatMeshGroup(seat, geos, mat, darkFrameMat);
      seatGroupRoot.add(meshGroup);
    });
    scene.add(seatGroupRoot);
    materialsRef.current = seatMaterials;

    // Raycasting interaction
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const getSeatFromEvent = (ev: MouseEvent): ShowSeat | null => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(seatGroupRoot.children, true);
      const seatId = hits.find((h) => typeof h.object.userData.seatId === "number")?.object.userData.seatId;
      if (typeof seatId !== "number") return null;
      return callbacksRef.current.seats.find((s) => s.id === seatId) ?? null;
    };

    let downPos = { x: 0, y: 0 };
    const onPointerDown = (ev: MouseEvent) => {
      downPos = { x: ev.clientX, y: ev.clientY };
    };
    const onPointerUp = (ev: MouseEvent) => {
      if (Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y) > 5) return;
      const seat = getSeatFromEvent(ev);
      if (seat) {
        callbacksRef.current.onFocusSeat(seat);
        if (seat.status === "AVAILABLE") callbacksRef.current.onToggleSeat(seat);
      }
    };
    const onPointerMove = (ev: MouseEvent) => {
      const seat = getSeatFromEvent(ev);
      renderer.domElement.style.cursor = seat ? (seat.status === "AVAILABLE" ? "pointer" : "not-allowed") : "grab";
    };

    renderer.domElement.addEventListener("pointerdown", onPointerDown);
    renderer.domElement.addEventListener("pointerup", onPointerUp);
    renderer.domElement.addEventListener("pointermove", onPointerMove);

    const onResize = () => {
      const w = container.clientWidth || 720;
      const h = container.clientHeight || 460;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener("resize", onResize);

    let rafId = 0;
    const renderLoop = () => {
      rafId = window.requestAnimationFrame(renderLoop);
      if (cameraTargetRef.current) {
        const { pos, look } = cameraTargetRef.current;
        if (reducedMotion) {
          camera.position.copy(pos);
          controls.target.copy(look);
          cameraTargetRef.current = null;
        } else {
          camera.position.lerp(pos, 0.08);
          controls.target.lerp(look, 0.08);
          if (camera.position.distanceTo(pos) < 0.08) cameraTargetRef.current = null;
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };
    renderLoop();

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", onResize);
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("pointermove", onPointerMove);
      renderer.domElement.removeEventListener("webglcontextlost", handleContextLost);
      controls.dispose();
      screenTex.dispose();
      screenGeo.dispose();
      screenMat.dispose();
      floorMat.dispose();
      riserGeo.dispose();
      riserMat.dispose();
      aisleStripMat.dispose();
      exitGeo.dispose();
      exitMat.dispose();
      darkFrameMat.dispose();
      seatMaterials.forEach((m) => m.dispose());
      disposeSharedSeatGeometries(geos);
      renderer.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutConfig, seats.length, reducedMotion]);

  // Update seat colors reactively without rebuilding WebGL scene
  useEffect(() => {
    const filterActive = hasActiveAccessibilityFilter(filter);
    seats.forEach((seat) => {
      const mat = materialsRef.current.get(seat.id);
      if (!mat) return;
      const color = getSeatStateColor(
        seat,
        selectedSeatIds.includes(seat.id),
        recommendedSeatIds.includes(seat.id),
        filterActive && !seatMatchesFilter(seat, filter),
      );
      mat.color.setHex(color);
      mat.emissive.setHex(selectedSeatIds.includes(seat.id) ? 0x450b08 : 0x000000);
    });
  }, [seats, selectedSeatIds, recommendedSeatIds, filter]);

  // Fly camera to preset or Seat POV
  useEffect(() => {
    const screenLookY = 1.6 + layoutConfig.screenHeightM * 0.5;
    if (cameraMode === "POV" && focusedSeat) {
      cameraTargetRef.current = {
        pos: new THREE.Vector3(focusedSeat.posX, focusedSeat.posY + 1.15, focusedSeat.posZ - 0.1),
        look: new THREE.Vector3(0, screenLookY, 0),
      };
    } else if (cameraMode === "BALCONY") {
      cameraTargetRef.current = {
        pos: new THREE.Vector3(0, 6.2, 16.2),
        look: new THREE.Vector3(0, screenLookY - 0.4, 2.0),
      };
    } else {
      cameraTargetRef.current = {
        pos: new THREE.Vector3(0, 8.8, 19.5),
        look: new THREE.Vector3(0, 3.2, 4.0),
      };
    }
  }, [cameraMode, focusedSeat, layoutConfig.screenHeightM]);

  if (contextLost) return null;

  return (
    <div
      ref={containerRef}
      className="sv-3d-canvas"
      role="img"
      aria-label="Interactive 3D auditorium seat viewer. Switch to 2D map for full keyboard seat navigation."
    />
  );
}

export function Auditorium3D(props: Auditorium3DProps) {
  return (
    <SceneErrorBoundary onError={props.onWebGLFailed}>
      <AuditoriumCanvas {...props} />
    </SceneErrorBoundary>
  );
}
