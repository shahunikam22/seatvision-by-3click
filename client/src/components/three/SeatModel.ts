import * as THREE from "three";
import type { ShowSeat } from "./types";

/**
 * 100% original procedural Three.js cinema seat model builder for SeatVision by 3click.
 * Reuses shared geometries across seats to keep GPU memory and draw overhead low.
 */
export interface SharedSeatGeometries {
  cushion: THREE.BoxGeometry;
  backrest: THREE.BoxGeometry;
  armrest: THREE.BoxGeometry;
  pedestal: THREE.CylinderGeometry;
  headrest: THREE.BoxGeometry;
  wheelchairBase: THREE.RingGeometry;
}

export function createSharedSeatGeometries(): SharedSeatGeometries {
  return {
    cushion: new THREE.BoxGeometry(0.52, 0.12, 0.48),
    backrest: new THREE.BoxGeometry(0.5, 0.62, 0.11),
    armrest: new THREE.BoxGeometry(0.06, 0.16, 0.42),
    pedestal: new THREE.CylinderGeometry(0.08, 0.12, 0.34, 8),
    headrest: new THREE.BoxGeometry(0.36, 0.16, 0.1),
    wheelchairBase: new THREE.RingGeometry(0.26, 0.34, 24),
  };
}

export function disposeSharedSeatGeometries(geos: SharedSeatGeometries): void {
  Object.values(geos).forEach((g) => g.dispose());
}

export function getSeatStateColor(
  seat: ShowSeat,
  isSelected: boolean,
  isRecommended: boolean,
  isDimmed: boolean,
): number {
  if (isSelected) return 0xe0231c; // Brand vermilion accent
  if (seat.status === "BOOKED") return 0x2b2d34;
  if (seat.status === "LOCKED") return 0xd69e2e;
  if (seat.status === "BLOCKED") return 0x1a1b20;
  if (isRecommended) return 0x38a169; // Recommended highlight
  if (isDimmed) return 0x1f2228;
  if (seat.isWheelchair) return 0x3b82f6;
  if (seat.category === "VIP") return 0x9b4d5a;
  if (seat.category === "RECLINER") return 0x6f5182;
  if (seat.category === "PRIME") return 0x4b5c6e;
  return 0x444952;
}

export function buildSeatMeshGroup(
  seat: ShowSeat,
  geos: SharedSeatGeometries,
  material: THREE.MeshStandardMaterial,
  darkFrameMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const group = new THREE.Group();
  group.position.set(seat.posX, seat.posY, seat.posZ);
  group.rotation.y = seat.rotY;
  group.userData.seatId = seat.id;

  const isWide = seat.category === "RECLINER" || seat.category === "VIP";

  const cushion = new THREE.Mesh(geos.cushion, material);
  cushion.position.set(0, 0.38, 0);
  if (isWide) cushion.scale.set(1.12, 1.15, 1.15);
  cushion.userData.seatId = seat.id;
  group.add(cushion);

  const backrest = new THREE.Mesh(geos.backrest, material);
  backrest.position.set(0, 0.72, 0.22);
  backrest.rotation.x = -0.14;
  if (isWide) backrest.scale.set(1.1, 1.08, 1.1);
  backrest.userData.seatId = seat.id;
  group.add(backrest);

  if (isWide) {
    const headrest = new THREE.Mesh(geos.headrest, material);
    headrest.position.set(0, 1.08, 0.27);
    headrest.userData.seatId = seat.id;
    group.add(headrest);
  }

  const leftArm = new THREE.Mesh(geos.armrest, darkFrameMat);
  leftArm.position.set(isWide ? -0.31 : -0.27, 0.52, 0.02);
  group.add(leftArm);

  const rightArm = new THREE.Mesh(geos.armrest, darkFrameMat);
  rightArm.position.set(isWide ? 0.31 : 0.27, 0.52, 0.02);
  group.add(rightArm);

  const pedestal = new THREE.Mesh(geos.pedestal, darkFrameMat);
  pedestal.position.set(0, 0.17, 0);
  group.add(pedestal);

  if (seat.isWheelchair) {
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x60a5fa,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(geos.wheelchairBase, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.02, 0);
    group.add(ring);
  }

  return group;
}
