/* Things that come back from film to film, so they are always the same. */
window.SETS = (() => {
  /* the snowman wears a cup, upside down, on his hat */
  const wearCup = (W, man) => { const t = W.trophy('#8b2be2', .95); t.rotation.set(Math.PI, 0, .14); t.position.set(-.06, 2.62, -.05); man.parts.head.add(t); return t };
  return { wearCup } })();
