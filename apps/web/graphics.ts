/**
 * Drawn by the processor alone, a scene would freeze the page for seconds.
 * Browsers often allow it anyway, so the name of the renderer is checked too.
 */
export function accelerated(canvas: HTMLCanvasElement) {
  const context = canvas.getContext("webgl2", {
    alpha: false,
    antialias: false,
    powerPreference: "low-power",
    failIfMajorPerformanceCaveat: true,
  });
  if (!context) return null;
  const info = context.getExtension("WEBGL_debug_renderer_info");
  const name = String(
    context.getParameter(info?.UNMASKED_RENDERER_WEBGL ?? context.RENDERER),
  );
  return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(name)
    ? null
    : context;
}

export const calm = () =>
  matchMedia("(prefers-reduced-motion: reduce)").matches;
