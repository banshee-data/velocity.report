// A release owns its waypoint IDs and curated directed leg alternatives forever.
// Node IDs identify connected approaches on one level. Coordinates never imply a join.
export function resolveCircuit(release, course) {
  if (course.map !== release.map || course.rules !== release.rules)
    throw new Error("Unsupported circuit release");
  const { stops, choices } = course;
  if (
    !Array.isArray(stops) ||
    stops.length < 2 ||
    stops.length > 6 ||
    new Set(stops).size !== stops.length ||
    choices.length !== stops.length
  )
    throw new Error("Select two to six different waypoints");
  return stops.map((from, index) => {
    const to = stops[(index + 1) % stops.length];
    if (
      !Object.hasOwn(release.waypoints, from) ||
      !Object.hasOwn(release.waypoints, to)
    )
      throw new Error("Unknown waypoint");
    const alternatives = release.legs[from + to];
    const selected = choices[index];
    if (!alternatives || !Object.hasOwn(alternatives, selected))
      throw new Error("Choose an available directed leg");
    const ids = alternatives[selected];
    let node = release.waypoints[from].node;
    if (!ids.length) throw new Error("Empty circuit leg");
    for (const id of ids) {
      const edge = release.edges[id];
      if (!edge || edge.from !== node)
        throw new Error("Disconnected circuit leg");
      node = edge.to;
    }
    if (node !== release.waypoints[to].node)
      throw new Error("Incomplete circuit leg");
    return { from, to, edges: [...ids], closing: index === stops.length - 1 };
  });
}

// The fragment has one ASCII byte per stop and per leg choice, including closure.
export function readCircuit(fragment, releases) {
  const match =
    /^#c=([0-9a-z])([0-9a-z])([hef])\.([0-9a-z]{2,6})\.([0-9a-z]{2,6})$/.exec(
      fragment,
    );
  if (!match || match[0] !== fragment) throw new Error("Invalid circuit link");
  const [, map, rules, vehicle, stops, choices] = match;
  const release = releases[map + rules];
  if (!release) throw new Error("Unsupported circuit release");
  const course = {
    map,
    rules,
    vehicle,
    stops: [...stops],
    choices: [...choices],
  };
  return { course, legs: resolveCircuit(release, course) };
}

export function circuitFragment(course, releases) {
  const { map, rules, vehicle, stops, choices } = course;
  const fragment =
    "#c=" +
    map +
    rules +
    vehicle +
    "." +
    stops.join("") +
    "." +
    choices.join("");
  readCircuit(fragment, releases);
  return fragment;
}
