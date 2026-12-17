// Cancel a drag permanently even if the pointer returns to its starting point.
export function trackTap(limit=5) {
  let start;
  const cancel=()=>{start=null;};
  function move(e) {
    if(start && (e.pointerId!==start.pointerId ||
      Math.hypot(e.clientX-start.clientX,e.clientY-start.clientY)>limit)) cancel();
  }
  return {
    start(e) { start=e.isPrimary && e.button===0 ? e : null; },
    move, cancel,
    end(e) {
      move(e);
      const tapped=!!start;
      cancel();
      return tapped;
    }
  };
}
