export const circuitRelease = {
  map: "1",
  rules: "1",
  manifest: "09f430108d4bf0339b75c287052a9a138346c8056f99b698b7d9d67f77d13f4e",
  source: "DataSF 3psu-pn9h, active centrelines, 2026-12-14",
  waypoints: {
    a: {
      node: "27609000",
      name: "10TH AVE & LAKE ST",
      x: -2552.61,
      y: 2939.5,
    },
    b: {
      node: "27612000",
      name: "11TH AVE & LAKE ST",
      x: -2646.78,
      y: 2934.48,
    },
    c: {
      node: "27613000",
      name: "12TH AVE & LAKE ST",
      x: -2741.11,
      y: 2928.96,
    },
    f: {
      node: "27607000",
      name: "10TH AVE & CALIFORNIA ST",
      x: -2540.77,
      y: 2732.87,
    },
    e: {
      node: "27610000",
      name: "11TH AVE & CALIFORNIA ST",
      x: -2634.86,
      y: 2727.55,
    },
    d: {
      node: "27611000",
      name: "12TH AVE & CALIFORNIA ST",
      x: -2729.43,
      y: 2722.2,
    },
  },
  edges: {
    "8018000f": {
      from: "27609000",
      to: "27612000",
      street: "LAKE ST",
    },
    "8018000r": {
      from: "27612000",
      to: "27609000",
      street: "LAKE ST",
    },
    "8019000f": {
      from: "27612000",
      to: "27613000",
      street: "LAKE ST",
    },
    "8019000r": {
      from: "27613000",
      to: "27612000",
      street: "LAKE ST",
    },
    "3586000f": {
      from: "27607000",
      to: "27610000",
      street: "CALIFORNIA ST",
    },
    "3586000r": {
      from: "27610000",
      to: "27607000",
      street: "CALIFORNIA ST",
    },
    "3587000f": {
      from: "27610000",
      to: "27611000",
      street: "CALIFORNIA ST",
    },
    "3587000r": {
      from: "27611000",
      to: "27610000",
      street: "CALIFORNIA ST",
    },
    "520000f": {
      from: "27613000",
      to: "27611000",
      street: "12TH AVE",
    },
    "520000r": {
      from: "27611000",
      to: "27613000",
      street: "12TH AVE",
    },
    "493000f": {
      from: "27612000",
      to: "27610000",
      street: "11TH AVE",
    },
    "493000r": {
      from: "27610000",
      to: "27612000",
      street: "11TH AVE",
    },
    "462000f": {
      from: "27609000",
      to: "27607000",
      street: "10TH AVE",
    },
    "462000r": {
      from: "27607000",
      to: "27609000",
      street: "10TH AVE",
    },
  },
  legs: {
    ab: {
      0: ["8018000f"],
    },
    ba: {
      0: ["8018000r"],
    },
    bc: {
      0: ["8019000f"],
    },
    cb: {
      0: ["8019000r"],
    },
    fe: {
      0: ["3586000f"],
    },
    ef: {
      0: ["3586000r"],
    },
    ed: {
      0: ["3587000f"],
    },
    de: {
      0: ["3587000r"],
    },
    cd: {
      0: ["520000f"],
    },
    dc: {
      0: ["520000r"],
    },
    be: {
      0: ["493000f"],
    },
    eb: {
      0: ["493000r"],
    },
    af: {
      0: ["462000f"],
    },
    fa: {
      0: ["462000r"],
    },
  },
};
