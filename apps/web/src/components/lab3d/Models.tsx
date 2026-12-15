"use client";
// Procedural low-poly machines in the reference palette. Units are metres, roughly to scale.
import type { ReactNode } from "react";

type V3 = [number, number, number];

const C = {
  base: "#5E6660",
  steel: "#DDE2E5",
  steelDark: "#AEB7BD",
  green: "#3E7A70",
  cream: "#E9EAE3",
  panel: "#F4F3EE",
  pipe: "#8C9A92",
  blue: "#5B7F95",
};

function Box({ p, s, c }: { p: V3; s: V3; c: string }) {
  return (
    <mesh position={p} castShadow receiveShadow>
      <boxGeometry args={s} />
      <meshStandardMaterial color={c} roughness={0.75} metalness={0.1} flatShading />
    </mesh>
  );
}

function Cyl({ p, r, h, c, rot = [0, 0, 0] }: { p: V3; r: number; h: number; c: string; rot?: V3 }) {
  return (
    <mesh position={p} rotation={rot} castShadow>
      <cylinderGeometry args={[r, r, h, 18]} />
      <meshStandardMaterial color={c} roughness={0.6} metalness={0.2} flatShading />
    </mesh>
  );
}

export function ChillerModel() {
  return (
    <group>
      <Box p={[0, 0.1, 0]} s={[5.2, 0.2, 2.4]} c={C.base} />
      <Cyl p={[0, 0.65, -0.6]} r={0.4} h={4} c={C.steel} rot={[0, 0, Math.PI / 2]} />
      <Cyl p={[0, 0.65, 0.6]} r={0.4} h={4} c={C.steel} rot={[0, 0, Math.PI / 2]} />
      <Box p={[-0.7, 1.45, 0]} s={[1.8, 0.7, 1.2]} c={C.green} />
      <Cyl p={[0.9, 1.4, 0]} r={0.35} h={0.9} c={C.cream} rot={[0, 0, Math.PI / 2]} />
      <Box p={[2.2, 0.9, 0]} s={[0.6, 1.4, 1.6]} c={C.panel} />
      <Cyl p={[-2.4, 0.65, -0.6]} r={0.12} h={0.8} c={C.blue} rot={[0, 0, Math.PI / 2]} />
      <Cyl p={[-2.4, 0.65, 0.6]} r={0.12} h={0.8} c={C.pipe} rot={[0, 0, Math.PI / 2]} />
    </group>
  );
}

export function CracModel() {
  return (
    <group>
      <Box p={[0, 1, 0]} s={[1.8, 2, 0.9]} c={C.panel} />
      <Box p={[0, 1.6, 0.46]} s={[1.6, 0.6, 0.02]} c={C.steelDark} />
      <Box p={[0, 0.5, 0.46]} s={[1.6, 0.7, 0.02]} c={C.cream} />
      <Box p={[0, 0.06, 0]} s={[1.9, 0.12, 1]} c={C.base} />
      <Box p={[0.6, 0.2, 0.55]} s={[0.5, 0.12, 0.3]} c={C.blue} />
      <Cyl p={[-0.6, 2.2, 0]} r={0.12} h={0.4} c={C.pipe} />
    </group>
  );
}

export function AhuModel() {
  return (
    <group>
      <Box p={[0, 0.1, 0]} s={[4.4, 0.2, 1.6]} c={C.base} />
      <Box p={[-1.5, 0.9, 0]} s={[1.2, 1.4, 1.4]} c={C.cream} />
      <Box p={[0, 0.9, 0]} s={[1.6, 1.4, 1.4]} c={C.steel} />
      <Box p={[1.5, 0.9, 0]} s={[1.2, 1.4, 1.4]} c={C.green} />
      <Cyl p={[0, 0.9, 0.72]} r={0.45} h={0.05} c={C.steelDark} rot={[Math.PI / 2, 0, 0]} />
      <Box p={[2.4, 1.1, 0]} s={[0.6, 0.9, 1]} c={C.steelDark} />
    </group>
  );
}

export function PumpModel() {
  return (
    <group>
      <Box p={[0, 0.08, 0]} s={[2, 0.16, 0.8]} c={C.base} />
      <Cyl p={[-0.4, 0.5, 0]} r={0.3} h={0.9} c={C.green} rot={[0, 0, Math.PI / 2]} />
      <Cyl p={[0.45, 0.45, 0]} r={0.28} h={0.35} c={C.blue} rot={[0, 0, Math.PI / 2]} />
      <Cyl p={[0.45, 0.85, 0]} r={0.09} h={0.6} c={C.pipe} />
      <Cyl p={[0.95, 0.45, 0]} r={0.09} h={0.6} c={C.pipe} rot={[0, 0, Math.PI / 2]} />
    </group>
  );
}

/** Where each sensor sits on each model. */
export const PIN_SPOTS: Record<string, Record<string, V3>> = {
  CHILLER: {
    chw_supply: [-2.6, 0.9, 0.6],
    chw_return: [-2.6, 0.9, -0.6],
    comp_current: [2.2, 1.7, 0.8],
    power: [2.2, 1.2, -0.8],
    vibration: [-0.7, 1.9, 0.3],
    discharge_pressure: [0.9, 1.8, 0],
  },
  CRAC: { room_air: [-0.6, 2.1, 0.5], supply_air: [0.5, 1.7, 0.5], comp_current: [0, 1.1, 0.5], drain_pan: [0.6, 0.35, 0.7], humidity: [-0.6, 1.5, 0.5] },
  AHU: { supply_air: [2.4, 1.7, 0], return_air: [-2, 1.7, 0], filter_dp: [-1.5, 1.7, 0.7], fan_current: [0, 1.7, 0.7], airflow: [1.5, 1.7, 0.7] },
  PUMP: { flow: [1.2, 0.6, 0], discharge_pressure: [0.45, 1.2, 0], suction_pressure: [0.45, 0.8, 0.35], motor_current: [-0.4, 0.9, 0.3], vibration: [-0.4, 0.9, -0.3] },
};

export const MODELS: Record<string, () => ReactNode> = { CHILLER: ChillerModel, CRAC: CracModel, AHU: AhuModel, PUMP: PumpModel };

/** Drawn, not connected: where a real gateway would sit. */
export function Gateway({ p, label }: { p: V3; label: ReactNode }) {
  return (
    <group position={p}>
      <Box p={[0, 0.3, 0]} s={[0.6, 0.4, 0.2]} c={C.panel} />
      <Cyl p={[-0.18, 0.75, 0]} r={0.02} h={0.5} c="#1D231F" />
      <Cyl p={[0.18, 0.75, 0]} r={0.02} h={0.5} c="#1D231F" />
      {label}
    </group>
  );
}
