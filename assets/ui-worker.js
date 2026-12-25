(function (app) {
  'use strict';
  const {resolution: RESOLUTION, interface: INTERFACE, display: {number: NUMBER}} = TE.defaults;
  // One switch for every result export. Bode CSV is re-enabled only by drawBode, which also checks
  // that the current Bode selection is valid.
  app.setExports = function setExports(enabled) {
    for (const id of ['exportMenuButton', 'exportPdf', 'exportZip', 'exportResults', 'exportCsv']) app.$(id).disabled = !enabled || id === 'exportZip' && app.exporting;
    if (enabled) return;
    app.$('bodeCsv').disabled = true;
    app.$('exportMenu').hidden = true;
    app.$('exportMenuButton').setAttribute('aria-expanded', 'false');
  };
  // Recover the displayed result state after a non-destructive UI error. The error remains in the log.
  app.clearNoticeError = function clearNoticeError() {
    const badge = app.$('badge');
    if (!badge.classList.contains('error')) return;
    let text = 'READY', warning = false;
    if (app.result && app.inputsChanged) text = 'INPUTS CHANGED';
    else if (app.sweepResult?.results.includes(app.result)) {
      text = app.sweepResult.status === 'complete' ? 'SWEEP COMPLETE' : 'SWEEP STOPPED';
      warning = app.sweepResult.status !== 'complete' || app.sweepResult.results.some(r => !r.converged);
    } else if (app.result) {
      text = app.result.converged ? 'CONVERGED' : 'UNCONVERGED';
      warning = !app.result.converged;
    }
    badge.className = warning ? 'warning' : '';
    badge.textContent = text;
  };
  // The warnings that the solver stored with a result; saved projects bring them back.
  app.showWarnings = function showWarnings(warnings) {
    app.$('resultWarnings').hidden = !warnings.length;
    app.$('resultWarnings').innerHTML = warnings.length ? '<strong>Check this result:</strong><ul>' + warnings.map(w => `<li>${app.esc(w.message)}</li>`).join('') + '</ul>' : '';
  };
  app.accept = function accept(r, {preserveView = false} = {}) {
    const previous = preserveView ? app.captureResultView() : null;
    app.checkResult(r);
    app.result = r;
    // A newly displayed result matches the inputs; browsing saved sweep points keeps the edited state.
    if (!preserveView) app.inputsChanged = false;
    app.$('profileTime').value = '0';
    const periodic = r.method !== 'steady';
    const c = r.config;
    app.probe = TE.nodeIndex(c, Math.floor(c.nx / 2), Math.floor(c.ny / 2), TE.isVolume(c) ? Math.floor(c.nz / 2) : 0);
    app.volumeOptions(c);
    app.sectionThroughProbe();
    app.$('harmonic').value = '0';
    app.$('harmonic').disabled = !periodic;
    app.showTimePanel(periodic);
    app.$('resultEmpty').hidden = true;
    let lo = Infinity, hi = -Infinity;
    for (const row of periodic ? r.temperature : [r.temperature]) {
      for (const value of row) { lo = Math.min(lo, value); hi = Math.max(hi, value); }
    }
    const terminal = TE.terminalQuantities(r),
      hs = terminal.voltage,
      v = hs[periodic ? 1 : 0],
      iz = terminal.current[periodic ? 1 : 0];
    app.$('vLabel').textContent = 'TERMINAL VOLTAGE · ' + (periodic ? '1ω' : 'DC');
    app.$('vMetric').textContent = app.si(periodic ? app.amp(v) : v.re, 'V');
    app.$('vPhase').textContent = periodic ? app.degrees(v) + '° · peak amplitude' : 'Signed stationary voltage';
    // Terminal current entering the source: the response under voltage control, the drive under current control.
    app.$('iLabel').textContent = 'TERMINAL CURRENT · ' + (periodic ? '1ω' : 'DC');
    app.$('iMetric').textContent = app.si(periodic ? app.amp(iz) : iz.re, 'A');
    app.$('iNote').textContent = terminal.openCircuit ? 'Open circuit: no terminal current or power'
      : (periodic && app.amp(iz) > terminal.currentFloor ? app.degrees(iz) + '° · ' : '') + (periodic ? 'mean absorbed power ' : 'absorbed power U·I ') + app.si(terminal.meanPower, 'W');
    const temperatureText = app.rangeFormat(lo, hi);
    app.$('tMetric').textContent = lo === hi ? temperatureText(lo) + ' K' : temperatureText(lo) + '–' + temperatureText(hi) + ' K';
    // Hall voltage V(P+) − V(P−) and R_xy = V_H/I, only when the field acts transversely; otherwise the
    // probe difference is not a Hall voltage. Rounding noise (relative to the terminal voltage) shows as zero.
    const hallInfo = TE.hallSummary(r);
    app.$('fourTerminalReadout').hidden = periodic;
    if (!periodic) {
      // A difference below the resolution of the electrical solve reads as zero (TE.fourTerminal).
      const four = TE.fourTerminal(r);
      app.$('fourTerminalReadout').textContent = 'Voltage probes: ΔV = V(P+) − V(P−) = ' + app.si(four.voltage, 'V') +
        (four.resistance === null ? ' · No current: resistance is undefined.' : ' · Four-terminal resistance R₄ = ΔV/I = ' + app.si(four.resistance, 'Ω') + ' · includes the Seebeck voltage when the probes differ in temperature');
    }
    app.$('hLabel').textContent = 'HALL VOLTAGE · ' + (periodic ? '1ω' : 'DC');
    if (!hallInfo.active) {
      app.$('hMetric').textContent = '—';
      app.$('hNote').textContent = hallInfo.reason;
    } else {
      const raw = hallInfo.voltage,
        noise = app.amp(raw) <= RESOLUTION.hallRelative * Math.max(periodic ? app.amp(v) : Math.abs(v.re), RESOLUTION.terminalVoltage),
        hz = noise ? {re: 0, im: 0} : raw,
        rxy = hallInfo.resistance && noise ? {re: 0, im: 0} : hallInfo.resistance;
      app.$('hMetric').textContent = app.si(periodic ? app.amp(hz) : hz.re, 'V');
      app.$('hNote').textContent = (periodic && app.amp(hz) > RESOLUTION.voltage ? app.degrees(hz) + '° · ' : '') +
        (rxy === null ? 'V(P+) − V(P−)' : periodic ? `R_xy = ${app.si(app.amp(rxy), 'Ω')} ∠ ${app.degrees(rxy, 1)}°` : `R_xy = ${app.si(rxy.re, 'Ω')}`) + ` · ${TE.fieldText(c, app.fmt)}`;
    }
    app.$('cycleMetric').textContent = periodic ? r.periods + ' cycles' : 'DC';
    app.$('errorMetric').textContent = periodic ? (r.converged ? 'Normalized error ' : 'Unconverged cycle · error ') + (r.periodicError === null ? 'not available' : app.fmt(r.periodicError, 3)) + (r.converged ? ' ≤ 1' : '') : 'Energy residual ' + app.fmt(r.energyResidual, 3) + ' W';
    const diagnostics = r.diagnostics;
    app.$('diagnosticsNote').textContent =
      (periodic ? `Cycle errors: temperature ${diagnostics.temperatureCycleError === null ? 'pending' : app.fmt(diagnostics.temperatureCycleError, 3)}; terminal harmonics ${diagnostics.terminalHarmonicError === null ? 'pending' : app.fmt(diagnostics.terminalHarmonicError, 3)}. ` +
        (diagnostics.cycleExtrapolations ? `Cycle start extrapolated ${diagnostics.cycleExtrapolations}× (acceptance uses unextrapolated cycles). ` : '') +
        `Cycle energy balance: mean heat out − mean U·I = ${app.fmt(diagnostics.cycleEnergyResidualWatts, 3)} W (mean U·I ${app.fmt(diagnostics.cycleMeanPowerWatts, 3)} W); zero in a periodic state. ${r.converged && !TE.hasThermalAnchor(r.config) ? TE.driftNote + ' ' : ''}`
          : `Energy balance: heat out − U·I = ${app.fmt(r.energyResidual, 3)} W (U·I ${app.fmt(terminal.meanPower, 3)} W). `) +
        `Heat balance: normalized residual ${app.fmt(diagnostics.heatResidualNormalized, 3)}; maximum free-node residual ${app.fmt(diagnostics.heatResidualWatts, 3)} W. Acceptance requires normalized errors ≤ 1.`;
    // Faces that exchange heat.
    const heat = TE.sides.filter(s => c.thermal[s].kind !== 'flux' || r.faceHeat[s] !== 0).map(s => `${TE.faceName(s)} ${app.si(r.faceHeat[s], 'W')}`);
    if (heat.length) app.$('diagnosticsNote').textContent += ` Heat leaving through the faces${periodic ? ', mean over the cycle' : ''}: ${heat.join(', ')}.`;
    // Peak, Re and Im to 4 significant digits of the peak (one last digit per row). A harmonic far below the
    // largest harmonic of its quantity is rounding noise of the solution: it shows as 0, without a phase.
    const spectrumRow = (label, z, n, floor, largest) => {
      const peak = app.amp(z), noise = !(peak > Math.max(floor, RESOLUTION.harmonicRelative * largest)), part = v => noise ? '0' : app.fixed(v, peak / NUMBER.rangeSteps);
      return `<tr><td>${label}</td><td>${n ? n + 'ω' : 'DC'}</td><td>${n ? app.fmt(n * r.frequency) : '0'} Hz</td><td>${part(peak)}</td><td>${noise ? '—' : app.degrees(z) + '°'}</td><td>${part(z.re)}</td><td>${part(z.im)}</td></tr>`;
    }, largest = row => Math.max(...row.map(app.amp));
    app.$('spectrum').innerHTML = hs.map((z, n) => spectrumRow('Voltage U · V', z, n, RESOLUTION.voltage, largest(hs))).join('') +
      terminal.current.map((z, n) => spectrumRow('Current I · A', z, n, terminal.currentFloor, largest(terminal.current))).join('') +
      (terminal.impedance ? spectrumRow(`Impedance Z = U/I · Ω${TE.thermalAcInput(c) ? '<br>also contains the voltage of the thermal AC input' : ''}`, terminal.impedance, 1, 0, 0) : '');
    app.showWarnings(r.warnings);
    app.setExports(!app.inputsChanged);
    app.$('exportStatus').textContent = '';
    if (previous) app.restoreResultView(previous, r);
    app.tab('results');
  };
  // What to do about a cycle budget that ran out. Without a thermal anchor, or a steady state, more cycles cannot help.
  app.unconvergedAdvice = (config, message = '') => message.includes(TE.unsteadyHint) ? '' : TE.hasThermalAnchor(config)
    ? 'Raise Maximum cycles on the Solver tab or refine the time steps, then run again.'
    : message.includes(TE.anchorHint) ? '' : TE.anchorHint;
  app.stopClock = function stopClock() {
    clearInterval(app.clock);
    app.clock = null;
    app.$('runProgress').hidden = true;
    app.$('elapsed').textContent = ((performance.now() - app.started) / 1000).toFixed(1) + ' s';
  };
  // A DC result has a single state, which Spatial response already maps: the selected-time panel is then
  // hidden. Periodic results, and the page without a result, show it.
  app.showTimePanel = function showTimePanel(visible) {
    app.$('profileCard').hidden = !visible;
  };
  // A displayed result must always belong to the current model. Anything else is cleared.
  app.sameModel = r => Boolean(r?.config) && TE.sameValue(r.config, app.config);
  app.clearResults = function clearResults(message = 'Your response will appear here.') {
    app.result = null;
    app.sweepResult = null;
    app.inputsChanged = false;
    app.probe = 0;
    app.showTimePanel(true);
    app.$('arrows').disabled = true; // no result: no current to draw (drawResults re-enables it)
    app.$('bodeCard').hidden = true;
    app.$('resultSection').hidden = true; // drawResults shows it again for a volume
    app.$('resultView3d').hidden = true; // it has the colours of the cleared result; the next one shows it again
    app.$('sweepPoint').innerHTML = '';
    app.showWarnings([]);
    app.setExports(false);
    app.$('exportStatus').textContent = '';
    app.$('resultEmpty').textContent = message;
    app.$('resultEmpty').hidden = false;
    app.$('vLabel').textContent = 'TERMINAL VOLTAGE';
    app.$('iLabel').textContent = 'TERMINAL CURRENT';
    app.$('hLabel').textContent = 'HALL VOLTAGE';
    app.$('fourTerminalReadout').hidden = true;
    for (const id of ['vMetric', 'iMetric', 'hMetric', 'tMetric', 'cycleMetric', 'scaleMin', 'scaleMax', 'surfaceMin', 'surfaceMax']) app.$(id).textContent = '—';
    for (const id of ['vPhase', 'iNote', 'hNote', 'diagnosticsNote', 'scaleUnit', 'surfaceUnit', 'probeChart', 'voltageChart', 'probeReadout',
      'representationHelp', 'resultSummary', 'vectorNote']) app.$(id).textContent = '';
    app.$('probeLabel').textContent = 'Click a location in the field above.';
    app.$('errorMetric').textContent = 'No valid result';
    app.$('fieldCaption').textContent = 'No valid result for the current model.';
    app.$('profileCaption').textContent = 'No valid result for the current model.';
    app.$('probeReadout').hidden = true;
    app.$('spectrum').innerHTML = '<tr><td colspan="7">No computed result.</td></tr>';
    for (const id of ['resultCanvas', 'profileCanvas']) {
      const canvas = app.$(id),
        ctx = canvas.getContext('2d');
      ctx.save?.();
      ctx.setTransform?.(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.restore?.();
    }
  };
  app.retainResults = function retainResults(reason) {
    if (app.activeSweep) {
      app.finishSweep(reason);
      return;
    }
    let text;
    app.$('badge').className = '';
    if (app.checkpoint) {
      // Saved complete cycle of THIS run: shown, but explicitly provisional.
      app.sweepResult = null;
      app.$('bodeCard').hidden = true;
      app.accept(app.checkpoint);
      app.$('badge').textContent = 'STOPPED · UNCONVERGED';
      app.$('badge').className = 'warning';
      text = ' Showing the latest saved complete cycle of this run; harmonics are provisional.';
    } else if (app.result && !app.sweepResult && app.sameModel(app.result)) {
      // Previous result of the identical model is still valid.
      app.accept(app.result);
      app.$('badge').textContent = 'PREVIOUS RESULT';
      text = ' The displayed result was computed earlier for this identical model.';
    } else {
      app.clearResults('No result: the last run failed or was stopped. ' + reason);
      app.$('badge').textContent = 'STOPPED';
      text = ' No result is displayed; earlier results belonged to a different model and were cleared.';
    }
    app.$('status').textContent = reason + text;
  };
  let lockedRegions = null;
  app.lock = function lock(value) {
    app.busy = Boolean(value);
    const root = document.documentElement, cancel = app.$('cancel'),
      returnFocus = !value && document.activeElement === cancel;
    if (value) {
      root.dataset.calculating = '';
      // The run controls are outside these regions: Stop stays reachable by mouse and keyboard.
      if (!lockedRegions) {
        lockedRegions = new Map([...document.querySelectorAll('.top, .tabs, .content, #logDrawer, #logToggle')].map(e => [e, e.inert]));
        for (const e of lockedRegions.keys()) e.inert = true;
      }
      app.$('shortcutHelp').close?.();
    } else {
      delete root.dataset.calculating;
      if (lockedRegions) for (const [e, inert] of lockedRegions) e.inert = inert;
      lockedRegions = null;
    }
    document.querySelector('main')?.setAttribute('aria-busy', String(Boolean(value)));
    document.querySelectorAll('.settings').forEach(e => e.disabled = value);
    for (const id of ['preset', 'importProject', 'addMaterial', 'materialFilesButton', 'presetMaterial', 'paintMaterial', 'run', 'save']) app.$(id).disabled = value;
    cancel.hidden = !value;
    if (value) cancel.focus?.();
    if (!value) {
      app.updateMaterialCap(); // the material buttons stay disabled at the 12-material limit
      app.modes();
      app.validateUI();
      if (returnFocus) app.$('run').focus?.();
    }
  };
  // All exits release the worker, timer, cursor and inert regions before displaying a result/error.
  app.endCalculation = () => {
    const worker = app.worker;
    app.worker = null;
    clearTimeout(app.starting);
    app.starting = null;
    try { worker?.terminate(); }
    finally {
      try { app.stopClock(); }
      finally { app.lock(false); }
    }
  };
  // Run button and autorun: the lock and the busy cursor come first. The browser cannot repaint while a large
  // model is checked (half a second at 200 000 nodes), so that work waits until the page has shown them.
  app.startSimulation = () => {
    if (app.busy || app.worker || app.importingProject || app.exporting) return;
    app.started = performance.now();
    app.lock(true);
    app.starting = setTimeout(() => {
      app.starting = null;
      app.beginCalculation();
    }, INTERFACE.busyPaintMs);
  };
  const frequencyList = points => points.map(point => app.fmt(point.frequency)).join(', ') + ' Hz';
  app.runSimulation = () => {
    if (app.busy || app.worker || app.importingProject || app.exporting) return;
    app.beginCalculation();
  };
  // Checks the model and starts the worker. The page may be locked already (startSimulation).
  app.beginCalculation = () => {
    app.presetToken++;
    try {
      app.applyGeometry();
      TE.solverFromConfig(app.config);
      app.palette();
      app.activeSweep = app.config.sweep.enabled ? {
        config: JSON.parse(JSON.stringify(app.config)),
        frequencies: TE.validateSweep(app.config),
        results: [],
        status: 'running'
      } : null;
      app.sweepRun = app.activeSweep && {next: 0, running: new Map(), failed: []};
    } catch (e) {
      if (app.busy) app.lock(false);
      app.notice(e.message, true);
      return;
    }
    app.lock(true);
    app.setExports(false);
    app.$('badge').textContent = 'COMPUTING';
    app.$('badge').className = '';
    app.$('status').textContent = 'Solving coupled 3D transport…';
    app.started = performance.now();
    app.statusKey = null; // throttles the live status text during the run
    app.statusAt = 0;
    app.checkpoint = null;
    app.$('elapsed').textContent = '0.0 s';
    app.$('runProgress').hidden = false;
    app.$('runProgress').removeAttribute('value');
    app.clock = setInterval(() => {
      app.$('elapsed').textContent = ((performance.now() - app.started) / 1000).toFixed(1) + ' s';
    }, INTERFACE.clockIntervalMs);
    const finishError = message => {
      app.endCalculation();
      app.retainResults(message);
      app.$('badge').textContent = 'ERROR';
      app.$('badge').className = 'error';
    };
    // The cycle budget ran out: the last cycle is shown as an unconverged, provisional result (as for
    // sweep points), not as a failure.
    const finishUnconverged = message => {
      const last = app.checkpoint;
      app.endCalculation();
      app.sweepResult = null;
      app.$('bodeCard').hidden = true;
      app.accept(last);
      app.$('badge').textContent = 'UNCONVERGED';
      app.$('badge').className = 'warning';
      const advice = app.unconvergedAdvice(last.config, message);
      app.$('status').textContent = message + ' Showing the last cycle; its harmonics are provisional.' + (advice ? ' ' + advice : '');
    };
    try {
      const members = [], group = {terminate: () => members.forEach(worker => worker.terminate())}, sweep = app.activeSweep, sweepRun = app.sweepRun;
      app.worker = group;
      // The next frequency of the sweep, or nothing more to do for this worker.
      const startPoint = worker => {
        if (sweepRun.next < sweep.frequencies.length) worker.postMessage({sweepPoint: {config: sweep.config, frequencies: sweep.frequencies, index: sweepRun.next++}});
      };
      const showSweepProgress = data => {
        const {running} = sweepRun, now = performance.now(), key = `${sweep.results.length}:${[...running.keys()]}`;
        app.$('runProgress').max = data.total;
        app.$('runProgress').value = [...running.values()].reduce((sum, point) => sum + point.done, sweep.results.length + sweepRun.failed.length);
        app.$('runProgress').title = 'Completed frequencies plus the cycle budget used by the running ones; convergence can finish earlier.';
        if (key === app.statusKey && now - app.statusAt < INTERFACE.statusIntervalMs) return;
        app.statusKey = key;
        app.statusAt = now;
        const frequencies = [...running.values()].map(point => point.frequency).sort((a, b) => a - b).map(f => app.fmt(f));
        app.$('status').textContent = running.size > 1 || !data.progress ? `Frequencies: ${sweep.results.length}/${data.total} computed${sweepRun.failed.length ? `, ${sweepRun.failed.length} failed` : ''}, running ${frequencies.join(', ')} Hz`
          : `Frequency ${data.index + 1}/${data.total} · ${frequencies[0]} Hz · Cycle ${data.progress.cycle}/${data.progress.maxPeriods} · step ${data.progress.step}/${data.progress.samples}${data.progress.error === null ? '' : ' · normalized error ' + app.fmt(data.progress.error, 3)}`;
      };
      const receive = (worker, event) => {
        // Ignore anything still queued from a worker that was stopped or replaced.
        if (app.worker !== group) return;
        try {
          // A checkpoint stays encoded until it is shown (see app.checkpoint in ui-state.js).
          if (event.data?.type === 'checkpoint') {
            if (sweep) sweepRun.running.get(event.data.index).checkpoint = event.data;
            else app.holdCheckpoint(event.data);
            return;
          }
          let data;
          try {
            data = TE.decodeWorkerMessage(event.data);
          } catch (e) {
            finishError('Unable to decode solver result: ' + e.message);
            return;
          }
          if (data.type === 'sweepStart') {
            sweepRun.running.set(data.index, {frequency: data.frequency, done: 0, checkpoint: null});
            showSweepProgress(data);
          } else if (data.type === 'progress' && sweep) {
            sweepRun.running.get(data.index).done = (data.progress.cycle - 1 + data.progress.step / data.progress.samples) / data.progress.maxPeriods;
            showSweepProgress(data);
          } else if (data.type === 'progress') {
            // The status line is a live region: rewrite it for a new cycle, otherwise only at intervals, so
            // screen readers are not flooded. The progress bar follows every message.
            const now = performance.now(), key = String(data.progress.cycle);
            if (key !== app.statusKey || now - app.statusAt >= INTERFACE.statusIntervalMs) {
              app.statusKey = key;
              app.statusAt = now;
              app.$('status').textContent = `Cycle ${data.progress.cycle}/${data.progress.maxPeriods} · step ${data.progress.step}/${data.progress.samples}${data.progress.error === null ? '' : ' · normalized error ' + app.fmt(data.progress.error, 3)}`;
            }
            app.$('runProgress').max = data.progress.maxPeriods;
            app.$('runProgress').value = data.progress.cycle - 1 + data.progress.step / data.progress.samples;
            app.$('runProgress').title = 'Part of the cycle budget used; convergence can finish earlier.';
          } else if (data.type === 'sweepPoint' || data.type === 'sweepError') {
            const {failed} = sweepRun;
            if (data.type === 'sweepPoint') try {
              app.checkResult(data.result);
            } catch (e) {
              finishError(e.message);
              return;
            }
            sweepRun.running.delete(data.index);
            const about = `Frequency ${data.index + 1}/${data.total} · ${app.fmt(data.frequency)} Hz`;
            let note = '';
            if (data.type === 'sweepError') { // the other frequencies do not depend on it
              failed.push(data);
              failed.sort((a, b) => a.index - b.index);
              note = `${about} failed: ${data.message}`;
            } else {
              app.addSweepPoint(sweep, data.result);
              app.sweepResult = sweep;
              app.refreshSweepPoints();
              app.drawBode();
            }
            if (data.result?.converged === false) note = `${about} did not converge in ${data.result.periods} cycles. Kept as unconverged (excluded from Bode); continuing.${TE.hasThermalAnchor(data.result.config) ? '' : ' ' + TE.anchorHint}`;
            if (note) app.$('status').textContent = note;
            if (sweep.results.length + failed.length < sweep.frequencies.length) {
              startPoint(worker);
              return;
            }
            // The final text replaces the note before the log, which watches the status line, can read it.
            if (note) app.log?.(data.type === 'sweepError' ? 'error' : 'warn', 'run', note);
            app.endCalculation();
            const unconverged = sweep.results.filter(r => !r.converged).length;
            if (failed.length) finishError(`Calculation failed: ${failed.length} of ${data.total} frequencies (${frequencyList(failed)}). ${failed.length > 1 ? `${app.fmt(failed[0].frequency)} Hz: ${failed[0].message} The log has the other reasons.` : failed[0].message}`);
            else app.finishSweep(unconverged ? `Sweep completed with ${unconverged} unconverged point(s), excluded from Bode.${TE.hasThermalAnchor(sweep.config) ? '' : ' ' + TE.anchorHint}` : 'Sweep completed.', true);
          } else if (data.type === 'error' && data.unconverged && app.checkpoint && !sweep) finishUnconverged(data.message);
          else if (data.type === 'error') finishError('Calculation failed: ' + data.message);else if (data.type === 'result') {
            try {
              app.checkResult(data.result);
            } catch (e) {
              finishError(e.message);
              return;
            }
            app.endCalculation();
            app.sweepResult = null;
            app.$('bodeCard').hidden = true;
            app.accept(data.result);
            app.$('badge').textContent = 'CONVERGED';
            app.$('status').textContent = 'Computed successfully. Refine the mesh and time steps to check accuracy.';
          }
        } catch (e) {
          finishError('Unable to process solver message: ' + e.message);
        }
      };
      const url = URL.createObjectURL(new Blob([TE.workerSource()], {
        type: 'text/javascript'
      }));
      try {
        const count = sweep ? TE.sweepWorkers(sweep.frequencies.length, globalThis.navigator?.hardwareConcurrency) : 1;
        while (members.length < count) members.push(new Worker(url));
      } finally { URL.revokeObjectURL(url); }
      for (const worker of members) {
        worker.onmessage = event => receive(worker, event);
        worker.onerror = e => {
          // A script that fails to load or start can report an empty message: always give readable text.
          if (app.worker === group) finishError('Worker error: ' + (e?.message || 'the solver could not start or stopped unexpectedly. Reload the page and try again.'));
        };
        worker.addEventListener('messageerror', () => {
          if (app.worker === group) finishError('Unable to read a solver message.');
        });
        if (sweep) startPoint(worker);
        else worker.postMessage(app.config);
      }
    } catch (e) {
      finishError('Unable to start: ' + e.message);
    }
  };
  app.cancelSimulation = () => {
    if (!app.busy && !app.worker) return;
    const started = !app.starting, failed = app.sweepRun?.failed ?? [];
    app.endCalculation();
    // Stopped before the model was read: the page and its results are as they were.
    if (started) app.retainResults('Stopped by user.' + (failed.length ? ` Failed before: ${frequencyList(failed)} (reasons in the log).` : ''));
    else app.$('status').textContent = 'Stopped by user before the calculation started.';
  };
  // pagehide also covers navigation and the back/forward cache. The browser owns the cursor after exit;
  // clearing the page state here ensures a restored page is idle and has no orphaned calculation.
  window.addEventListener?.('pagehide', () => {
    if (!app.busy && !app.worker) return;
    const started = !app.starting;
    app.endCalculation();
    if (!started) return;
    app.checkpoint = null;
    app.activeSweep = null;
    app.sweepRun = null;
    app.clearResults('Calculation stopped because the page was left. Run again to compute the response.');
    app.notice('Calculation stopped because the page was left.');
  });
})(globalThis.TEApp);
