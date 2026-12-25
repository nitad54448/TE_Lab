(function (app) {
  'use strict';
  app.captureResultView = function captureResultView() {
    const r = app.result, view = app.sectionView('result', r.config);
    return {
      field: app.$('field').value,
      harmonic: Number(app.$('harmonic').value),
      representation: app.$('representation').value,
      arrows: app.$('arrows').checked,
      profileField: app.$('profileField').value,
      terminalTrace: app.$('terminalTrace').value === 'current' ? 'current' : 'voltage', // only valid choices are saved
      timeFraction: r.method !== 'steady' ? Number(app.$('profileTime').value) / r.samples : 0,
      probe: app.probe,
      plane: view.plane,
      section: view.index
    };
  };
  app.restoreResultView = function restoreResultView(view, r) {
    for (const id of ['field', 'representation', 'profileField', 'terminalTrace']) app.$(id).value = view[id];
    app.$('harmonic').value = String(r.method === 'steady' ? 0 : view.harmonic);
    app.$('arrows').checked = view.arrows;
    // Set max before value: range inputs otherwise clamp the restored sample to the old max.
    app.$('profileTime').max = r.method === 'steady' ? 0 : r.samples - 1;
    app.$('profileTime').value = String(r.method === 'steady' ? 0 : Math.min(r.samples - 1, Math.round(view.timeFraction * r.samples)));
    app.probe = view.probe;
    app.$('resultPlane').value = view.plane;
    app.sectionThroughProbe();
    app.$('resultLayer').value = String(view.section + 1);
  };
  // The display choices of a freshly opened page, for a newly loaded example or project.
  app.resetResultView = function resetResultView() {
    for (const [id, value] of Object.entries({field: 'temperature', harmonic: '0', representation: 'amplitude',
      profileField: 'temperature', profileTime: '0', terminalTrace: 'voltage'})) app.$(id).value = value;
    app.$('arrows').checked = false;
    app.restoreBodeOptions({quantity: 'terminalVoltage', harmonic: 1, reference: 'drive', normalization: 'raw',
      phaseFloor: TE.defaults.resolution.bodePhase, unwrap: false, scale: 'physical', dbReference: 1,
      representation: 'polar', x: .5, y: .5, z: .5});
  };
  app.restoreBodeOptions = function restoreBodeOptions(o) {
    for (const [id, value] of Object.entries({bodeQuantity: o.quantity, bodeHarmonic: o.harmonic,
      bodeReference: o.reference, bodeNormalization: o.normalization, bodeFloor: o.phaseFloor,
      bodeUnwrap: o.unwrap ? 'unwrapped' : 'wrapped',
      bodeScale: o.scale, bodeDb: o.dbReference, bodeRepresentation: o.representation})) {
      const e = app.$(id);
      if (e.type === 'number') TE.setNumberInput(e, value); else e.value = String(value);
    }
    TE.setScaledInput(app.$('bodeX'), o.x, 2);
    TE.setScaledInput(app.$('bodeY'), o.y, 2);
    TE.setScaledInput(app.$('bodeZ'), o.z, 2);
  };
  app.importProject = async function importProject() {
    const file = app.$('projectFile').files[0];
    if (!file || app.worker || app.importingProject) return;
    if (app.exporting) { app.notice('Wait for the current ZIP export to finish, then import the project.'); app.$('projectFile').value = ''; return; }
    app.presetToken++;
    app.importingProject = true;
    const main = document.querySelector('main'), wasInert = main.inert;
    main.inert = true;
    app.$('status').textContent = 'Reading and checking project archive…';
    try {
      // Parse and validate everything before replacing the current model/results.
      const project = await TE.readProjectZip(file);
      if (!project.result) TE.solverFromConfig(project.config); // a model-only project must also build a solver
      app.config = JSON.parse(JSON.stringify(project.config));
      app.selected = 0;
      app.checkpoint = null;
      app.activeSweep = null;
      app.resetResultView(); // nothing of the model before it remains
      if (!project.result) {
        // Project without results (like an example): load the model and settings, ready to run.
        app.fill();
        app.clearResults('No results yet: this project holds the model only. Run it to compute the response.');
        app.$('elapsed').textContent = '';
        app.notice('Imported project without results. Run it to compute its response.');
        app.history?.('Import', 'PROJECT · MODEL ONLY');
        app.showPreset('custom');
        app.tab('geometry');
        return;
      }
      app.sweepResult = project.sweep;
      app.fill();
      if (project.sweep) app.restoreBodeOptions(project.bodeOptions);
      app.$('bodeCard').hidden = !project.sweep;
      if (project.sweep) {
        app.refreshSweepPoints();
        app.$('sweepPoint').value = String(project.selected);
      }
      app.accept(project.result);
      app.restoreResultView(project.view, project.result);
      app.drawResults(); app.drawProfile(); app.drawBode();
      app.$('elapsed').textContent = '';
      app.$('badge').className = (project.sweep ? project.sweep.status !== 'complete' || project.sweep.results.some(r => !r.converged) : !project.result.converged) ? 'warning' : '';
      app.$('badge').textContent = project.sweep ? 'PROJECT · SWEEP' : project.result.converged ? 'PROJECT · CONVERGED' : 'PROJECT · UNCONVERGED';
      app.$('status').textContent = project.sweep
        ? `Imported project: ${project.sweep.results.length}/${project.sweep.frequencies.length} frequency points retained (${project.sweep.status}). Saved results are ready to inspect and export.`
        : `Imported project. ${project.result.converged ? 'Converged' : 'Unconverged, provisional'} saved results are ready to inspect and export.`;
      app.history?.('Import', app.$('badge').textContent);
      app.showPreset('custom');
    } catch (error) {
      app.notice('Project import failed: ' + error.message, true);
    } finally {
      app.importingProject = false;
      main.inert = wasInert;
      app.$('projectFile').value = '';
    }
  };
})(globalThis.TEApp);
