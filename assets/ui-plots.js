(function (app) {
  'use strict';
  const {chart: CHART, arrows: ARROWS} = TE.defaults.display, RESOLUTION = TE.defaults.resolution;
  app.plotColors = () => TETheme.colors();
  // gutter: extra margin on every side, used by the geometry view for electrode labels.
  // view: the drawn section (TE.section), with its extents lx, ly and axis names u, v.
  app.canvasFrame = function canvasFrame(id, view, gutter = 0) {
    const canvas = app.$(id),
      width = canvas.clientWidth || 700,
      height = canvas.clientHeight || 400,
      dpr = devicePixelRatio || 1;
    canvas.width = width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const boxW = Math.max(1, width - 80 - 2 * gutter),
      boxH = Math.max(1, height - 65 - 2 * gutter);
    let w = boxW,
      h = boxH;
    if (w / h > view.lx / view.ly) w = h * view.lx / view.ly;else h = w * view.ly / view.lx;
    // Clamp extreme aspect ratios so thin-film or tall-column cross-sections remain clickable and legible.
    const minSpan = Math.min(20, boxW, boxH),
      scaled = w < minSpan || h < minSpan;
    if (w < minSpan) w = minSpan;
    if (h < minSpan) h = minSpan;
    const left = 50 + gutter + (boxW - w) / 2,
      top = 22 + gutter + (boxH - h) / 2;
    ctx.fillStyle = app.plotColors().text;
    ctx.font = '10px monospace';
    let tickWidth = 0;
    const xSteps = w < 140 ? [0, 4] : [0, 1, 2, 3, 4],
      ySteps = h < 64 ? [0, 4] : [0, 1, 2, 3, 4];
    for (const i of xSteps) {
      const label = app.fmt(view.lx * 1000 * i / 4);
      if (w < 48) {
        ctx.textAlign = i === 0 ? 'right' : 'left';
        ctx.fillText(label, i === 0 ? left - 2 : left + w + 2, top + h + 19);
      } else {
        ctx.textAlign = 'center';
        ctx.fillText(label, left + w * i / 4, top + h + 19);
      }
    }
    ctx.textAlign = 'right';
    for (const i of ySteps) {
      const yTick = app.fmt(view.ly * 1000 * i / 4);
      tickWidth = Math.max(tickWidth, ctx.measureText(yTick).width);
      ctx.fillText(yTick, left - 9, top + h - h * i / 4 + 3);
    }
    ctx.textAlign = 'center';
    ctx.fillText(view.u + ' · mm' + (scaled ? ' (display aspect scaled)' : ''), left + w / 2, top + h + 37);
    ctx.textAlign = 'left';
    ctx.fillText(view.v + ' · mm', left - 25, top - 9);
    return {
      ctx,
      left,
      top,
      w,
      h,
      tickWidth
    };
  };
  // labels: name each electrode outside the domain, beside its bar (needs a frame with a gutter).
  app.contacts = function contacts(frame, c, view, {labels = false} = {}) {
    const {
      ctx,
      left,
      top,
      w,
      h
    } = frame;
    const colors = app.plotColors();
    ctx.lineWidth = 5;
    for (const mark of TE.electrodeMarks(c, view)) {
      const color = mark.name === 'source' ? colors.source : colors.sink;
      ctx.beginPath();
      if (mark.kind === 'face') {
        // A contact on the face of this layer, seen from the front: its outline.
        const x = left + w * mark.u[0], y = top + h * (1 - mark.v[1]);
        ctx.rect(x, y, w * (mark.u[1] - mark.u[0]), h * (mark.v[1] - mark.v[0]));
      } else if (mark.edge === 'left' || mark.edge === 'right') {
        const x = left + (mark.edge === 'right' ? w : 0);
        ctx.moveTo(x, top + h * (1 - mark.from));
        ctx.lineTo(x, top + h * (1 - mark.to));
      } else {
        const y = top + (mark.edge === 'bottom' ? h : 0);
        ctx.moveTo(left + w * mark.from, y);
        ctx.lineTo(left + w * mark.to, y);
      }
      const thin = mark.kind === 'face' ? 3 : 0;
      ctx.lineWidth = 8 - thin; ctx.strokeStyle = colors.halo; ctx.stroke();
      ctx.lineWidth = 5 - thin; ctx.strokeStyle = color; ctx.stroke();
      if (labels) app.contactLabel(frame, mark, color);
    }
    ctx.lineWidth = 1;
  };
  // Left/right labels run along the edge (outside the y tick labels); top/bottom labels sit on
  // their own row above the domain or below the x-axis title.
  // The label of a contact on the drawn face sits just inside the top of its outline, clear of a probe at its center.
  app.contactLabel = function contactLabel({ctx, left, top, w, h, tickWidth}, {name, kind, edge: side, from, to, u, v}, color) {
    const middle = (from + to) / 2;
    ctx.save();
    ctx.fillStyle = color;
    ctx.font = '10px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (kind === 'face') {
      const x = left + w * (u[0] + u[1]) / 2, edge = top + h * (1 - v[1]),
        y = Math.min(edge + 10, (edge + top + h * (1 - v[0])) / 2);
      ctx.lineWidth = 3;
      ctx.strokeStyle = app.plotColors().halo;
      ctx.strokeText?.(name, x, y);
      ctx.fillText(name, x, y);
    } else if (side === 'left' || side === 'right') {
      const x = side === 'left' ? Math.max(7, left - 9 - tickWidth - 10) : left + w + 13;
      ctx.translate(x, top + h * (1 - middle));
      ctx.rotate(side === 'left' ? -Math.PI / 2 : Math.PI / 2);
      ctx.fillText(name, 0, 0);
    } else {
      const half = ctx.measureText(name).width / 2;
      // Keep a top label clear of the axis title at the top-left corner.
      const x = side === 'top' ? Math.max(left + w * middle, left + 16 + half) : left + w * middle;
      ctx.fillText(name, x, side === 'top' ? top - 12 : top + h + 50);
    }
    ctx.restore();
  };
  app.drawGeometry = function drawGeometry() {
    if (app.$('geometry').hidden) return;
    const c = app.config,
      view = app.sectionView('geometry', c),
      f = app.canvasFrame('geometryCanvas', view, 16),
      colors = app.plotColors();
    app.geomFrame = f;
    const {
      ctx,
      left,
      top,
      w,
      h
    } = f;
    app.$('geometryAxes').textContent = `${view.u} → right · ${view.v} ↑ up · seen from ${TE.seenFrom[view.plane]}`;
    // Mesh lines are drawn while cells are at least 5 px wide; on finer meshes they would hide the colours.
    const {nx, ny} = view, lines = Math.min(w / nx, h / ny) >= 5;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      ctx.fillStyle = TE.materialColor(c.materials[c.materialMap[view.cell(i, j)]]?.color);
      ctx.globalAlpha = .75;
      ctx.fillRect(left + i * w / nx, top + (ny - 1 - j) * h / ny, w / nx + (lines ? 0 : .4), h / ny + (lines ? 0 : .4));
      ctx.globalAlpha = 1;
      if (!lines) continue;
      ctx.strokeStyle = colors.mesh;
      ctx.strokeRect(left + i * w / nx, top + (ny - 1 - j) * h / ny, w / nx, h / ny);
    }
    app.contacts(f, c, view, {labels: true});
    app.hallMarkers(f, c, view);
    // Keyboard cell cursor, shown while the grid has focus (see the keydown handler in app.js).
    if (app.geomCursor && document.activeElement === app.$('geometryCanvas')) {
      const i = Math.min(app.geomCursor.i, nx - 1), j = Math.min(app.geomCursor.j, ny - 1),
        cw = Math.max(w / nx, 6), ch = Math.max(h / ny, 6),
        x = left + (i + .5) * w / nx - cw / 2, y = top + (ny - j - .5) * h / ny - ch / 2;
      ctx.lineWidth = 5; ctx.strokeStyle = colors.halo; ctx.strokeRect(x, y, cw, ch);
      ctx.lineWidth = 2; ctx.strokeStyle = colors.source; ctx.strokeRect(x, y, cw, ch);
      ctx.lineWidth = 1;
    }
    app.$('gridInfo').textContent = `${app.countsText(c)} = ${TE.cellCount(c)} elements · ${TE.nodeCount(c)} nodes`;
  };
  // Hall voltage probes P+ and P− (small squares), with collision-aware labels shared with SVG exports.
  app.hallMarkers = function hallMarkers({ctx, left, top, w, h}, c, view) {
    ctx.save();
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const {label, x, y, tx, ty, anchor} of TE.hallProbeLayout(c, {left, top, w, h}, {view})) {
      ctx.textAlign = {middle: 'center', start: 'left', end: 'right'}[anchor];
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#142f43';
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(x - 4, y - 4, 8, 8);
      ctx.strokeRect(x - 4, y - 4, 8, 8);
      ctx.lineWidth = 3;
      ctx.strokeText?.(label, tx, ty);
      ctx.fillText(label, tx, ty);
    }
    ctx.restore();
  };
  app.color = TE.heatColor; // shared with the exported figures
  app.chart = function chart(id, x, y, label, xLabel = 'Time · ms') {
    const colors = app.plotColors(), el = app.$(id),
      W = el.clientWidth || 450,
      H = 210,
      T = 20,
      B = 38;
    if (!x.length || !y.length) {
      el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${app.esc(label)}"><text x="68" y="11" fill="${colors.text}" font-size="9">${app.esc(label)}</text><text x="68" y="100" fill="${colors.text}" font-size="11">No values to display.</text></svg>`;
      return;
    }
    let lo = Math.min(...y),
      hi = Math.max(...y);
    // The accessible name carries what the curve shows: its range and the span of the x axis.
    const rf = app.rangeFormat(lo, hi),
      summary = `${label}, from ${rf(lo)} to ${rf(hi)}; ${xLabel} ${app.fmt(x[0])} to ${app.fmt(x.at(-1))}`;
    if (hi - lo <= CHART.flatRelative * Math.max(Math.abs(lo), Math.abs(hi), CHART.flatMinimum)) {
      const mid = (lo + hi) / 2,
        pad = Math.max(Math.abs(mid) * CHART.timePad.flatRelative, CHART.timePad.flatMinimum);
      lo = mid - pad;
      hi = mid + pad;
    } else {
      const d = (hi - lo) * CHART.timePad.range;
      lo -= d;
      hi += d;
    }
    const ticks = Array.from({length: 5}, (_, i) => {
      // Rounding leaves a tick at e.g. -1.4E-14 instead of 0 for a symmetric waveform: label it 0.
      const tick = lo + (hi - lo) * i / 4,
        v = Math.abs(tick) < CHART.flatRelative * (hi - lo) ? 0 : tick,
        xx = x[0] + (x.at(-1) - x[0]) * i / 4;
      return {v, xx, yText: app.tick(v, lo, hi), xText: app.fmt(xx)};
    });
    const maxYChars = Math.max(...ticks.map(t => t.yText.length)),
      lastXChars = ticks.at(-1).xText.length,
      L = Math.min(Math.floor(W * 0.4), Math.max(68, Math.ceil(maxYChars * 6 + 14))),
      R = Math.min(Math.floor(W * 0.15), Math.max(24, Math.ceil(lastXChars * 3 + 6)));
    const X = v => L + (v - x[0]) / (x.at(-1) - x[0] || 1) * (W - L - R),
      Y = v => H - B - (v - lo) / (hi - lo) * (H - B - T);
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${app.esc(summary)}"><text x="${L}" y="11" fill="${colors.text}" font-size="9">${app.esc(label)}</text>`;
    for (const {v, xx, yText, xText} of ticks) {
      s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="${colors.grid}" stroke-dasharray="3 5"/><text x="${L - 8}" y="${Y(v) + 3}" text-anchor="end" fill="${colors.text}" font-size="9">${yText}</text><text x="${X(xx)}" y="${H - 18}" text-anchor="middle" fill="${colors.text}" font-size="9">${xText}</text>`;
    }
    if (x.length === 1) s += `<circle cx="${X(x[0])}" cy="${Y(y[0])}" r="3" fill="${colors.line}"/>`;
    el.innerHTML = s + `<path d="${x.map((v, i) => `${i ? 'L' : 'M'}${X(v)},${Y(y[i])}`).join(' ')}" fill="none" stroke="${colors.line}" stroke-width="2"/><text x="${W - R}" y="${H - 2}" text-anchor="end" fill="${colors.text}" font-size="9">${app.esc(xLabel)}</text></svg>`;
  };
  // The ends of the colour scale are close to the canvas background (dark blue on the dark theme, pale
  // yellow on the light one): a hairline in the axis colour keeps the edge of the domain visible.
  app.domainOutline = function domainOutline({ctx, left, top, w, h}) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = app.plotColors().text;
    ctx.strokeRect(left - .5, top - .5, w + 1, h + 1);
  };
  // Fields and references that exist only with a resolved thickness, in every selector of the Results tab.
  app.volumeOptions = function volumeOptions(c) {
    const volume = TE.isVolume(c);
    for (const [id, fallback] of [['field', 'J'], ['profileField', 'J'], ['bodeQuantity', 'terminalVoltage']]) {
      const select = app.$(id);
      for (const option of select.options ?? []) if (['Jz', 'qz'].includes(option.value)) option.hidden = option.disabled = !volume;
      if (!volume && ['Jz', 'qz'].includes(select.value)) select.value = fallback;
    }
  };
  // The section that holds the probe in the selected plane.
  app.sectionThroughProbe = function sectionThroughProbe() {
    const c = app.result.config, axis = {xy: 2, xz: 1, yz: 0}[app.$('resultPlane').value] ?? 2;
    app.$('resultLayer').max = String([c.nx, c.ny, TE.layers(c)][axis]);
    app.$('resultLayer').value = String(1 + Math.min([c.nx, c.ny, TE.layers(c)][axis] - 1, TE.nodePosition(c, app.probe)[axis]));
    app.sectionView('result', c);
  };
  // Moves the probe to node (i, j) of the drawn section. It keeps its node plane while that belongs to the section.
  app.moveProbe = function moveProbe(i, j, nodeLayer = null) {
    const c = app.result.config, view = app.sectionView('result', c), at = TE.nodePosition(c, app.probe),
      axis = {x: 0, y: 1, z: 2}, clamp = (v, n) => Math.min(n, Math.max(0, v));
    if (nodeLayer !== null || !view.locate(app.probe).inside) at[axis[view.w]] = nodeLayer ?? view.nodeLayer;
    at[axis[view.u]] = clamp(i, view.nx);
    at[axis[view.v]] = clamp(j, view.ny);
    app.probe = TE.nodeIndex(c, ...at);
  };
  app.pointText = (c, node) => {
    const p = TE.nodePoint(c, node);
    return ['x', 'y', ...(TE.isVolume(c) ? ['z'] : [])].map(axis => `${axis} = ${app.fmt(p[axis] * 1000)} mm`).join(', ');
  };
  app.drawResults = function drawResults() {
    if (!app.result || app.$('results').hidden) return;
    const r = app.result,
      c = r.config,
      periodic = r.method !== 'steady',
      n = periodic ? Number(app.$('harmonic').value) : 0,
      field = app.$('field').value,
      representation = app.$('representation').value,
      view = app.sectionView('result', c),
      {nx, ny} = view,
      volume = TE.isVolume(c),
      norm = volume ? '√(Jx² + Jy² + Jz²)' : '√(Jx² + Jy²)';
    const valuesFor = key => periodic ? r.harmonics[key][n] : r[key].map(v => ({
      re: v,
      im: 0
    }));
    // Arrows show the current in the plane of the section, from the cells of its layer.
    const pick = key => {
      const all = valuesFor(key);
      return view.cells.map(k => all[k]);
    }, vecX = pick('J' + view.u), vecY = pick('J' + view.v);
    const map = TE.harmonicMap(r, field, n, representation), values = map.values;
    app.$('representation').disabled = field === 'J' || !n;
    // A steady (DC) result is one real state: no harmonics, phasors or representations to mention.
    app.$('representationHelp').textContent = !periodic
      ? (field === 'J' ? `Steady result: current density magnitude ${norm}.` : 'Steady result: signed values.')
      : field === 'J'
      ? `Vector norm ${volume ? '√(|Jx|² + |Jy|² + |Jz|²)' : '√(|Jx|² + |Jy|²)'}; not a harmonic of instantaneous |J|. Choose ${volume ? 'Jx, Jy or Jz' : 'Jx or Jy'} for phase, Re or Im.`
      : !n ? 'DC is the signed mean value. Select 1ω, 2ω or 3ω for Amplitude, Phase, Re or Im.'
      : 'Complex nodal phasors are averaged per cell before Amplitude, Phase, Re or Im is calculated. Peak convention: u(t) = DC + Re(U exp(inωt)); Im multiplies −sin(nωt).';
    const nodeField = field === 'temperature' || field === 'voltage',
      isPhase = n && representation === 'phase' && field !== 'J',
      unit = isPhase ? '°' : TE.fieldUnit(field);
    // Nodal fields: the scale spans the nodal extremes, which cell averages never reach.
    const lo = isPhase ? -180 : map.range.lo, hi = isPhase ? 180 : map.range.hi;
    const phaseMap = isPhase ? map : null;
    app.resultMap = {result: r, values, lo, hi}; // the 3D view shows the same cells in the same colours
    const f = app.canvasFrame('resultCanvas', view);
    app.resultFrame = f;
    const {
      ctx,
      left,
      top,
      w,
      h
    } = f;
    // The scale spans the whole volume, so sections of one field compare by colour.
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = values[view.cell(i, j)];
      ctx.fillStyle = v === null ? '#56616d' : app.color(hi === lo ? .5 : (v - lo) / (hi - lo));
      ctx.fillRect(left + i * w / nx, top + (ny - 1 - j) * h / ny, w / nx + .4, h / ny + .4);
    }
    app.domainOutline(f);
    const arrowPhase = TE.arrowPhase(r, n),
      cos = Math.cos(arrowPhase.theta),
      sin = Math.sin(arrowPhase.theta),
      at = z => z.re * cos - z.im * sin; // Re(Ĵ·exp(iθ))
    // Arrows need current in the displayed component (DC or one harmonic, over any field map). Without it,
    // e.g. the mean of an AC run without DC bias, the checkbox is disabled and greyed; its choice is kept.
    const vmax = vecX.reduce((s, z, i) => Math.max(s, Math.hypot(at(z), at(vecY[i]))), 0),
      noiseFloor = TE.arrowNoiseFloor(r),
      hasCurrent = vmax > noiseFloor;
    app.$('arrows').disabled = !hasCurrent;
    app.$('arrows').title = hasCurrent ? '' : volume ? 'No current in the plane of this section for the displayed component.' : 'No current in the displayed component.';
    if (app.$('arrows').checked) {
      const stride = Math.max(1, Math.ceil(Math.max(nx, ny) / ARROWS.perSide));
      if (hasCurrent) {
        ctx.save();
        ctx.lineJoin = 'round';
        // A dark casing under the light arrow: the light stroke alone is 1.7:1 on the yellow band.
        for (const [stroke, width] of [['#0b141d', 3.2], ['#f8fafc', 1.15]])
        for (let j = 0; j < ny; j += stride) for (let i = 0; i < nx; i += stride) {
          const k = j * nx + i,
            u = at(vecX[k]),
            v = at(vecY[k]),
            length = Math.hypot(u, v);
          // Hidden: vectors below the noise floor (as documented), and the shortest ones.
          if (length < Math.max(noiseFloor, vmax * ARROWS.shortest)) continue;
          const L = Math.min(w / nx, h / ny) * stride * ARROWS.length * Math.sqrt(length / vmax),
            dx = u / length * L,
            dy = -v / length * L,
            x = left + (i + .5) * w / nx,
            y = top + (ny - j - .5) * h / ny;
          ctx.strokeStyle = stroke;
          ctx.fillStyle = stroke;
          ctx.lineWidth = width;
          ctx.beginPath();
          ctx.moveTo(x - dx / 2, y - dy / 2);
          ctx.lineTo(x + dx / 2, y + dy / 2);
          ctx.stroke();
          const a = Math.atan2(dy, dx),
            tipx = x + dx / 2,
            tipy = y + dy / 2;
          ctx.beginPath();
          ctx.moveTo(tipx, tipy);
          ctx.lineTo(tipx - 4 * Math.cos(a - .5), tipy - 4 * Math.sin(a - .5));
          ctx.lineTo(tipx - 4 * Math.cos(a + .5), tipy - 4 * Math.sin(a + .5));
          ctx.closePath();
          // The casing pass outlines the head; only the light pass fills it.
          if (width > 2) { ctx.lineWidth = 2.4; ctx.stroke(); }
          else ctx.fill();
        }
        ctx.restore();
      }
    }
    app.contacts(f, c, view);
    app.hallMarkers(f, c, view);
    const spot = view.locate(app.probe);
    ctx.beginPath();
    ctx.arc(left + spot.i / nx * w, top + h - spot.j / ny * h, 5, 0, 2 * Math.PI);
    ctx.strokeStyle = '#142f43'; ctx.lineWidth = 4; ctx.stroke();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    // Scale ends and probe value share one unit prefix and one last digit, set by the span of the scale.
    const scale = app.fieldFormat(lo, hi, unit);
    app.$('scaleMin').textContent = scale.format(lo);
    app.$('scaleMax').textContent = scale.format(hi);
    app.$('scaleUnit').textContent = scale.unit;
    app.$('resultSummary').textContent = `Colour scale from ${scale.format(lo)} to ${scale.format(hi)} ${scale.unit}. The arrow keys move the probe; its values are read out as it moves.`;
    app.$('fieldCaption').textContent = `${volume ? `Section ${view.u}${view.v} at ${view.w} = ${app.fmt(view.position * 1000)} mm · ` : ''}${app.$('field').selectedOptions[0].text} · ${n ? n + 'ω' : 'DC'}${n ? ' · ' + (field === 'J' ? 'vector amplitude' : representation) : ''} · ${nodeField ? (n ? 'complex phasors' : 'nodal values') + ' averaged per cell; scale spans nodal values' : 'cell-centered field'}${volume ? ' of the whole volume' : ''}${isPhase ? ` · gray: ${view.cells.filter(k => values[k] === null).length} cells at/below ${app.fmt(phaseMap.threshold)} field units` : ''}${TE.mapNoise(r, field, n) && ' · ' + TE.mapNoise(r, field, n)}`;
    const noiseText = `${app.fmt(RESOLUTION.currentDensityRelative)} of the strongest current harmonic (or ${app.fmt(RESOLUTION.currentDensity)} A/m²)`;
    const arrowTime = `${n === 1 ? 'ωt' : n + 'ωt'} = ${app.fmt(Number((arrowPhase.theta * 180 / Math.PI).toFixed(1)))}°`;
    const legend = `${document.documentElement.dataset.theme === 'light' ? 'Dark blue' : 'White'} = source electrode; magenta = sink. Click, or use the arrow keys on the focused map, to move the probe${volume ? '; Page Up and Page Down change the section' : ''}.`;
    app.$('vectorNote').textContent = hasCurrent
      ? `Arrows: ${arrowPhase.basis === 'dc' ? 'mean (DC) current' : arrowPhase.basis === 'terminal' ? `current at ${arrowTime}, when the terminal current of this harmonic peaks` : `current at ${arrowTime}, where the current pattern is largest`} (direction${volume ? ' in the plane of the section' : ''}; length proportional to the square root of the ${volume ? 'component in this plane' : 'current density'}, relative to the largest one shown). ${legend} Vectors below ${app.fmt(100 * ARROWS.shortest)} % of the largest one, or below ${noiseText}, are not drawn.`
      : `No current arrows: this component carries no current${volume ? ' in the plane of this section' : ''} above ${noiseText}. ${legend}`;
    app.$('probeLabel').textContent = app.pointText(c, app.probe);
    // Probe readout under the map: the displayed field at the probe (same harmonic and representation);
    // DC results also list temperature and potential there.
    let probeValue;
    if (field === 'J') {
      probeValue = Math.hypot(...TE.vectorKeys(c, 'J').flatMap(key => {
        const z = TE.probePhasor(r, key, n, app.probe);
        return [z.re, z.im];
      }));
    } else {
      const z = TE.probePhasor(r, field, n, app.probe);
      probeValue = !n || representation === 'real' ? z.re : representation === 'imaginary' ? z.im
        : representation === 'phase' ? (app.amp(z) > phaseMap.threshold ? app.phase(z) : null) : app.amp(z);
    }
    const shown = `${app.$('field').selectedOptions[0].text} · ${n ? n + 'ω' : 'DC'}${n ? ' ' + (field === 'J' ? 'vector amplitude' : {amplitude: 'amplitude', phase: 'phase', real: 'real part', imaginary: 'imaginary part'}[representation]) : ''}`,
      extras = periodic ? [] : [['temperature', 'T', 'K'], ['voltage', 'V', 'V']].filter(([key]) => key !== field)
        .map(([key, symbol, u]) => {
          const {lo: a, hi: b} = app.extent(r[key]);
          return ` · ${symbol} = ${app.fieldFormat(a, b, u).text(r[key][app.probe])}`;
        });
    app.$('probeReadout').hidden = false;
    app.$('probeReadout').textContent = `Probe ${app.pointText(c, app.probe)} · ${shown} = ${probeValue === null ? '— (below the phase threshold)' : scale.text(probeValue)}${extras.join('')}`;
    app.$('timeCharts').hidden = !periodic;
    const current = app.$('terminalTrace').value === 'current';
    app.$('terminalTraceNote').textContent = current ? 'Current I, entering the source' : 'V(source) − V(sink)';
    if (periodic) {
      const thermal = TE.historyForPlot(r, r.temperature.map(T => T[app.probe])),
        electric = TE.historyForPlot(r, (current ? r.current : r.terminalVoltage).map(v => v * 1000));
      app.chart('probeChart', thermal.time, thermal.values, 'Temperature · K');
      app.chart('voltageChart', electric.time, electric.values, current ? 'Terminal current · mA' : 'Terminal voltage · mV');
    } else {
      const {lo: a, hi: b} = app.extent(r.temperature);
      app.$('probeChart').textContent = `Steady temperature: ${app.fieldFormat(a, b, 'K').text(r.temperature[app.probe])}`;
      app.$('voltageChart').textContent = current ? `Steady terminal current: ${app.si(r.current, 'A')}` : `Steady terminal voltage: ${app.si(r.terminalVoltage, 'V')}`;
    }
  };
  app.drawProfile = function drawProfile() {
    // Hidden for DC results (see app.showTimePanel): nothing to draw.
    if (!app.result || app.$('results').hidden || app.$('profileCard').hidden) return;
    const r = app.result,
      c = r.config,
      periodic = r.method !== 'steady';
    app.$('profileTimeControls').hidden = !periodic;
    app.$('profileTime').max = periodic ? r.samples - 1 : 0;
    const sample = periodic ? Number(app.$('profileTime').value) : 0,
      field = app.$('profileField').value,
      surface = TE.surfaceField(r, field, sample),
      lo = surface.range.lo,
      hi = surface.range.hi,
      view = app.sectionView('result', c),
      {nx, ny} = view,
      f = app.canvasFrame('profileCanvas', view),
      {
        ctx,
        left,
        top,
        w,
        h
      } = f;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const v = surface.cells[view.cell(i, j)];
      ctx.fillStyle = app.color(hi === lo ? .5 : (v - lo) / (hi - lo));
      ctx.fillRect(left + i * w / nx, top + (ny - j - 1) * h / ny, w / nx + .4, h / ny + .4);
    }
    app.domainOutline(f);
    app.contacts(f, c, view);
    app.hallMarkers(f, c, view);
    const scale = app.fieldFormat(lo, hi, surface.unit);
    app.$('surfaceMin').textContent = scale.format(lo);
    app.$('surfaceMax').textContent = scale.format(hi);
    app.$('surfaceUnit').textContent = scale.unit;
    app.$('surfaceSummary').textContent = `Colour scale from ${scale.format(lo)} to ${scale.format(hi)} ${scale.unit}.`;
    if (periodic) app.$('profileTime').setAttribute('aria-valuetext', `${app.fmt(r.time[sample] * 1000)} ms, phase ${app.fmt(360 * r.frequency * r.time[sample])}°`);
    app.$('profileCaption').textContent = (TE.isVolume(c) ? `Section ${view.u}${view.v} at ${view.w} = ${app.fmt(view.position * 1000)} mm · ` : '') + (periodic ? `t = ${app.fmt(r.time[sample] * 1000)} ms · phase ${app.fmt(360 * r.frequency * r.time[sample])}° · sample ${sample + 1}/${r.samples}` : 'DC stationary') + ` · ${surface.nodal ? 'nodal values averaged per cell; scale spans nodal values' : 'cell-centered values'}` + (r.converged ? '' : ' · UNCONVERGED');
  };
})(globalThis.TEApp);
