export const vertexShader = `
    attribute vec2 a_position;
    varying vec2 v_uv;

    void main() {
        gl_Position = vec4(a_position, 0.0, 1.0);
        v_uv = (a_position + 1.0) * 0.5;
    }
`;

export const fragmentShader = `
    #ifdef GL_FRAGMENT_PRECISION_HIGH
        precision highp float;
    #else
        precision mediump float;
    #endif

    uniform sampler2D u_texture;
    uniform vec2 u_resolution;
    uniform float u_dpr;
    uniform float u_size;
    uniform float u_progress;
    uniform int u_effect;
    uniform vec3 u_foreground;
    uniform vec3 u_background;

    varying vec2 v_uv;

    float luminance(vec3 color) {
        return dot(color, vec3(0.2126, 0.7152, 0.0722));
    }

    float bayer2(vec2 p) {
        return 2.0 * p.x + 3.0 * p.y - 4.0 * p.x * p.y;
    }

    float bayer4(vec2 cell) {
        vec2 low = mod(cell, 2.0);
        vec2 high = mod(floor(cell / 2.0), 2.0);
        return (4.0 * bayer2(low) + bayer2(high) + 0.5) / 16.0;
    }

void main() {
  vec4 source = texture2D(u_texture, v_uv);

  if (u_progress >= 1.0) {
    gl_FragColor = source;
    return;
  }

  vec2 pixel = vec2(
    gl_FragCoord.x / u_dpr,
    u_resolution.y - gl_FragCoord.y / u_dpr
  );
  vec2 cell = floor(pixel / u_size);
  vec2 center = (cell + 0.5) * u_size;
  vec2 centerUv = vec2(
    center.x / u_resolution.x,
    1.0 - center.y / u_resolution.y
  );
  centerUv = clamp(centerUv, vec2(0.0), vec2(1.0));

  vec3 centerColor = texture2D(u_texture, centerUv).rgb;
  float centerLuminance = luminance(centerColor);
  vec3 stylized;

  if (u_effect == 0) {
    float radius = 0.5 * u_size * sqrt(1.0 - centerLuminance);
    float distanceFromCenter = distance(pixel, center);
    float antialias = 1.0 / u_dpr;
    float dotMask = 1.0 - smoothstep(
      radius - antialias,
      radius + antialias,
      distanceFromCenter
    );
    stylized = mix(u_background, u_foreground, dotMask);
  } else {
    float threshold = bayer4(cell);
    stylized = centerLuminance < threshold
      ? u_foreground
      : u_background;
  }

  if (u_progress <= 0.0) {
    gl_FragColor = vec4(stylized, source.a);
    return;
  }

  if (u_effect == 1) {
    float threshold = bayer4(cell);
    float reveal = smoothstep(
      threshold - 0.04,
      threshold + 0.04,
      u_progress
    );
    gl_FragColor = vec4(mix(stylized, source.rgb, reveal), source.a);
    return;
  }

  gl_FragColor = vec4(mix(stylized, source.rgb, u_progress), source.a);
}
`;
