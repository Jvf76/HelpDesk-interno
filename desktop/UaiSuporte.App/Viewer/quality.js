// Transport-independent policy shared by the embedded viewer and future web viewer.
// Uses the existing Mesh desktop JPEG/scale/frame-interval command, not a new codec.
(function (root) {
  // From low bandwidth to native resolution. Step back up after sustained recovery.
  const profiles = [
    { label: 'Economia', jpeg: 42, scale: 640, interval: 80 },
    { label: 'Fluidez', jpeg: 60, scale: 768, interval: 33 },
    { label: 'Equilibrada', jpeg: 72, scale: 1024, interval: 33 },
    { label: 'Nitidez', jpeg: 88, scale: 1024, interval: 33 },
  ];
  function create({ apply, now = () => performance.now() }) {
    let current = profiles.length - 1, measuredAt = null, rtt = null;
    let bestRtt = Infinity;
    let poor = 0, good = 0, lastChange = -Infinity;
    function change(index) {
      if (current === index) return;
      current = index; lastChange = now(); poor = good = 0;
      apply(profiles[index]);
    }
    return {
      get profile() { return profiles[current]; },
      sample(value, bufferedBytes = 0, pendingTiles = 0) {
        if (!Number.isFinite(value) || value < 0 || value > 60000) return;
        rtt = Math.round(value); measuredAt = now();
        bestRtt = Math.min(bestRtt, rtt);
        const latencyRise = rtt - bestRtt;
        const slowNetwork = latencyRise >= Math.max(100, bestRtt * 0.5);
        const congested = slowNetwork || bufferedBytes >= 65536 || pendingTiles >= 8;
        poor = congested ? poor + 1 : 0;
        good = !congested && latencyRise < 60 && bufferedBytes < 8192 && pendingTiles < 2 ? good + 1 : 0;
        if (now() - lastChange < 20000) return;
        if (poor >= 2) {
          // Reduce pixels immediately if decoding, rather than network capacity, is limiting.
          const next = pendingTiles >= 8 ? Math.min(current - 1, 1) : current - 1;
          change(Math.max(0, next));
        }
        else if (good >= 3) change(Math.min(profiles.length - 1, current + 1));
      },
      status() {
        const fresh = measuredAt !== null && now() - measuredAt < 25000;
        return `RTT do transporte: ${fresh ? rtt + ' ms' : 'sem medição recente'} • Qualidade: ${profiles[current].label} (automática)`;
      },
    };
  }
  root.UaiQuality = Object.freeze({ create });
})(globalThis);
