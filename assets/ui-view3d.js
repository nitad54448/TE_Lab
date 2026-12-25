/* 3D view of the block on the Geometry, Boundaries and Results tabs: +X toward the user, +Y to the right, +Z up.
   Orthographic projection drawn on a 2D canvas. A box shows at most three faces at once, and each face is
   one image under an affine map, so no 3D library is needed. The three views share one direction. */
(function (app) {
  'use strict';
  const AXES = ['x', 'y', 'z'], RAD = Math.PI / 180, VIEW = TE.defaults.interface.view3d, MIN_SPAN = VIEW.thinnestSide;
  // Directions to look from, in degrees: azimuth from +X toward +Y, elevation toward +Z.
  app.viewDirections = Object.freeze({home: [VIEW.azimuth, VIEW.elevation], x: [0, 0], y: [90, 0], z: [0, 90]});
  app.camera = {az: VIEW.azimuth, el: VIEW.elevation};
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  // Unit vectors toward the viewer, to the right of the screen and up the screen.
  app.cameraVectors = ({az, el}) => {
    const ca = Math.cos(az * RAD), sa = Math.sin(az * RAD), ce = Math.cos(el * RAD), se = Math.sin(el * RAD);
    return {toward: [ce * ca, ce * sa, se], right: [-sa, ca, 0], up: [-se * ca, -se * sa, ce]};
  };
  // Drawn proportions: true to scale, except that no dimension is drawn thinner than MIN_SPAN of the longest.
  app.blockShape = c => {
    const size = AXES.map(a => TE.axisLength(c, a)), longest = Math.max(...size),
      drawn = size.map(v => Math.max(v / longest, MIN_SPAN));
    return {drawn, thickened: AXES.filter((_, i) => size[i] / longest < MIN_SPAN)};
  };
  // The part of the block that stays when it is cut at a section: everything behind the face turned to the viewer.
  app.keptCells = (c, toward, cut = null) => {
    const lo = [0, 0, 0], hi = AXES.map(a => TE.axisCells(c, a));
    if (cut) {
      const w = AXES.indexOf(cut.w);
      if (toward[w] >= 0) hi[w] = cut.index + 1; else lo[w] = cut.index;
    }
    return {lo, hi};
  };
  // Visible faces of the kept box: axis, whether it is the high end, and the layer of cells it shows.
  app.visibleFaces = (kept, toward) => [0, 1, 2].filter(a => Math.abs(toward[a]) > VIEW.edgeOn).map(a => {
    const high = toward[a] > 0;
    return {axis: a, high, plane: high ? kept.hi[a] : kept.lo[a], layer: high ? kept.hi[a] - 1 : kept.lo[a]};
  });
  const inside = (p, polygon) => {
    let sign = 0;
    for (let i = 0; i < polygon.length; i++) {
      const a = polygon[i], b = polygon[(i + 1) % polygon.length],
        cross = (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
      if (Math.abs(cross) < VIEW.edgeOn) continue;
      if (sign && Math.sign(cross) !== sign) return false;
      sign = Math.sign(cross);
    }
    return sign !== 0;
  };
  const conditionText = (c, side) => {
    const b = c.thermal[side], {bias, amplitude} = b.value, ac = c.mode === 'steady' ? 0 : amplitude,
      wave = `${app.fmt(bias)}${ac ? ` ± ${app.fmt(Math.abs(ac))}` : ''}`;
    if (b.kind === 'temperature') return `T = ${wave} K`;
    if (b.kind === 'convection') return b.h > 0 ? `h = ${app.fmt(b.h)}, ${wave} K` : 'insulated';
    return bias || ac ? `q = ${wave} W/m²` : 'insulated';
  };
  app.faceConditions = c => Object.fromEntries(TE.sides.map(side => [side, conditionText(c, side)]));

  // color(cell): fill of a cell. cut: section at which the block is cut. section: section to outline.
  // conditions: text per face, drawn with the face names. probe: node marked by a ring.
  app.drawBlock = function drawBlock(id, c, {color, lines = false, shade = false, cut = null, section = null, conditions = null, probe = null}) {
    const canvas = app.$(id), W = canvas.clientWidth || 360, H = canvas.clientHeight || 280, dpr = globalThis.devicePixelRatio || 1;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d'), colors = app.plotColors(), {toward, right, up} = app.cameraVectors(app.camera),
      {drawn, thickened} = app.blockShape(c), cells = AXES.map(a => TE.axisCells(c, a)),
      span = v => drawn.reduce((s, d, i) => s + Math.abs(v[i]) * d, 0),
      marginX = conditions ? 92 : 52, marginY = conditions ? 46 : 36,
      scale = Math.min(Math.max(40, W - 2 * marginX) / span(right), Math.max(40, H - 2 * marginY) / span(up)),
      // Point of the block given by fractions of its dimensions → canvas.
      at = f => {
        const q = f.map((v, i) => (v - .5) * drawn[i]);
        return [W / 2 + scale * dot(q, right), H / 2 - scale * dot(q, up)];
      },
      path = points => { ctx.beginPath(); points.forEach((p, i) => i ? ctx.lineTo(...p) : ctx.moveTo(...p)); ctx.closePath(); },
      corners = (axis, value, [u0, u1], [v0, v1]) => {
        const [u, v] = [0, 1, 2].filter(a => a !== axis);
        return [[u0, v0], [u1, v0], [u1, v1], [u0, v1]].map(([a, b]) => { const f = [0, 0, 0]; f[axis] = value; f[u] = a; f[v] = b; return at(f); });
      },
      text = (label, x, y, fill, font = '11px monospace') => {
        ctx.font = font;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const half = (ctx.measureText(label)?.width ?? 0) / 2 + 3;
        x = Math.min(W - half, Math.max(half, x));
        ctx.lineWidth = 3.5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = colors.halo;
        ctx.strokeText?.(label, x, y);
        ctx.fillStyle = fill;
        ctx.fillText(label, x, y);
      };
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineWidth = 1;
    const kept = app.keptCells(c, toward, cut), faces = app.visibleFaces(kept, toward),
      whole = app.visibleFaces(app.keptCells(c, toward), toward), full = [0, 1];
    // Outline of the whole block; it shows the part removed by a cut.
    ctx.strokeStyle = colors.text;
    ctx.globalAlpha = .55;
    ctx.setLineDash?.([4, 4]);
    for (const a of [0, 1, 2]) for (const end of full) { path(corners(a, end, full, full)); ctx.stroke(); }
    ctx.setLineDash?.([]);
    ctx.globalAlpha = 1;
    for (const face of faces) {
      const [u, v] = [0, 1, 2].filter(a => a !== face.axis), nu = kept.hi[u] - kept.lo[u], nv = kept.hi[v] - kept.lo[v],
        range = a => [kept.lo[a] / cells[a], kept.hi[a] / cells[a]],
        quad = corners(face.axis, face.plane / cells[face.axis], range(u), range(v)),
        image = document.createElement('canvas');
      image.width = nu;
      image.height = nv;
      const pixels = image.getContext('2d'), p = [0, 0, 0];
      p[face.axis] = face.layer;
      for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
        p[u] = kept.lo[u] + i;
        p[v] = kept.lo[v] + j;
        pixels.fillStyle = color((p[2] * c.ny + p[1]) * c.nx + p[0]);
        pixels.fillRect(i, j, 1, 1);
      }
      const [o, a, , b] = quad, du = [(a[0] - o[0]) / nu, (a[1] - o[1]) / nu], dv = [(b[0] - o[0]) / nv, (b[1] - o[1]) / nv];
      ctx.save();
      ctx.transform(du[0], du[1], dv[0], dv[1], o[0], o[1]);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0);
      ctx.restore();
      // Shades tell the faces apart. Results stay unshaded: their colours are read against the scale.
      if (shade && face.axis < 2) { ctx.globalAlpha = face.axis ? .26 : .1; ctx.fillStyle = '#000'; path(quad); ctx.fill(); ctx.globalAlpha = 1; }
      if (lines && Math.min(Math.hypot(...du), Math.hypot(...dv), Math.abs(du[0] * dv[1] - du[1] * dv[0]) / Math.max(Math.hypot(...du), Math.hypot(...dv))) >= 4) {
        ctx.beginPath();
        for (let i = 1; i < nu; i++) { ctx.moveTo(o[0] + du[0] * i, o[1] + du[1] * i); ctx.lineTo(b[0] + du[0] * i, b[1] + du[1] * i); }
        for (let j = 1; j < nv; j++) { ctx.moveTo(o[0] + dv[0] * j, o[1] + dv[1] * j); ctx.lineTo(a[0] + dv[0] * j, a[1] + dv[1] * j); }
        ctx.strokeStyle = colors.mesh;
        ctx.globalAlpha = .6;
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = colors.text;
      path(quad);
      ctx.stroke();
    }
    if (section) {
      const w = AXES.indexOf(section.w), position = (section.index + (toward[w] >= 0 ? 1 : 0)) / section.layers;
      path(corners(w, position, full, full));
      ctx.lineWidth = 4; ctx.strokeStyle = colors.halo; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = colors.line; ctx.stroke();
    }
    // Electrodes: filled where their face is visible, a dashed outline where it is hidden or cut away.
    const tags = {};
    for (const name of ['source', 'sink']) {
      const contact = TE.electrodeRectangle(c, name);
      if (!contact) continue;
      const axis = AXES.indexOf(contact.normal), others = [0, 1, 2].filter(a => a !== axis),
        shown = faces.some(f => f.axis === axis && f.high === contact.high && f.plane === (contact.high ? cells[axis] : 0)),
        extents = others.map(a => contact.extents[AXES[a]]),
        clipped = extents.map(([a, b], i) => [Math.max(a, kept.lo[others[i]] / cells[others[i]]), Math.min(b, kept.hi[others[i]] / cells[others[i]])]),
        visible = shown && clipped.every(([a, b]) => b > a),
        quad = corners(axis, contact.high ? 1 : 0, ...(visible ? clipped : extents)), fill = colors[name];
      path(quad);
      if (visible) { ctx.globalAlpha = .45; ctx.fillStyle = fill; ctx.fill(); ctx.globalAlpha = 1; }
      ctx.setLineDash?.(visible ? [] : [5, 4]);
      ctx.lineWidth = 4; ctx.strokeStyle = colors.halo; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = fill; ctx.stroke();
      ctx.setLineDash?.([]);
      if (conditions) (tags[contact.side] ??= []).push({name, fill});
      else {
        const x = (quad[0][0] + quad[2][0]) / 2, y = (quad[0][1] + quad[2][1]) / 2;
        text(name, x, y, fill);
      }
    }
    // Probes: solid when seen, faint when the block hides them.
    const marker = (node, draw) => {
      const f = TE.nodePosition(c, node).map((v, i) => i === 2 && !TE.isVolume(c) ? .5 : v / cells[i]),
        ahead = f.map((v, i) => v + VIEW.probeOffset * toward[i]),
        hidden = ahead.every((v, i) => v > kept.lo[i] / cells[i] && v < kept.hi[i] / cells[i]);
      ctx.globalAlpha = hidden ? .5 : 1;
      draw(...at(f));
      ctx.globalAlpha = 1;
    };
    const probeMarks = [];
    for (const [key, label] of [['plus', 'P+'], ['minus', 'P−']]) marker(TE.hallProbeNodes(c)[key], (x, y) => {
      probeMarks.push([x, y]);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#142f43';
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.strokeRect(x - 4, y - 4, 8, 8);
      text(label, x + 15, y - 9, colors.text, 'bold 10px monospace');
    });
    if (probe !== null) marker(probe, (x, y) => {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 2 * Math.PI);
      ctx.lineWidth = 4; ctx.strokeStyle = '#142f43'; ctx.stroke();
      ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke();
    });
    // Face names and conditions: on a visible face that has room, otherwise beside the block, in the
    // direction of the normal, with a leader from the face.
    if (conditions) for (const side of TE.sides) {
      const axis = AXES.indexOf(TE.faceNormal(side)), high = TE.isHighFace(side), quad = corners(axis, high ? 1 : 0, full, full),
        [x, y] = at([.5, .5, .5].map((v, i) => i === axis ? high ? 1 : 0 : v)),
        n = [high ? right[axis] : -right[axis], high ? -up[axis] : up[axis]], length = Math.hypot(...n),
        seen = whole.some(f => f.axis === axis && f.high === high),
        area = Math.abs((quad[1][0] - quad[0][0]) * (quad[3][1] - quad[0][1]) - (quad[1][1] - quad[0][1]) * (quad[3][0] - quad[0][0])),
        room = area / Math.max(Math.hypot(quad[1][0] - quad[0][0], quad[1][1] - quad[0][1]), Math.hypot(quad[3][0] - quad[0][0], quad[3][1] - quad[0][1])) > 44,
        rows = [{name: TE.faceName(side), fill: colors.text, font: 'bold 13px monospace'}, {name: conditions[side], fill: colors.text}, ...(tags[side] ?? [])];
      let px = x, py = y;
      if (!(seen && room)) {
        if (length < .12) continue; // looking along this normal: the face is behind the block
        const d = [n[0] / length, n[1] / length], quads = whole.map(f => corners(f.axis, f.high ? 1 : 0, full, full));
        let t = 0;
        while (t < W + H && quads.some(q => inside([x + d[0] * t, y + d[1] * t], q))) t += 2;
        ctx.lineWidth = 1;
        ctx.strokeStyle = colors.text;
        ctx.setLineDash?.(seen ? [] : [2, 3]);
        ctx.beginPath();
        ctx.moveTo(x, y);
        px = x + d[0] * (t + 14);
        py = y + d[1] * (t + 14);
        ctx.lineTo(px, py);
        ctx.stroke();
        ctx.setLineDash?.([]);
        px += d[0] * 22;
        py += d[1] * 12 * rows.length / 2;
      }
      let top = Math.min(H - 14 * rows.length, Math.max(8, py - 7 * (rows.length - 1)));
      // A voltage probe under the text: the text moves below it.
      const covered = probeMarks.filter(([mx, my]) => Math.abs(mx - px) < 50 && my > top - 12 && my < top + 14 * rows.length + 8);
      if (covered.length) top = Math.min(H - 14 * rows.length, Math.max(...covered.map(m => m[1])) + 16);
      rows.forEach((row, i) => text(row.name, px, top + 14 * i, row.fill, row.font));
    }
    // Axis triad, and the magnetic field in the opposite corner.
    const arrow = (x, y, vector, size, label, stroke) => {
      const dx = size * dot(vector, right), dy = -size * dot(vector, up), length = Math.hypot(dx, dy);
      ctx.strokeStyle = stroke;
      ctx.fillStyle = stroke;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      if (length < 5) {
        // Along the line of sight: a dot points at the viewer, a cross away.
        ctx.arc(x, y, 5, 0, 2 * Math.PI);
        ctx.stroke();
        ctx.beginPath();
        if (dot(vector, toward) > 0) { ctx.arc(x, y, 1.8, 0, 2 * Math.PI); ctx.fill(); }
        else { ctx.moveTo(x - 3, y - 3); ctx.lineTo(x + 3, y + 3); ctx.moveTo(x + 3, y - 3); ctx.lineTo(x - 3, y + 3); ctx.stroke(); }
        text(label, x - 13, y + 9, stroke, 'bold 11px monospace');
        return;
      }
      const a = Math.atan2(dy, dx), tip = [x + dx, y + dy];
      ctx.moveTo(x, y);
      ctx.lineTo(...tip);
      ctx.stroke();
      path([tip, [tip[0] - 7 * Math.cos(a - .4), tip[1] - 7 * Math.sin(a - .4)], [tip[0] - 7 * Math.cos(a + .4), tip[1] - 7 * Math.sin(a + .4)]]);
      ctx.fill();
      text(label, tip[0] + 9 * Math.cos(a), tip[1] + 9 * Math.sin(a), stroke, 'bold 11px monospace');
    };
    AXES.forEach((axis, i) => arrow(40, H - 40, [0, 1, 2].map(k => k === i ? 1 : 0), 26, axis.toUpperCase(), colors.text));
    const B = TE.isVolume(c) ? TE.fieldVector(c) : [0, 0, c.magneticField], strength = Math.hypot(...B);
    if (strength > 0) arrow(W - 40, 40, B.map(v => v / strength), 26, 'B', colors.point);
    return {thickened};
  };

  const tabs = {geometry: {cut: false}, boundaries: {cut: false}, result: {cut: true}};
  const show = (name, c, options) => {
    const volume = TE.isVolume(c), box = app.$(name + 'Cut');
    if (box) box.closest('label').hidden = !volume;
    const {thickened} = app.drawBlock(name + 'Canvas3d', c, options);
    app.$(name + 'Note3d').textContent = [volume ? '' : 'One layer.', thickened.length ? `Not to scale: ${thickened.join(' and ')} drawn larger.` : ''].filter(Boolean).join(' ');
    app.$(name + 'Canvas3d').setAttribute('aria-label', `3D view of the block, seen from azimuth ${Math.round(app.camera.az)}° (from +X toward +Y) and elevation ${Math.round(app.camera.el)}°`);
  };
  app.renderViews3d = function renderViews3d() {
    const material = c => cell => TE.materialColor(c.materials[c.materialMap[cell]]?.color),
      cut = name => Boolean(app.$(name + 'Cut').checked);
    if (!app.$('geometry').hidden) {
      const c = app.config, view = TE.isVolume(c) ? app.sectionView('geometry', c) : null, on = view && cut('geometry');
      show('geometry', c, {color: material(c), lines: true, shade: true, cut: on ? view : null, section: view});
    }
    if (!app.$('boundaries').hidden) {
      // The form as it stands; while it cannot be read (an empty field), the last complete model.
      let c = app.config;
      try { c = app.read(); } catch {}
      try { show('boundaries', c, {color: material(c), shade: true, conditions: app.faceConditions(c)}); } catch {}
    }
    // A new result is displayed before its map is drawn: until then the colours belong to the previous one.
    if (!app.$('results').hidden && app.result && app.resultMap?.result === app.result) {
      const c = app.result.config, {values, lo, hi} = app.resultMap, view = TE.isVolume(c) ? app.sectionView('result', c) : null, on = view && cut('result');
      show('result', c, {color: cell => values[cell] === null ? '#56616d' : app.color(hi === lo ? .5 : (values[cell] - lo) / (hi - lo)),
        cut: on ? view : null, section: view, probe: app.probe});
    }
    const {az, el} = app.camera;
    document.querySelectorAll('[data-view3d]').forEach(b => {
      const [a, e] = app.viewDirections[b.dataset.view3d];
      b.setAttribute('aria-pressed', String(a === az && e === el));
    });
  };
  // At most one drawing per frame, whatever asked for it.
  let frame = 0;
  app.drawView3d = function drawView3d() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; app.renderViews3d(); });
  };
  app.turnView = function turnView(az, el) {
    app.camera = {az: ((app.camera.az + az + 180) % 360 + 360) % 360 - 180, el: Math.max(-90, Math.min(90, app.camera.el + el))};
    app.drawView3d();
  };
  // Every change of the model or of the displayed result already redraws a map or validates the form.
  for (const name of ['drawGeometry', 'drawResults', 'validateUI']) {
    const original = app[name];
    app[name] = function (...args) {
      // The map shares its row with the 3D view: show or hide the view before the map takes its size.
      app.$('resultView3d').hidden = !app.result;
      const value = original.apply(this, args);
      app.drawView3d();
      return value;
    };
  }
  document.querySelectorAll('[data-view3d]').forEach(b => b.addEventListener('click', () => {
    const [az, el] = app.viewDirections[b.dataset.view3d];
    app.camera = {az, el};
    app.drawView3d();
  }));
  for (const name of Object.keys(tabs)) {
    const canvas = app.$(name + 'Canvas3d'), box = app.$(name + 'Cut');
    if (box) { box.checked = tabs[name].cut; box.addEventListener('change', app.drawView3d); }
    let last = null;
    canvas.addEventListener('pointerdown', e => { last = [e.clientX, e.clientY]; canvas.setPointerCapture?.(e.pointerId); });
    canvas.addEventListener('pointermove', e => {
      if (!last) return;
      // The block follows the pointer: dragging right turns it to the right, dragging down shows more of its top.
      app.turnView((last[0] - e.clientX) * VIEW.dragDegreesPerPixel, (e.clientY - last[1]) * VIEW.dragDegreesPerPixel);
      last = [e.clientX, e.clientY];
    });
    for (const type of ['pointerup', 'pointercancel']) canvas.addEventListener(type, () => { last = null; });
    canvas.addEventListener('keydown', e => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const step = VIEW.keyStep, turn = {ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, -step], ArrowDown: [0, step]}[e.key];
      if (turn) app.turnView(...turn);
      else if (e.key === 'Home') { const [az, el] = app.viewDirections.home; app.camera = {az, el}; app.drawView3d(); }
      else return;
      e.preventDefault?.();
    });
  }
})(globalThis.TEApp);
