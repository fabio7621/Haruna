import * as T from "three";

export const phong = (color, specular = 0x263046, shininess = 45) =>
  new T.MeshPhongMaterial({ color, specular, shininess, side: T.DoubleSide });

// A smoked front film softens the sky reflection as well as the view into the cabin.
export function windowGlass(source, sky, weather, gloss, windscreen) {
  const glass = enamel(
    windscreen ? 0x0e1720 : source.color, sky, windscreen ? 0.19 : gloss, "glass", weather,
  );
  glass.name = source.name;
  glass.opacity = windscreen ? 0.6 : source.opacity;
  // Higher alpha would otherwise make the moon's highlight brighter.
  if (windscreen) glass.specular.multiplyScalar(0.42);
  glass.transparent = glass.forceSinglePass = true;
  glass.depthWrite = false;
  return glass;
}

// Keep the valley in the clear coat, with a narrow moving horizon highlight.
export function enamel(color, sky, amount, finish = "metal", weather) {
  const glass = finish === "glass";
  const m = phong(color, glass ? 0x405271 : 0x7a8eae, glass ? 98 : 63);
  m.onBeforeCompile = (shader) => {
    shader.uniforms.valley = { value: sky };
    shader.uniforms.overcast = weather?.clouds ?? { value: sky };
    shader.uniforms.gloss = { value: amount };
    shader.uniforms.rainOnCar = weather?.wet ?? { value: 0 };
    shader.uniforms.beads = weather?.water ?? { value: null };
    // The EVO faces +Z. Shade the sills, trunk lip and deck under the wing
    // without a dynamic shadow pass.
    const shade =
      finish === "paint"
        ? `
      shade = .58 + .42 * smoothstep(.1, .49, position.y);
      float deck = smoothstep(1.48, 1.85, -position.z) *
        (1. - smoothstep(2.04, 2.16, -position.z));
      shade *= 1. - deck * (.36 * (1. - smoothstep(.02, .08, abs(position.y - .994)))
        + .42 * (1. - smoothstep(.0, .09, abs(position.y - .668))));
    `
        : "shade = 1.;";
    shader.vertexShader =
      "varying float shade; varying vec3 localPanel, panelNormal;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nlocalPanel = position; panelNormal = normal;\n" + shade,
      );
    shader.fragmentShader =
      `uniform sampler2D valley, overcast, beads;
       uniform float gloss, rainOnCar;
       varying float shade;
       varying vec3 localPanel, panelNormal;\n` +
      shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
    vec3 sight=normalize(vViewPosition);
    vec3 r=inverseTransformDirection(reflect(-sight,normal),viewMatrix);
    float edge=pow(1.-clamp(dot(sight,normal),0.,1.),2.);
    vec2 skyUV=vec2(.58+atan(r.x,r.z)*.31831,.48+.39*r.y);
    vec3 lights=texture2D(valley,skyUV).rgb;
    if (rainOnCar > 0.) lights=mix(lights,texture2D(overcast,skyUV).rgb,.56);
    float band=abs(r.y-.14-.15*r.x);
    float strip=.42*exp(-100.*band*band)+.58*exp(-860.*band*band);
    float low=smoothstep(-.78,.1,r.y);
    outgoingLight*=.66+.34*low;
    outgoingLight+=gloss*(lights*(.58+edge)*(.4+.6*low)
      +vec3(.22,.32,.51)*edge+strip*vec3(.24,.31,.43));
    outgoingLight*=shade;
    // Use the broadest face of each panel so drops don't stretch into scratches.
    if (rainOnCar > 0.) {
      vec3 n = abs(panelNormal);
      vec2 uv = n.y > max(n.x,n.z) ? localPanel.xz :
          (n.x > n.z ? localPanel.zy : localPanel.xy);
      vec2 drop = texture2D(beads,uv*1.12).ba;
      float radius = drop.x*(1.3-.6*drop.y);
      float rim = 1.-smoothstep(.015,.12,abs(radius-.21));
      outgoingLight *= 1.-.26*(1.-smoothstep(.1,.28,radius));
      outgoingLight += vec3(.24,.41,.59)*rim*(.16+.62*edge)*drop.y;
    }
    #include <opaque_fragment>`,
      );
  };
  m.customProgramCacheKey = () =>
    finish === "paint" ? "evo-paint" : "haruna-night";
  return m;
}
