# Survey Fly motion constraints

Survey flights connect two camera orbits. The survey map stays north-up, so the reader can
follow the site changes while the camera turns. The flight uses the published survey positions and
checked registration where available.

- **Status:** Implemented. The motion constraints apply to future Fly changes.

## Flight path contract

- An aligned departure keeps the current orbit speed and joins the common tangent selected for
  the pair of sites. Ease into a steady cruise and then onto the destination's actual orbit arc.
  Transfer camera ownership after that arc is already in motion, with its position, speed,
  turn rate and curvature carried through the handoff.
- Go and map clicks depart from the current aerial pose. The first half can translate sideways
  while yawing by the shortest signed angle. Position and heading finish their corrections at
  the midpoint. Use a turn limit of 84° per second during that first half, twice the 42°/s
  reference. Extend the regular 4.2-second flight by up to half to accommodate a large turn.
- Ease vertical velocity to zero at the orbit contacts. Scale lift to ground distance and aim
  for a 15° grade on level ground. Blend the two orbit pitches to preserve the established
  viewing angles. Ease yaw in and out as the camera leaves and enters the two orbits.
- Start a flight once the destination has drawn its first replay frame. Keep playback moving
  during preparation and through the handoff. Carry the same enabled scenery session between
  recordings with checked placement.

## Acceptance checks

- Check position, speed and acceleration at both orbit contacts, midpoint convergence, angular speed, duration,
  and proportional climb. Include departures near a half-turn away and pairs with different radii.
- Check the fullscreen map, pointer and keyboard selection, Go during the countdown, and continuous
  replay in the browser. Run the scenery harness with intercepted requests. Inspect a near and far
  leg in the dev viewer when reviewing changes to the motion model.
- Use independent survey geometry for any future obstacle avoidance. The current flight follows
  its camera path without a collision model.
