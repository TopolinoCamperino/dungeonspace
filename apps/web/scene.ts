/**
 * A picture that lives. The mask beside each drawing holds, in its three
 * channels, how near things are, where the water is and what gives light.
 */
export type Weather = "marsh" | "leaves" | "storm";

const vertex = `#version 300 es
in vec2 p; out vec2 at;
void main() { at = vec2(p.x, 1. - p.y); gl_Position = vec4(p * 2. - 1., 0, 1); }`;

const fragment = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D art, mask;
uniform vec2 size, art_size, centre, light;
uniform float time, near, weather, flash, zoom, sway, still;
uniform vec4 rings[4];

float hash(vec2 v) { return fract(sin(dot(v, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 v) {
  vec2 i = floor(v), f = fract(v); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + 1.), f.x), f.y);
}
float cloud(vec2 v) {
  return noise(v) * .55 + noise(v * 2.1 + 3.) * .3 + noise(v * 4.3) * .15;
}
// The drawing covers the frame, like background-size: cover.
vec2 cover(vec2 v) {
  float frame = size.x / size.y, drawing = art_size.x / art_size.y;
  vec2 part = frame > drawing ? vec2(1, drawing / frame) : vec2(frame / drawing, 1);
  part /= zoom;
  return v * part + (1. - part) * centre;
}
// One flake for each cell of a falling grid.
float fall(vec2 v, float cells, float speed, float seed, float width) {
  v.x += sin(v.y * 5. + time * .6 + seed) * .03;
  v.y -= time * speed;
  vec2 g = v * cells, i = floor(g), f = fract(g) - .5;
  float pick = hash(i + seed);
  vec2 o = vec2(hash(i + seed + 7.) - .5, hash(i + seed + 13.) - .5) * .7;
  float turn = time * (1. + pick * 2.) + pick * 6.3;
  vec2 q = f - o;
  q = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * q;
  float d = length(q * vec2(1., 2.2 + sin(turn * 1.7)));
  return step(.62, pick) * smoothstep(width, width * .55, d);
}
void main() {
  float ratio = size.x / size.y;
  vec2 lean = (light - .5) * vec2(-.022, -.016) * near * sway;
  vec2 uv = cover(at);
  // Two steps towards the depth found are enough for such a small lean.
  float depth = texture(mask, uv).r;
  depth = texture(mask, uv + lean * (depth - .25)).r;
  uv += lean * (depth - .25);

  // The sky drags slowly, far from anything solid.
  float sky = (1. - still) * smoothstep(.14, .0, depth);
  float wind = weather > 1.5 ? 2.2 : 1.;
  uv += sky * .010 * wind * vec2(
    cloud(uv * vec2(9, 5) + vec2(time * .05 * wind, 0)) - .5,
    cloud(uv * vec2(8, 6) - vec2(time * .04 * wind, 4.)) - .5);
  // Branches and grass breathe.
  float leaf = (1. - still) * smoothstep(.55, .75, depth) * (1. - smoothstep(.0, .7, uv.y));
  uv.x += leaf * .0022 * sin(time * 1.3 + uv.x * 40.);

  float water = (1. - still) * texture(mask, uv).g;
  float glint = 0.;
  if (water > .02) {
    float wave = sin(uv.y * 340. + time * 1.8 + noise(uv * 30. + time * .4) * 6.);
    uv.x += water * wave * .0016;
    for (int i = 0; i < 4; i++) {
      vec2 v = (at - rings[i].xy) * vec2(ratio, 2.6);
      float d = length(v), age = rings[i].z;
      float ring = sin((d - age * .34) * 95.) * exp(-abs(d - age * .34) * 24.)
        * exp(-age * 1.1) * rings[i].w;
      uv += water * ring * vec2(.006, .012);
      glint += water * ring * .22;
    }
  }
  vec3 c = texture(art, uv).rgb;
  float glow = texture(mask, uv).b;

  float flicker = .86 + .22 * noise(vec2(time * 2.6, floor(uv.x * 9.)));
  // The lantern in the visitor's hand reaches near things first.
  float d = distance(at * vec2(ratio, 1), light * vec2(ratio, 1));
  float hand = exp(-d * d * 5.5) * near;
  float lit = mix(.58, .92, still) + hand * (.45 + depth * .75);
  c *= mix(lit, 1.02, glow * .85);
  c += c * vec3(1.1, .62, .18) * hand * (.35 + depth * .5);
  c += vec3(1., .62, .2) * glow * (flicker - .74) * .75;
  c += glint * vec3(.8, .7, .9);

  // Mist hangs low and between one plane and the next.
  float low = smoothstep(.28, .72, at.y) * (1. - smoothstep(.86, 1.1, at.y));
  float mist = cloud(vec2(at.x * ratio * 2.2 - time * .045, at.y * 4.5 + sin(time * .1)));
  mist = smoothstep(.42, .86, mist) * low * (1. - depth * .7);
  c = mix(c, vec3(.50, .43, .62) * (.62 + hand * .6), mist * (weather < 1.5 ? .5 : .3));

  vec2 v = at * vec2(ratio, 1);
  if (weather < .5) {
    // Fireflies over the marsh.
    for (int i = 0; i < 9; i++) {
      float n = float(i);
      vec2 o = vec2(hash(vec2(n, 1)) * ratio, .5 + hash(vec2(n, 2)) * .42);
      o += vec2(sin(time * .31 + n * 2.), cos(time * .43 + n)) * vec2(.09, .05);
      c += vec3(1., .72, .28) * .0000135 / (pow(length(v - o), 2.) + .00002)
        * smoothstep(.2, 1., sin(time * (.6 + hash(vec2(n, 3))) + n * 4.));
    }
  } else if (weather < 1.5) {
    float l = fall(v, 5., .045, 1., .10) + fall(v, 8., .032, 5., .11) * .6;
    c = mix(c, vec3(.80, .56, .2) * (.55 + hand * .8), min(l, 1.) * .9);
  } else {
    vec2 r = vec2(v.x + v.y * .16, v.y) * vec2(95., 3.2);
    r.y -= time * 4.6 + hash(vec2(floor(r.x), 3.)) * 9.;
    float drop = step(.82, hash(floor(r))) * smoothstep(.0, .5, fract(r.y)) *
      smoothstep(.5, .2, abs(fract(r.x) - .5));
    c += vec3(.62, .56, .78) * drop * (.07 + hand * .16);
    c += (c * 1.6 + .08) * flash * (1.2 - depth);
  }
  colour = vec4(c, 1);
}`;

export type Living = {
  resize(width: number, height: number): void;
  draw(time: number, pointer: { x: number; y: number }, near: number): void;
  ripple(x: number, y: number, time: number): void;
  zoom(amount: number): void;
  dispose(): void;
};

function picture(address: string) {
  const image = new Image();
  image.src = address;
  return image.decode().then(() => image);
}

export async function createScene(
  gl: WebGL2RenderingContext,
  art: string,
  mask: string,
  weather: Weather,
  centre: [number, number],
  flat = false,
  still = false,
): Promise<Living> {
  const images = await Promise.all([picture(art), picture(mask)]);
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS))
    throw new Error(gl.getProgramInfoLog(program) ?? "Shader");
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([0, 0, 2, 0, 0, 2]),
    gl.STATIC_DRAW,
  );
  const corner = gl.getAttribLocation(program, "p");
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  images.forEach((image, unit) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    for (const [name, value] of [
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
    ])
      gl.texParameteri(gl.TEXTURE_2D, name, value);
  });
  const at = (name: string) => gl.getUniformLocation(program, name);
  const place = {
    size: at("size"),
    light: at("light"),
    time: at("time"),
    near: at("near"),
    flash: at("flash"),
    zoom: at("zoom"),
    rings: at("rings"),
  };
  gl.uniform1i(at("mask"), 1);
  gl.uniform2f(at("art_size"), images[0].width, images[0].height);
  gl.uniform2f(at("centre"), ...centre);
  gl.uniform1f(at("weather"), ["marsh", "leaves", "storm"].indexOf(weather));
  gl.uniform1f(place.zoom, 1);
  gl.uniform1f(at("sway"), flat || still ? 0 : 1);
  gl.uniform1f(at("still"), still ? 1 : 0);
  const rings = Array.from({ length: 4 }, () => ({ x: 0, y: 0, born: -99 }));
  let next = 0,
    bolt = -99;
  return {
    resize(width, height) {
      gl.canvas.width = Math.max(1, Math.round(width));
      gl.canvas.height = Math.max(1, Math.round(height));
      gl.viewport(0, 0, gl.canvas.width, gl.canvas.height);
      gl.uniform2f(place.size, gl.canvas.width, gl.canvas.height);
    },
    draw(time, pointer, near) {
      gl.uniform1f(place.time, time);
      gl.uniform1f(place.near, near);
      gl.uniform2f(place.light, pointer.x, pointer.y);
      gl.uniform4fv(
        place.rings,
        rings.flatMap((r) => [r.x, r.y, time - r.born, 1]),
      );
      const age = time - bolt;
      gl.uniform1f(
        place.flash,
        age < 1.2 ? Math.exp(-age * 5) * (0.75 + 0.25 * Math.sin(age * 70)) : 0,
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    ripple(x, y, time) {
      rings[next] = { x, y, born: time };
      next = (next + 1) % rings.length;
      // Over the tower the storm answers.
      if (weather === "storm" && time - bolt > 1.4) bolt = time;
    },
    zoom(amount) {
      gl.uniform1f(place.zoom, amount);
    },
    dispose() {
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
}
