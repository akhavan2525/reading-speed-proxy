import { Vector3, Quaternion } from 'three';
import { AIRCRAFT } from '../data/aircraft';
import { DEG } from '../core/math';

export interface AeroData { S: number; cd0: number; k: number; clA: number; aCrit: number; nMax: number; nMin: number; dragRise: number;
  thrustMil: number; thrustAB: number; rollMax: number; pitchMax: number; yawMax: number; tauRoll: number; tauPitch: number; spool: number }
export type AircraftId = keyof typeof AIRCRAFT;
export type AircraftType = (typeof AIRCRAFT)[AircraftId];
export type Side = 'own' | 'enemy';

/** هر چیزی که بشود هدف گرفت */
export interface Target { id: number; kind: 'plane' | 'ground' | 'flare'; pos: Vector3; vel: Vector3; alive: boolean; radius: number; name: string; side: Side; heat: number }

export interface Plane extends Target {
  kind: 'plane'; typeId: AircraftId; type: AircraftType; ace: boolean;
  quat: Quaternion; ppos: Vector3; pquat: Quaternion; rate: Vector3;
  ctrl: { pitch: number; roll: number; yaw: number; throttle: number; brake: number };
  surf: { pitch: number; roll: number; yaw: number; brake: number };
  engine: number; ab: number; fuel: number; useFuel: boolean; gear: number; gearDown: boolean;
  hp: number; dmg: { engine: number; wing: number; fuel: number };
  external: number; internal: number; missiles: number; agm: number; bay: number; bayTimer: number; pending: { t: number; target: Target | null; slot: number; type: string } | null;
  rounds: number; gunHeat: number; gunLocked: boolean; firing: boolean; gunAcc: number; flares: number; flareCd: number;
  target: Target | null; lock: number; age: number;
  speed: number; mach: number; alpha: number; beta: number; g: number; stalled: boolean; wingDrop: number; auth: number; nAvail: number; nTrim: number; gLimit: number;
  lastHitBy: string; fled: boolean;
}
export interface GroundUnit extends Target { kind: 'ground'; role: 'radar' | 'command' | 'launcher' | 'depot' | 'tank' | 'aaa' | 'truck' | 'tower' | 'hangar' | 'power'; model: string; tag: string; site: number; hp: number; maxHp: number; heading: number; rails: number; reload: number; aim: Vector3; score: number }
export interface Missile { id: number; typeId: string; side: Side; owner: Plane | GroundUnit; target: Target | null; tpos: Vector3; tvel: Vector3; pos: Vector3; ppos: Vector3; vel: Vector3; quat: Quaternion; acc: Vector3;
  age: number; burning: boolean; alive: boolean; rolled: Set<number>; lost: number; dud: number; closing: number; dist: number; losT: number; visible: boolean }
export interface Decoy extends Target { kind: 'flare'; chaff: boolean; age: number; life: number; ppos: Vector3 }
export interface Bullet { alive: boolean; side: Side; pos: Vector3; ppos: Vector3; vel: Vector3; age: number; gun: string; owner: Plane | null }
export interface Building { id: number; x: number; z: number; y: number; w: number; d: number; h: number; rot: number; kind: number; hp: number }

let nextId = 1;
export const newId = () => nextId++;

export function createPlane(typeId: AircraftId, side: Side, pos: Vector3, headingDeg: number, speed: number): Plane {
  const type = AIRCRAFT[typeId];
  const quat = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -headingDeg * DEG);
  return {
    id: newId(), kind: 'plane', typeId, type, side, name: type.name, ace: false, alive: true, radius: type.radius, heat: 0.6,
    pos: pos.clone(), ppos: pos.clone(), vel: new Vector3(0, 0, -speed).applyQuaternion(quat), quat, pquat: quat.clone(), rate: new Vector3(),
    ctrl: { pitch: 0, roll: 0, yaw: 0, throttle: 0.65, brake: 0 }, surf: { pitch: 0, roll: 0, yaw: 0, brake: 0 },
    engine: 0.65, ab: 0, fuel: type.fuel, useFuel: true, gear: 0, gearDown: false, hp: type.hp, dmg: { engine: 0, wing: 0, fuel: 0 },
    external: type.external, internal: type.internal, missiles: type.external + type.internal, agm: type.agmCount, bay: 0, bayTimer: 0, pending: null,
    rounds: type.gunRounds, gunHeat: 0, gunLocked: false, firing: false, gunAcc: 0, flares: type.flares, flareCd: 0,
    target: null, lock: 0, age: 0, speed, mach: 0.8, alpha: 0.03, beta: 0, g: 1, stalled: false, wingDrop: 0, auth: 1, nAvail: 9, nTrim: 1, gLimit: 9, lastHitBy: '', fled: false,
  };
}
/** جای مهمات در مختصات بدنه؛ مدل سه‌بعدی و شلیک هر دو از همین استفاده می‌کنند */
export const STORE_SLOTS: Record<string, [number, number, number][]> = {
  f35: [[-0.62, -0.72, 0.4], [0.62, -0.72, 0.4], [-0.32, -0.72, 0.4], [0.32, -0.72, 0.4], [-4.1, -0.42, 1.4], [4.1, -0.42, 1.4], [-3.0, -0.42, 0.6], [3.0, -0.42, 0.6]],
  mig29: [[-3.1, -0.5, 1.6], [3.1, -0.5, 1.6], [-4.2, -0.45, 2.2], [4.2, -0.45, 2.2]],
};
