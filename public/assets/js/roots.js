(() => {
  'use strict';

  const canvas = document.querySelector('.root-field');
  const button = document.querySelector('.motion-toggle');
  if (!canvas || !button) return;
  const ctx = canvas.getContext('2d', { alpha: true, desynchronized: true });
  if (!ctx || typeof Path2D === 'undefined') return;

  const small = matchMedia('(max-width: 760px)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mask = document.createElement('canvas');
  const maskCtx = mask.getContext('2d');
  const pointer = { x: -1000, y: -1000, active: false };
  const TAU = Math.PI * 2;
  let width = 0, height = 0, ratio = 1, elapsed = 9;
  let fields = [], nextField = 0, frame = 0, last = 0, resizeTimer = 0;
  let paused = reduced.matches || Boolean(navigator.connection?.saveData);
  let seed = Math.floor(Math.random() * 0x7fffffff);
  let ink, light;

  function random() {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return (seed >>> 0) / 4294967296;
  }

  const smooth = value => {
    const t = Math.max(0, Math.min(1, value));
    return t * t * (3 - 2 * t);
  };

  function strand(points, birth, speed, depth) {
    const path = new Path2D();
    const distances = [0];
    path.moveTo(points[0].x, points[0].y);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      distances.push(distances[i - 1] + Math.hypot(b.x - a.x, b.y - a.y));
      if (i < points.length - 1) {
        const c = points[i + 1];
        path.quadraticCurveTo(b.x, b.y, (b.x + c.x) / 2, (b.y + c.y) / 2);
      } else path.lineTo(b.x, b.y);
    }
    const length = distances.at(-1);
    return { points, path, distances, birth, length, duration: length / speed,
      width: Math.max(0.45, 1.15 - depth * 0.22), tone: 0.5 + random() * 0.3,
      highlight: 0, visible: 0 };
  }

  function makeField(start) {
    const compact = small.matches;
    const limit = compact ? 42 : 82;
    const step = Math.max(7, Math.min(13, Math.min(width, height) / 58));
    const roots = [
      [-18, height * 0.18, 0.2], [width + 18, height * 0.77, Math.PI + 0.15],
      [width * 0.23, -18, Math.PI / 2 - 0.1],
      [width * 0.76, height + 18, -Math.PI / 2 - 0.15],
      [-18, height * 0.74, -0.3], [width + 18, height * 0.24, Math.PI + 0.35]
    ];
    const queue = roots.map(([x, y, angle], i) => ({
      x, y, angle, depth: 0, birth: i * 0.55, count: compact ? 61 : 88
    }));
    const lines = [];
    for (let jobIndex = 0; jobIndex < queue.length && lines.length < limit; jobIndex++) {
      const job = queue[jobIndex];
      const points = [{ x: job.x, y: job.y }];
      const phase = random() * TAU;
      let x = job.x, y = job.y, heading = job.angle;
      for (let i = 1; i < job.count; i++) {
        heading += Math.sin(i * 0.16 + phase) * 0.065 + (random() - 0.5) * 0.17;
        const distance = step * (0.85 + random() * 0.3);
        x += Math.cos(heading) * distance;
        y += Math.sin(heading) * distance;
        points.push({ x, y });
        if (i > 12 && (x < -65 || y < -65 || x > width + 65 || y > height + 65)) break;
      }
      const speed = (compact ? 30 : 43) * (0.9 + random() * 0.24);
      const line = strand(points, job.birth, speed, job.depth);
      lines.push(line);
      if (job.depth >= 3 || points.length < 15) continue;
      const branchCount = job.depth === 0 ? 3 : job.depth === 1 ? 2 : 1;
      for (let j = 0; j < branchCount; j++) {
        const fraction = (j + 0.6 + random() * 0.25) / (branchCount + 0.3);
        const at = Math.max(2, Math.min(points.length - 2, Math.floor(fraction * points.length)));
        const p = points[at], previous = points[at - 1];
        const tangent = Math.atan2(p.y - previous.y, p.x - previous.x);
        queue.push({ x: p.x, y: p.y, depth: job.depth + 1,
          angle: tangent + (j % 2 ? -1 : 1) * (0.5 + random() * 0.65),
          birth: job.birth + line.distances[at] / speed,
          count: Math.max(16, Math.floor(job.count * (0.52 + random() * 0.2))) });
      }
    }

    // Occasional grafts connect neighbouring roots into a network, rather than a tree.
    let grafts = 0;
    for (let i = 8; i < lines.length && grafts < (compact ? 5 : 10); i += 4) {
      const source = lines[i], tip = source.points.at(-1);
      let nearest = null, best = (compact ? 58 : 90) ** 2;
      for (let j = 0; j < i; j++) {
        const other = lines[j];
        for (let k = 4; k < other.points.length - 2; k += 3) {
          const point = other.points[k];
          const d = (point.x - tip.x) ** 2 + (point.y - tip.y) ** 2;
          if (d > 150 && d < best) {
            best = d;
            nearest = { point, time: other.birth + other.duration * k / other.points.length };
          }
        }
      }
      if (!nearest) continue;
      const dx = nearest.point.x - tip.x, dy = nearest.point.y - tip.y;
      const distance = Math.sqrt(best), bend = (random() - 0.5) * 25;
      const points = Array.from({ length: 10 }, (_, n) => {
        const t = n / 9, curve = Math.sin(t * Math.PI) * bend;
        return { x: tip.x + dx * t - dy / distance * curve,
          y: tip.y + dy * t + dx / distance * curve };
      });
      lines.push(strand(points, Math.max(source.birth + source.duration, nearest.time) + 1, 34, 3));
      grafts++;
    }
    const end = Math.max(...lines.map(line => line.birth + line.duration));
    return { start, lines, duration: Math.max(60, end + 12) };
  }

  function refreshMask() {
    if (!maskCtx || !width) return;
    maskCtx.setTransform(ratio, 0, 0, ratio, 0, 0);
    maskCtx.globalCompositeOperation = 'source-over';
    maskCtx.fillStyle = '#000';
    maskCtx.fillRect(0, 0, width, height);
    maskCtx.globalCompositeOperation = 'destination-out';
    for (const element of document.querySelectorAll('.identity, .contact-lines')) {
      const r = element.getBoundingClientRect();
      maskCtx.save();
      maskCtx.translate(r.x + r.width / 2, r.y + r.height / 2);
      maskCtx.scale(r.width / 2 + 20, r.height / 2 + 20);
      const gradient = maskCtx.createRadialGradient(0, 0, 0.4, 0, 0, 1.4);
      gradient.addColorStop(0, 'rgba(0,0,0,0.96)');
      gradient.addColorStop(0.65, 'rgba(0,0,0,0.86)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      maskCtx.fillStyle = gradient;
      maskCtx.fillRect(-1.4, -1.4, 2.8, 2.8);
      maskCtx.restore();
    }
    maskCtx.globalCompositeOperation = 'source-over';
  }

  function setup() {
    width = innerWidth;
    height = innerHeight;
    ratio = Math.min(small.matches ? 1 : 1.5, devicePixelRatio || 1,
      Math.sqrt(2000000 / Math.max(1, width * height)));
    canvas.width = mask.width = Math.round(width * ratio);
    canvas.height = mask.height = Math.round(height * ratio);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.lineCap = ctx.lineJoin = 'round';
    const styles = getComputedStyle(document.documentElement);
    ink = styles.getPropertyValue('--root-ink').trim();
    light = styles.getPropertyValue('--root-highlight').trim();
    elapsed = paused ? 38 : 9;
    fields = [makeField(0)];
    nextField = fields[0].duration - 9;
    pointer.active = false;
    refreshMask();
    render(0);
    start();
  }

  function nearestLine() {
    if (!pointer.active || !fine.matches || small.matches) return null;
    let winner = null, best = 19 ** 2;
    for (const field of fields) {
      for (const line of field.lines) {
        const age = elapsed - field.start - line.birth;
        if (age <= 0) continue;
        const visible = line.length * Math.min(1, age / line.duration);
        const points = line.points;
        for (let i = 1; i < points.length && line.distances[i - 1] < visible; i++) {
          const a = points[i - 1], b = points[i];
          const dx = b.x - a.x, dy = b.y - a.y;
          const maximum = Math.min(1, (visible - line.distances[i - 1]) / (line.distances[i] - line.distances[i - 1]));
          const t = Math.max(0, Math.min(maximum,
            ((pointer.x - a.x) * dx + (pointer.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
          const distance = (pointer.x - a.x - dx * t) ** 2 + (pointer.y - a.y - dy * t) ** 2;
          if (distance < best) { best = distance; winner = line; }
        }
      }
    }
    return winner;
  }

  function drawLine(line, age, highlighted) {
    const progress = Math.min(1, age / line.duration);
    if (progress <= 0) return;
    ctx.setLineDash(progress < 1 ? [line.length * progress, line.length + 100] : []);
    ctx.lineWidth = line.width + (highlighted ? 2.3 * line.highlight : 0);
    ctx.stroke(line.path);
  }

  function render(dt) {
    const selected = nearestLine();
    const easing = paused ? 1 : 1 - Math.exp(-dt * 9);
    ctx.clearRect(0, 0, width, height);
    for (const field of fields) {
      const age = elapsed - field.start;
      const fade = smooth(age / 2) * smooth((field.duration - age) / 9);
      ctx.strokeStyle = ink;
      for (const line of field.lines) {
        line.highlight += ((line === selected ? 1 : 0) - line.highlight) * easing;
        ctx.globalAlpha = line.tone * fade;
        drawLine(line, age - line.birth, false);
      }
      ctx.strokeStyle = light;
      for (const line of field.lines) {
        if (line.highlight < 0.008) continue;
        ctx.globalAlpha = line.highlight * fade;
        drawLine(line, age - line.birth, true);
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    if (maskCtx) {
      ctx.globalCompositeOperation = 'destination-in';
      ctx.drawImage(mask, 0, 0, width, height);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  function tick(now) {
    frame = 0;
    if (document.hidden || paused) return;
    const interval = small.matches ? 50 : 1000 / 30;
    if (!last) last = now - interval;
    if (now - last >= interval - 0.5) {
      const dt = Math.min(0.12, (now - last) / 1000);
      last = now;
      elapsed += dt;
      if (elapsed >= nextField) {
        const field = makeField(elapsed);
        fields.push(field);
        nextField = elapsed + field.duration - 9;
      }
      fields = fields.filter(field => elapsed - field.start < field.duration);
      render(dt);
    }
    frame = requestAnimationFrame(tick);
  }

  function start() {
    if (!frame && !paused && !document.hidden) {
      last = 0;
      frame = requestAnimationFrame(tick);
    }
  }

  function updateButton() {
    button.setAttribute('aria-pressed', String(paused));
    const label = paused ? 'Animatie hervatten' : 'Animatie pauzeren';
    button.setAttribute('aria-label', label);
    button.title = label;
  }

  button.hidden = false;
  updateButton();
  button.addEventListener('click', () => {
    paused = !paused;
    updateButton();
    if (paused) { cancelAnimationFrame(frame); frame = 0; }
    else start();
  });
  addEventListener('pointermove', event => {
    if (!fine.matches || small.matches || event.pointerType === 'touch') return;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    pointer.active = !event.target.closest('.identity, .contact-lines, .motion-toggle');
    if (paused) render(0);
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => {
    pointer.active = false;
    if (paused) render(0);
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { cancelAnimationFrame(frame); frame = 0; last = 0; }
    else start();
  });
  addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(setup, 180);
  }, { passive: true });
  reduced.addEventListener('change', event => {
    if (event.matches) {
      paused = true;
      cancelAnimationFrame(frame);
      frame = 0;
      updateButton();
      render(0);
    }
  });
  setup();
  document.fonts.ready.then(refreshMask);
})();
