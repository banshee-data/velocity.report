// Rules 1. SI units. These are simulation fits. The electric wheel-force envelope
// represents combined AWD thrust after its 7.56:1 reduction. The formula engine
// uses eight illustrative overall ratios and a rechargeable 4 MJ boost budget.
export const circuitCars = {
  e: {
    mass: 2241,
    wheelbase: 2.96,
    force: 24500,
    wheelPower: 710000,
    lateral: 1.05,
    brake: 1.15,
    dragArea: 0.51,
    downforceArea: 0,
    limit: 90,
  },
  f: {
    mass: 803,
    wheelbase: 3.6,
    lateral: 1.65,
    brake: 1.8,
    dragArea: 1.05,
    downforceArea: 3.6,
    limit: 105,
    tyreRadius: 0.36,
    efficiency: 0.94,
    ratios: [17, 14, 11.5, 9.4, 7.9, 6.8, 5.95, 5.3],
    icePower: 590000,
    boost: 120000,
  },
};

export function circuitVehicleStep(id, car, input, dt, surface) {
  const fit = circuitCars[id],
    speed = Math.abs(car.v),
    air = 0.5 * 1.225 * speed ** 2;
  const normal =
    fit.mass * 9.81 * (surface.offroad ? 0.55 : 1) + air * fit.downforceArea;
  const throttle = Math.max(-1, Math.min(1, input.throttle || 0));
  const brake = Math.max(
    input.brake || 0,
    throttle * car.v < 0 ? Math.abs(throttle) : 0,
  );
  let force,
    energy = car.energy ?? 4e6,
    gear = 1;
  if (id === "e")
    force = Math.min(fit.force, fit.wheelPower / Math.max(1, speed));
  else {
    const omega = speed / fit.tyreRadius;
    while (gear < 8 && omega * fit.ratios[gear - 1] > 1250) gear++;
    const ratio = fit.ratios[gear - 1],
      rpmRad = Math.max(400, omega * ratio);
    const motor = Math.min(fit.boost, energy / dt);
    const torque = Math.min(495, fit.icePower / rpmRad);
    force =
      ((torque + motor / rpmRad) * ratio * fit.efficiency) / fit.tyreRadius;
    if (!brake && throttle > 0)
      energy -= Math.min(energy, motor * dt * throttle);
    if (brake)
      energy = Math.min(
        4e6,
        energy + dt * Math.min(fit.boost, brake * normal * speed) * 0.75,
      );
  }
  const drive =
    throttle *
    (throttle < 0
      ? fit.mass * 2.6
      : Math.min(force, normal * (id === "e" ? 1.2 : 1.35)));
  const resistance = air * fit.dragArea + fit.mass * 0.15;
  const slope = surface.slope || 0;
  const gravityStep = ((9.81 * slope) / Math.hypot(1, slope)) * dt;
  // Counter gravity as well as existing motion so the brake can hold at rest.
  const unbrakedSpeed = car.v - gravityStep;
  const longitudinal = brake
    ? -Math.sign(unbrakedSpeed) *
      Math.min(
        brake * normal * fit.brake,
        (Math.abs(unbrakedSpeed) * fit.mass) / dt,
      )
    : drive;
  let v = unbrakedSpeed + (longitudinal / fit.mass) * dt;
  v = Math.sign(v) * Math.max(0, Math.abs(v) - (resistance * dt) / fit.mass);
  v = Math.max(-6, Math.min(fit.limit, v));
  const steering =
    (car.steering || 0) +
    (1 - Math.exp(-9 * dt)) *
      (((input.steer || 0) * 0.58) / (1 + speed / 22) - (car.steering || 0));
  const mean = (car.v + v) / 2,
    lateral =
      ((normal * fit.lateral) / fit.mass) *
      Math.sqrt(
        Math.max(
          0,
          1 - Math.min(1, Math.abs(longitudinal) / (normal * fit.brake)) ** 2,
        ),
      );
  const yaw =
    Math.sign(mean * steering) *
    Math.min(
      Math.abs((mean * Math.tan(steering)) / fit.wheelbase),
      lateral / Math.max(1, speed),
    );
  const mid = car.heading + (yaw * dt) / 2;
  return {
    x: car.x + mean * Math.cos(mid) * dt,
    y: car.y + mean * Math.sin(mid) * dt,
    heading: car.heading + yaw * dt,
    v,
    steering,
    slip: 0,
    gear,
    energy,
    lateralAcceleration: v * yaw,
  };
}
