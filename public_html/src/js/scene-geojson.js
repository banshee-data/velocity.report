export async function readGeoJSONResponse(response) {
  if (!response.ok)
    throw new Error(`GeoJSON request failed with HTTP ${response.status}`);
  const raw = await response.arrayBuffer();
  const bytes = new Uint8Array(raw);
  let decoded = raw;
  if (bytes[0] === 0x1f && bytes[1] === 0x8b) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("This browser cannot decompress GeoJSON.");
    }
    decoded = await new Response(
      new Blob([raw]).stream().pipeThrough(new DecompressionStream("gzip")),
    ).arrayBuffer();
  }
  return JSON.parse(new TextDecoder().decode(decoded));
}
