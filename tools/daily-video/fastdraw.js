/* Runs in the page before the game. Lets a video script work out a game step without drawing it (window.__blind = true):
   only what would go straight to the picture is skipped; shadows, reflections and marble pictures (drawn off screen) still are.
   window.__step(seconds) moves the game on, in the steps of at most 1/30 s it needs, and draws only the last one: that is the
   frame being filmed. Drawing every step and throwing all but one away used to double the time a sped-up video took.
   __DM_DET = 1: phone detail (the picture is phone sized), which draws far faster than desktop detail and looks the same here. */
module.exports = () => {
  window.__DM_DET = 1;
  const G0 = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (t, ...a) {
    const g = G0.call(this, t, ...a); if (!g || !/webgl/.test(t) || g.__fd) return g; g.__fd = 1; let off = null;
    const bind = g.bindFramebuffer; g.bindFramebuffer = function (target, fb) { if (target !== g.READ_FRAMEBUFFER) off = fb; return bind.call(g, target, fb) };
    for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear']) { const o = g[k]; if (o) g[k] = function (...x) { if (off || !window.__blind) return o.apply(g, x) } }
    return g };
  window.__step = s => { let r = s * 1000; const b = window.__blind; while (r > 33.34) { window.__blind = b || r - 33.333 > 0.01; window.__adv(33.333); r -= 33.333 } window.__blind = b; if (r > 0.01) window.__adv(r) };
};
