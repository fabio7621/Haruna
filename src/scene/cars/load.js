import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

export class ModelLoadError extends Error {
  constructor(car, cause) {
    super("Failed to load " + car, { cause });
    this.car = car;
  }
}

function decode(data) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(data);
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

// Share the in-flight parse between course previews, races and both EVOs.
function embeddedModel(id, car) {
  let asset;
  async function parse() {
    const bytes = decode(document.getElementById(id).textContent.trim());
    const gltf = await new GLTFLoader().parseAsync(bytes.buffer, "");
    gltf.scene.animations = gltf.animations;
    return gltf.scene;
  }
  return () => asset ??= parse().catch(cause => {
    asset = undefined;
    throw new ModelLoadError(car, cause);
  });
}

const trueno = embeddedModel("pre10", "AE86");
const evolution = embeddedModel("evo", "EVO IV");

export async function loadCars(ae86, battle = false) {
  const [player, rival] = await Promise.all([
    ae86 ? trueno() : evolution(),
    battle ? evolution() : null,
  ]);
  return { player, rival };
}
