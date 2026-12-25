// The shaded ground on the map shows only inside the frame. MapLibre cannot cut a hillshade layer to a shape, so two small
// layers stand round it. The first paints the frame's paper and marks everything outside as nearer to the eye, so the
// shading fails the depth test there. The second clears the mark for the layers above.
export function groundInFrame({ ring, paper = [0.765, 0.796, 0.816], fade = 260 }) {
  let prog, buf, at, col, from = 0, to = 0, t0 = 0, map;
  const now = () => { const t = Math.min(1, (performance.now() - t0) / fade); return from + (to - from) * t; };
  const cut = {
    id: 'ground-cut', type: 'custom', renderingMode: '2d',
    onAdd(m, gl) {
      map = m; const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(prog, s); };
      prog = gl.createProgram(); sh(gl.VERTEX_SHADER, 'attribute vec2 p; void main() { gl_Position = vec4(p, 1.0, 1.0); }'); sh(gl.FRAGMENT_SHADER, 'precision mediump float; uniform vec4 c; void main() { gl_FragColor = c; }');
      gl.linkProgram(prog); at = gl.getAttribLocation(prog, 'p'); col = gl.getUniformLocation(prog, 'c'); buf = gl.createBuffer();
    },
    render(gl, matrix) {
      const a = now(); if (to > 0 || a > 0) { if (a !== to) map.triggerRepaint(); } else return;
      // Worked out here in full precision: on the graphics card the corners would shake when zoomed in.
      const M = matrix.length ? matrix : matrix.defaultProjectionData?.mainMatrix, pts = new Float32Array(ring().flatMap(([x, y]) => { const w = M[3] * x + M[7] * y + M[15]; return [(M[0] * x + M[4] * y + M[12]) / w, (M[1] * x + M[5] * y + M[13]) / w]; }));
      gl.bindVertexArray?.(null); gl.useProgram(prog); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, pts, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
      gl.disable(gl.STENCIL_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthRange(0, 1); gl.depthMask(true); gl.clearDepth(0); gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.ALWAYS);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.uniform4f(col, paper[0] * a, paper[1] * a, paper[2] * a, a);
      gl.drawArrays(gl.TRIANGLE_FAN, 0, pts.length / 2); gl.disableVertexAttribArray(at);
    },
  };
  const clear = { id: 'ground-uncut', type: 'custom', renderingMode: '2d', render(gl) { if (!to && now() <= 0) return; gl.depthMask(true); gl.clearDepth(1); gl.clear(gl.DEPTH_BUFFER_BIT); } };
  return { cut, clear, show(on) { from = now(); to = on ? 1 : 0; t0 = performance.now(); map?.triggerRepaint(); } };
}
