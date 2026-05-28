// ─── Portal Animation ──────────────────────────────────────────────────────

(function () {
  const canvas = document.getElementById('portalCanvas');
  const ctx = canvas.getContext('2d');
  let W, H, animId;
  let mouse = { x: -9999, y: -9999 };

  // ── Resize ──────────────────────────────────────────────────────────────
  function resize() {
    W = canvas.width  = window.innerWidth;
    H = canvas.height = window.innerHeight;
  }
  window.addEventListener('resize', resize);
  resize();

  // ── Mouse tracking ───────────────────────────────────────────────────────
  document.getElementById('portal').addEventListener('mousemove', e => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
  });
  document.getElementById('portal').addEventListener('mouseleave', () => {
    mouse.x = -9999;
    mouse.y = -9999;
  });

  // ── Particles ────────────────────────────────────────────────────────────
  const COUNT    = 90;
  const MAX_DIST = 140;
  const particles = [];

  function randBetween(a, b) { return a + Math.random() * (b - a); }

  class Particle {
    constructor() { this.reset(true); }

    reset(initial) {
      this.x  = randBetween(0, W);
      this.y  = initial ? randBetween(0, H) : randBetween(-20, H + 20);
      this.vx = randBetween(-0.25, 0.25);
      this.vy = randBetween(-0.4, -0.1);
      this.r  = randBetween(1.2, 2.8);
      // Each particle picks a hue from the indigo-violet palette
      const hue = randBetween(220, 280);
      this.color = `hsl(${hue},70%,65%)`;
      this.alpha = randBetween(0.3, 0.85);
    }

    update() {
      // Mouse repulsion
      const dx = this.x - mouse.x;
      const dy = this.y - mouse.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 100) {
        const force = (100 - dist) / 100;
        this.vx += (dx / dist) * force * 0.6;
        this.vy += (dy / dist) * force * 0.6;
      }

      // Damping
      this.vx *= 0.98;
      this.vy *= 0.98;

      // Ensure baseline upward drift
      if (this.vy > -0.08) this.vy -= 0.005;

      this.x += this.vx;
      this.y += this.vy;

      if (this.y < -20) this.reset(false);
      if (this.x < -20) this.x = W + 10;
      if (this.x > W + 20) this.x = -10;
    }

    draw() {
      ctx.save();
      ctx.globalAlpha = this.alpha;
      ctx.beginPath();
      ctx.arc(this.x, this.y, this.r, 0, Math.PI * 2);
      ctx.fillStyle = this.color;
      ctx.shadowBlur  = 8;
      ctx.shadowColor = this.color;
      ctx.fill();
      ctx.restore();
    }
  }

  for (let i = 0; i < COUNT; i++) particles.push(new Particle());

  // ── Connection lines ─────────────────────────────────────────────────────
  function drawLines() {
    for (let i = 0; i < particles.length; i++) {
      for (let j = i + 1; j < particles.length; j++) {
        const a = particles[i], b = particles[j];
        const dx = a.x - b.x, dy = a.y - b.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist > MAX_DIST) continue;

        const alpha = (1 - dist / MAX_DIST) * 0.18;
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#818CF8';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ── Radial glow in center ────────────────────────────────────────────────
  function drawGlow() {
    const cx = W / 2, cy = H / 2;
    const r  = Math.min(W, H) * 0.42;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0,   'rgba(99,102,241,0.13)');
    grad.addColorStop(0.5, 'rgba(99,102,241,0.04)');
    grad.addColorStop(1,   'rgba(0,0,0,0)');
    ctx.save();
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // ── Scanlines subtle ────────────────────────────────────────────────────
  let scanOffset = 0;
  function drawScanlines() {
    scanOffset = (scanOffset + 0.4) % 4;
    ctx.save();
    ctx.globalAlpha = 0.025;
    ctx.fillStyle = '#000';
    for (let y = scanOffset; y < H; y += 4) {
      ctx.fillRect(0, y, W, 1);
    }
    ctx.restore();
  }

  // ── Main loop ────────────────────────────────────────────────────────────
  function loop() {
    ctx.clearRect(0, 0, W, H);
    drawGlow();
    drawLines();
    particles.forEach(p => { p.update(); p.draw(); });
    drawScanlines();
    animId = requestAnimationFrame(loop);
  }

  loop();

  // ── Enter launcher ───────────────────────────────────────────────────────
  window.enterLauncher = function () {
    const portal    = document.getElementById('portal');
    const launcher  = document.getElementById('launcherContainer');
    const btn       = document.getElementById('portalBtn');

    btn.disabled = true;
    btn.classList.add('portal-btn--clicked');

    // Brief pause then transition
    setTimeout(() => {
      portal.classList.add('portal--exit');

      setTimeout(() => {
        portal.style.display = 'none';
        cancelAnimationFrame(animId);

        launcher.style.opacity    = '1';
        launcher.style.pointerEvents = 'all';
        launcher.style.animation  = 'launcherEnter 0.5s cubic-bezier(0.22,1,0.36,1) both';
      }, 600);
    }, 150);
  };
})();
