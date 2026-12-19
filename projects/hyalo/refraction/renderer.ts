/** One WebGL context shared by all surfaces; each surface receives a 2D copy. */
export interface RefractionTarget {
  readonly canvas: HTMLCanvasElement;
  readonly src: string;
  readonly strength: () => number;
}
interface Source {
  readonly image: HTMLImageElement;
  readonly surfaces: Set<Surface>;
  texture: WebGLTexture | null;
}
interface Surface {
  readonly target: RefractionTarget;
  readonly source: Source;
  rendered?: {
    readonly width: number;
    readonly height: number;
    readonly aspect: number;
    readonly strength: number;
  };
}
export class RefractionRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGLRenderingContext;
  private readonly program: WebGLProgram;
  private readonly buffer: WebGLBuffer | null;
  private readonly uniforms: Record<string, WebGLUniformLocation | null>;
  private readonly sources = new Map<string, Source>();
  private readonly surfaces = new Map<HTMLCanvasElement, Surface>();
  private readonly pending = new Set<Surface>();
  private frame = 0;
  private lost = false;
  private destroyed = false;
  private readonly onLost = (event: Event): void => {
    event.preventDefault();
    this.lost = true;
    this.stop();
    this.pending.clear();
    for (const surface of this.surfaces.values()) this.showFallback(surface);
  };

  constructor(private readonly document: Document) {
    this.canvas = document.createElement('canvas');
    const gl = this.canvas.getContext('webgl', { alpha: true, premultipliedAlpha: false });
    if (!gl) throw new Error('WebGL unavailable');
    this.gl = gl;
    let vertex: WebGLShader | undefined;
    let fragment: WebGLShader | undefined;
    let program: WebGLProgram | null = null;
    let buffer: WebGLBuffer | null = null;
    try {
      vertex = this.shader(
        gl.VERTEX_SHADER,
        'attribute vec2 p; varying vec2 uv; void main(){ uv=(p+1.0)*0.5; gl_Position=vec4(p,0.0,1.0); }',
      );
      fragment = this.shader(
        gl.FRAGMENT_SHADER,
        `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D image;
      uniform float strength;
      uniform float aspect;
      uniform float imageAspect;
      void main(){
        vec2 q=uv;
        float edge=pow(abs(q.x-0.5)*2.0,8.0)+pow(abs(q.y-0.5)*2.0,8.0);
        q+=(q-0.5)*edge*strength;
        if(aspect>imageAspect) q.y=(q.y-0.5)*imageAspect/aspect+0.5;
        else q.x=(q.x-0.5)*aspect/imageAspect+0.5;
        vec4 color=texture2D(image,clamp(q,0.001,0.999));
        gl_FragColor=vec4(color.rgb+edge*0.07,color.a);
      }`,
      );
      program = gl.createProgram();
      if (!program) throw new Error('WebGL program unavailable');
      this.program = program;
      gl.attachShader(program, vertex);
      gl.attachShader(program, fragment);
      gl.linkProgram(program);

      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('WebGL link failed');
      gl.useProgram(program);
      buffer = gl.createBuffer();
      if (!buffer) throw new Error('WebGL buffer unavailable');
      this.buffer = buffer;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
        gl.STATIC_DRAW,
      );
      const position = gl.getAttribLocation(program, 'p');
      gl.enableVertexAttribArray(position);
      gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
      this.uniforms = Object.fromEntries(
        ['image', 'strength', 'aspect', 'imageAspect'].map((name) => [
          name,
          gl.getUniformLocation(this.program, name),
        ]),
      );
      this.canvas.addEventListener('webglcontextlost', this.onLost);
      // Existing surfaces retain CSS fallback; the service can replace this renderer later.
    } catch (error) {
      if (buffer) gl.deleteBuffer(buffer);
      if (program) gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      throw error;
    } finally {
      if (vertex) gl.deleteShader(vertex);
      if (fragment) gl.deleteShader(fragment);
    }
  }
  get available(): boolean {
    return !this.lost;
  }
  private shader(kind: number, source: string): WebGLShader {
    const shader = this.gl.createShader(kind);
    if (!shader) throw new Error('WebGL shader unavailable');
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      this.gl.deleteShader(shader);
      throw new Error('WebGL compilation failed');
    }
    return shader;
  }
  register(target: RefractionTarget): () => void {
    if (!this.available) return () => undefined;
    const existing = this.surfaces.get(target.canvas);
    // Retain a shared source even if this call is replacing its last surface.
    const retained = this.sources.get(target.src);
    const source = retained ?? this.createSource(target.src);
    const surface: Surface = { target, source };
    source.surfaces.add(surface);
    if (existing) this.removeSurface(existing);
    this.surfaces.set(target.canvas, surface);
    if (!retained) source.image.src = target.src;
    if (source.texture) this.draw(target.canvas);
    return () => this.removeSurface(surface);
  }

  private createSource(src: string): Source {
    const image = this.document.createElement('img');
    image.crossOrigin = 'anonymous';
    const source: Source = { image, texture: null, surfaces: new Set() };
    this.sources.set(src, source);
    image.onload = (): void => {
      if (this.lost || this.sources.get(src) !== source || source.texture) return;
      image.onload = null;
      const gl = this.gl;
      const texture = gl.createTexture();
      if (!texture) return;
      try {
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        if (gl.getError() !== gl.NO_ERROR) throw new Error('WebGL texture upload failed');
        source.texture = texture;
      } catch {
        gl.deleteTexture(texture);
        return;
      }
      for (const surface of source.surfaces) this.pending.add(surface);
      this.schedule();
    };
    return source;
  }

  private removeSurface(surface: Surface): void {
    const { target, source } = surface;
    if (this.surfaces.get(target.canvas) !== surface) return;
    this.surfaces.delete(target.canvas);
    this.pending.delete(surface);
    source.surfaces.delete(surface);
    this.showFallback(surface);
    if (!source.surfaces.size) {
      source.image.onload = null;
      if (source.texture) this.gl.deleteTexture(source.texture);
      this.sources.delete(target.src);
    }
    if (!this.pending.size) this.stop();
  }

  /** Render only on load, resize or an input change. Refraction itself is stationary. */
  draw(target?: HTMLCanvasElement): void {
    if (this.lost) return;
    if (target) {
      const surface = this.surfaces.get(target);
      if (surface?.source.texture) this.pending.add(surface);
    } else {
      for (const surface of this.surfaces.values()) {
        if (surface.source.texture) this.pending.add(surface);
      }
    }
    this.schedule();
  }

  private schedule(): void {
    if (this.frame || !this.pending.size || this.lost) return;
    this.frame =
      this.document.defaultView?.requestAnimationFrame(() => {
        this.frame = 0;
        // Batch reads before the shared canvas/visible canvas writes.
        const dirty = [...this.pending];
        this.pending.clear();
        const measured = dirty
          .filter(({ target }) => target.canvas.isConnected)
          .map((surface) => ({ surface, rect: surface.target.canvas.getBoundingClientRect() }));
        for (const { surface, rect } of measured) this.render(surface, rect);
      }) ?? 0;
  }

  private render(surface: Surface, rect: DOMRect): void {
    const { canvas } = surface.target;
    const { image, texture } = surface.source;
    if (!texture || rect.width <= 0 || rect.height <= 0) return;
    const dpr = Math.min(this.document.defaultView?.devicePixelRatio ?? 1, 2);
    const width = Math.max(1, Math.min(2048, Math.round(rect.width * dpr)));
    const height = Math.max(1, Math.min(2048, Math.round(rect.height * dpr)));
    const aspect = Math.round((rect.width / rect.height) * 10_000) / 10_000;
    const configuredStrength = surface.target.strength();
    const strength = Number.isFinite(configuredStrength)
      ? Math.max(0, Math.min(1, configuredStrength))
      : 0;
    const last = surface.rendered;
    if (
      last?.width === width &&
      last.height === height &&
      last.aspect === aspect &&
      last.strength === strength &&
      canvas.width === width &&
      canvas.height === height
    )
      return;

    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      this.showFallback(surface);
      return;
    }

    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
    const gl = this.gl;
    gl.viewport(0, 0, width, height);
    gl.useProgram(this.program);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(this.uniforms['image'] ?? null, 0);
    gl.uniform1f(this.uniforms['strength'] ?? null, strength);
    gl.uniform1f(this.uniforms['aspect'] ?? null, aspect);
    gl.uniform1f(this.uniforms['imageAspect'] ?? null, image.naturalWidth / image.naturalHeight);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    try {
      // Replace the previous frame, including transparent pixels.
      context.globalCompositeOperation = 'copy';
      context.drawImage(this.canvas, 0, 0);
      surface.rendered = { width, height, aspect, strength };
      canvas.setAttribute('data-rendered', '');
    } catch {
      this.showFallback(surface);
    }
  }

  private showFallback(surface: Surface): void {
    surface.rendered = undefined;
    surface.target.canvas.width = 0;
    surface.target.canvas.removeAttribute('data-rendered');
  }

  private stop(): void {
    this.document.defaultView?.cancelAnimationFrame(this.frame);
    this.frame = 0;
  }
  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.lost = true;
    this.stop();
    this.pending.clear();
    for (const surface of this.surfaces.values()) this.showFallback(surface);
    for (const source of this.sources.values()) {
      source.image.onload = null;
      if (source.texture) this.gl.deleteTexture(source.texture);
    }
    this.surfaces.clear();
    this.sources.clear();
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.gl.deleteBuffer(this.buffer);
    this.gl.deleteProgram(this.program);
    this.gl.getExtension('WEBGL_lose_context')?.loseContext();
  }
}
