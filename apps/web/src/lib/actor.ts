// System actors are stored in English; people's names are shown as typed.
const KEYS: Record<string, string> = {
  Detector: "Detector",
  System: "System",
  Rules: "Rules",
  "AI model": "AI",
  Supervisor: "Supervisor",
  Autopilot: "Autopilot",
  "Demo scenario": "Demo",
};

export function actorLabel(actor: string, t: (key: string) => string): string {
  const key = KEYS[actor];
  return key ? t(`actors.${key}`) : actor;
}
