"use client";
import { Html, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { Vector3 } from "three";
import { fmtValue, SensorDto } from "@/lib/pulse";
import { Gateway, MODELS, PIN_SPOTS } from "./Models";

type OrbitImpl = { target: Vector3; update: () => void };

const LEVEL_BG: Record<string, string> = { CRITICAL: "var(--crit)", WARNING: "var(--warn)", NORMAL: "var(--ok)" };

/** Moves the camera target smoothly to the chosen sensor. */
function Focus({ target, controls }: { target: [number, number, number] | null; controls: React.RefObject<OrbitImpl | null> }) {
  const want = useRef(new Vector3(0, 0.8, 0));
  const { camera } = useThree();
  useEffect(() => {
    want.current.set(...(target ?? [0, 0.8, 0]));
  }, [target]);
  useFrame(() => {
    const c = controls.current;
    if (!c) return;
    c.target.lerp(want.current, 0.08);
    if (target) camera.position.lerp(new Vector3(target[0] + 2.2, target[1] + 1.4, target[2] + 3), 0.04);
    c.update();
  });
  return null;
}

export default function LabCanvas({
  type,
  sensors,
  selected,
  onSelect,
  names,
  gatewayLabel,
}: {
  type: string;
  sensors: SensorDto[];
  selected: string | null;
  onSelect: (signal: string) => void;
  names: (s: SensorDto) => string;
  gatewayLabel: string;
}) {
  const Model = MODELS[type];
  const spots = PIN_SPOTS[type] ?? {};
  const controls = useRef<OrbitImpl | null>(null);
  const target = selected ? (spots[selected] ?? null) : null;
  // Labels go to a layer React never renders into. drei's default target is the canvas
  // wrapper React owns, which threw removeChild when the canvas unmounted.
  const pins = useRef<HTMLDivElement>(null!);
  return (
    <div className="lab-canvas">
    <Canvas shadows dpr={[1, 2]} camera={{ position: [5, 3.6, 6], fov: 40 }} style={{ touchAction: "none" }} aria-hidden="true">
      <color attach="background" args={["#E6E9E1"]} />
      <hemisphereLight args={["#ffffff", "#B8C3A9", 0.9]} />
      <directionalLight position={[6, 8, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshStandardMaterial color="#DCE0D5" />
      </mesh>
      {Model && <Model />}
      <Gateway
        p={[3.6, 0, -1.8]}
        label={
          <Html position={[0, 1.15, 0]} center distanceFactor={9} zIndexRange={[5, 0]} portal={pins}>
            <span className="tag" style={{ whiteSpace: "nowrap" }}>
              {gatewayLabel}
            </span>
          </Html>
        }
      />
      {sensors.map((s) => {
        const p = spots[s.signal];
        if (!p) return null;
        const on = s.signal === selected;
        return (
          <Html key={s.id} position={p} center distanceFactor={8} zIndexRange={[10, 0]} portal={pins}>
            <button
              type="button"
              className={`lab-pin${on ? " on" : ""}`}
              style={{ ["--c" as string]: s.level ? LEVEL_BG[s.level] : "var(--muted)" }}
              onClick={() => onSelect(s.signal)}
              data-testid={`pin-${s.signal}`}
              aria-pressed={on}
            >
              <i />
              <span dir="ltr">
                {fmtValue(s.value, s.decimals)} {s.unit}
              </span>
              <em>{names(s)}</em>
            </button>
          </Html>
        );
      })}
      <OrbitControls ref={controls as never} enablePan={false} minDistance={2.5} maxDistance={14} maxPolarAngle={Math.PI / 2.1} />
      <Focus target={target} controls={controls} />
    </Canvas>
      <div ref={pins} className="lab-pins" />
    </div>
  );
}
