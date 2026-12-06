// A braking envelope estimates a safe corner-entry speed from the visible road.
export function roadFeatures(o) {
  const v = Math.max(0, o[0] * 120);
  let safe = 105;
  const distances = [5,10,20,35,55,80,115,160];
  for (let i=0; i<distances.length; i++) {
    const k = Math.max(0.0001, Math.abs(o[14 + 4*i]) / 40);
    const cornerSpeedSquared = 130 * o[15 + 4*i] / k;
    safe = Math.min(safe, Math.sqrt(cornerSpeedSquared + 2*40*Math.max(0,distances[i]-12)));
  }
  return [...o, (safe-v)/35, o[22]/40 * v*v/130, o[25]*v/80];
}
