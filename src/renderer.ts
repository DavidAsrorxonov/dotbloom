import { fragmentShader, vertexShader } from "./shaders";
import type { ResolvedOptions } from "./types";

export type Effect = "halftone" | "dither";

function getWebGLContext(canvas: HTMLCanvasElement): WebGLRenderingContext {
  const context = canvas.getContext("webgl", {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: false,
  });

  if (!context) throw new Error("WebGL 1 is unavailable");
  return context;
}

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("Could not create WebGL shader");

  gl.shaderSource(shader, source);
  gl.compileShader(shader);

  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const message =
      gl.getShaderInfoLog(shader) ?? "Unknown shader compile error";
    gl.deleteShader(shader);
    throw new Error(message);
  }

  return shader;
}

export function createRenderer(
  canvas: HTMLCanvasElement,
  image: HTMLImageElement,
  options: Pick<ResolvedOptions, "size" | "foregroundRgb" | "backgroundRgb"> = {
    size: 8,
    foregroundRgb: [17 / 255, 17 / 255, 17 / 255],
    backgroundRgb: [1, 1, 1],
  },
) {
  const gl = getWebGLContext(canvas);

  let pendingVertex: WebGLShader | null = null;
  let pendingFragment: WebGLShader | null = null;
  let pendingProgram: WebGLProgram | null = null;
  let pendingBuffer: WebGLBuffer | null = null;
  let pendingTexture: WebGLTexture | null = null;

  try {
    const vertex = compileShader(gl, gl.VERTEX_SHADER, vertexShader);
    pendingVertex = vertex;
    const fragment = compileShader(gl, gl.FRAGMENT_SHADER, fragmentShader);
    pendingFragment = fragment;
    const program = gl.createProgram();

    if (!program) throw new Error("Could not create WebGL program");
    pendingProgram = program;

    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(
        gl.getProgramInfoLog(program) ?? "Unknown program link error",
      );
    }

    gl.deleteShader(vertex);
    pendingVertex = null;
    gl.deleteShader(fragment);
    pendingFragment = null;

    const position = gl.getAttribLocation(program, "a_position");
    if (position < 0) {
      throw new Error("Shader position attribute is unavailable");
    }

    function uniform(name: string): WebGLUniformLocation {
      const location = gl.getUniformLocation(program, name);
      if (!location) throw new Error(`Shader uniform ${name} is unavailable`);
      return location;
    }

    const uniforms = {
      texture: uniform("u_texture"),
      resolution: uniform("u_resolution"),
      dpr: uniform("u_dpr"),
      size: uniform("u_size"),
      progress: uniform("u_progress"),
      effect: uniform("u_effect"),
      foreground: uniform("u_foreground"),
      background: uniform("u_background"),
    };

    const buffer = gl.createBuffer();
    const texture = gl.createTexture();
    pendingBuffer = buffer;
    pendingTexture = texture;
    if (!buffer || !texture) {
      throw new Error("Could not allocate WebGL resources");
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
      gl.STATIC_DRAW,
    );

    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    const uploadError = gl.getError();
    if (uploadError !== gl.NO_ERROR) {
      throw new Error(`Image texture upload failed (WebGL error ${uploadError})`);
    }

    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(uniforms.texture, 0);

    function render(effect: Effect, progress: number) {
      const rect = canvas.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const maxViewport = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array;
      const dpr = Math.min(
        window.devicePixelRatio || 1,
        2,
        Math.sqrt(2_000_000 / (rect.width * rect.height)),
        maxViewport[0] / rect.width,
        maxViewport[1] / rect.height,
      );

      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      gl.viewport(0, 0, canvas.width, canvas.height);

      gl.useProgram(program);
      gl.uniform2f(uniforms.resolution, rect.width, rect.height);
      gl.uniform1f(uniforms.dpr, dpr);
      gl.uniform1f(uniforms.size, options.size);
      gl.uniform1f(uniforms.progress, progress);
      gl.uniform1i(uniforms.effect, effect === "halftone" ? 0 : 1);
      gl.uniform3fv(uniforms.foreground, options.foregroundRgb);
      gl.uniform3fv(uniforms.background, options.backgroundRgb);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }

    return {
      render,
      dispose() {
        gl.deleteTexture(texture);
        gl.deleteBuffer(buffer);
        gl.deleteProgram(program);
      },
    };
  } catch (error) {
    if (pendingTexture) gl.deleteTexture(pendingTexture);
    if (pendingBuffer) gl.deleteBuffer(pendingBuffer);
    if (pendingProgram) gl.deleteProgram(pendingProgram);
    if (pendingVertex) gl.deleteShader(pendingVertex);
    if (pendingFragment) gl.deleteShader(pendingFragment);
    throw error;
  }
}
