module.exports = class {
  data() {
    return {
      permalink: "/css/scene-colours.css",
      eleventyExcludeFromCollections: true,
    };
  }

  async render() {
    const { SCENE_CSS_COLOURS } = await import("../js/scene-colours.js");
    const { SPEED_HARM_BANDS } = await import("../js/speed-harm.js");
    const tokens = Object.entries(SCENE_CSS_COLOURS).map(([name, value]) => {
      const kebab = name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
      return `  --scene-${kebab}: ${value};`;
    });
    const tiers = SPEED_HARM_BANDS.map(
      ({ key, css, fillCss }) =>
        `:is([data-speed-tone="${key}"], [data-median-tone="${key}"]) { --speed-band: ${css}; --speed-fill: ${fillCss}; }`,
    );
    return `:root {\n${tokens.join("\n")}\n}\n${tiers.join("\n")}\n`;
  }
};
