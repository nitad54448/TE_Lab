/* One self-contained factory, executed in the page and serialized into the offline worker. */
(function (host) {
  // defaults: the constants of assets/defaults.json. compiled: the kernel of assets/kernel.js; without it every solve runs
  // in JavaScript. The worker source carries its own copies (TE.workerSource).
  function createCore(defaults, compiled = null) {
    const globalThis = {
      TE: {}
    };
    (function freeze(value) {
      for (const child of Object.values(value)) if (child && typeof child === 'object') freeze(child);
      Object.freeze(value);
    })(defaults);
    globalThis.TE.defaults = defaults;
    const {physics: PHYSICS, limits: LIMITS, solver: SOLVER, resolution: RESOLUTION, display: DISPLAY, model: MODEL} = defaults;
    /* SI units. No dependencies; shared by browser, worker and Node tests. */
    (function (TE) {
      'use strict';

      TE.assert = (ok, message) => {
        if (!ok) throw new Error(message);
      };
      // Constants as they appear in messages: 256 MiB, and 1E14 for a contrast of 1e-14.
      TE.sizeText = bytes => bytes >= 2 ** 30 ? bytes / 2 ** 30 + ' GiB' : bytes >= 2 ** 20 ? bytes / 2 ** 20 + ' MiB' : bytes / 2 ** 10 + ' KB';
      TE.powerText = value => value.toExponential().replace('e+', 'E').replace('e', 'E');
      // Largest meshes, in nodes: (Nx + 1)(Ny + 1), times Nz + 1 when the thickness is resolved. They bound the
      // run time and the memory, not the validity of the solution. A steady run solves one state; the nodes of a
      // volume are fewer links apart than those of a plane, so that the iterative solvers need fewer iterations.
      // A periodic run solves and retains every time step of every cycle, so its run time and its stored data
      // set a lower limit; the retained-data estimate may reject a mesh below it.
      TE.nodeLimits = LIMITS.nodes;
      TE.nodeLimit = (mode, c) => mode === 'periodic' ? TE.nodeLimits.periodic : c?.nz > 1 ? TE.nodeLimits.volume : TE.nodeLimits.steady;
      TE.phaseRadians = degrees => {
        TE.assert(Number.isFinite(degrees), 'Phase must be finite.');
        return degrees % 360 * Math.PI / 180;
      };
      // Hot-path checks (finite, evaluate, checkRange) build their message only when they fail: they run for
      // every node and link of every iteration, and an eager template string would be built millions of times.
      TE.finite = (x, name) => {
        if (!Number.isFinite(x)) throw new Error(`${name} must be finite.`);
        return x;
      };
      // The law of σ and of α in a material: a number stands for the value at 300 K, with the slope β or α′.
      TE.sigmaLaw = m => typeof m.sigma === 'number' ? {type: 'inverseLinear', value: m.sigma, slope: m.beta ?? 0, reference: PHYSICS.referenceTemperature} : m.sigma;
      TE.alphaLaw = m => typeof m.alpha === 'number' ? {type: 'linear', value: m.alpha, slope: m.alphaSlope ?? 0, reference: PHYSICS.referenceTemperature} : m.alpha;
      TE.law = (p, T) => {
        if (typeof p === 'function') return p(T);
        if (typeof p === 'number') return p;
        TE.assert(p && ['linear', 'inverseLinear'].includes(p.type), 'Unknown material law.');
        const v = p.value,
          slope = p.slope ?? 0,
          ref = p.reference ?? PHYSICS.referenceTemperature;
        return p.type === 'linear' ? v + slope * (T - ref) : v / (1 + slope * (T - ref));
      };
      class ThermoelectricMaterial {
        constructor({
          rho,
          Cp,
          k,
          sigma,
          alpha,
          name = 'Material',
          hall = 0,
          nernst = 0,
          righiLeduc = 0,
          magnetoresistance = 0
        }) {
          Object.assign(this, {
            rho,
            Cp,
            k,
            sigma,
            alpha,
            name,
            // Magnetic coefficients (constant): Hall R_H (m³/C), Nernst N (V/(K·T)), Righi–Leduc S (1/T)
            // and magnetoresistance m (1/T²), defined in the equation guide.
            hall,
            nernst,
            righiLeduc,
            magnetoresistance
          });
        }
        evaluate(key, T) {
          TE.assert(Number.isFinite(T) && T > 0, 'Temperature must be finite and > 0 K.');
          const v = TE.law(this[key], T);
          if (!Number.isFinite(v)) throw new Error(`${this.name}: ${key} must be finite.`);
          if (key !== 'alpha' && !(v > 0)) throw new Error(`${this.name}: ${key} must be positive; its temperature law gives ${v.toPrecision(3)} at ${T.toPrecision(4)} K.`);
          return v;
        }
        // out[i] = law(T[i]) for the listed nodes: the values and errors of evaluate, without a call per node.
        evaluateAt(key, T, nodes, out) {
          const law = this[key], count = nodes.length;
          if (!count) return;
          if (typeof law === 'number' || law?.slope === 0) {
            const v = this.evaluate(key, T[nodes[0]]);
            for (let q = 0; q < count; q++) out[nodes[q]] = v;
            return;
          }
          if (typeof law === 'function' || !['linear', 'inverseLinear'].includes(law?.type)) {
            for (let q = 0; q < count; q++) out[nodes[q]] = this.evaluate(key, T[nodes[q]]);
            return;
          }
          const {value, slope = 0, reference = PHYSICS.referenceTemperature} = law, linear = law.type === 'linear', signed = key === 'alpha';
          for (let q = 0; q < count; q++) {
            const i = nodes[q], v = linear ? value + slope * (T[i] - reference) : value / (1 + slope * (T[i] - reference));
            if (!Number.isFinite(v) || !signed && !(v > 0)) this.evaluate(key, T[i]); // throws
            out[i] = v;
          }
        }
        density(T) {
          return this.evaluate('rho', T);
        }
        heatCapacity(T) {
          return this.evaluate('Cp', T);
        }
        thermalConductivity(T) {
          return this.evaluate('k', T);
        }
        electricalConductivity(T) {
          return this.evaluate('sigma', T);
        }
        seebeck(T) {
          return this.evaluate('alpha', T);
        }
        electricalResistivity(T) {
          return 1 / this.electricalConductivity(T);
        }
      }
      TE.ThermoelectricMaterial = ThermoelectricMaterial;
      // Boundary nodes of an electrode: the test whether node i of a side of `count` cells is within its range (0…1). The
      // solver, the maps and the report figures all use it, so a drawn contact bar matches the solver's nodes.
      // A node may lie outside by less than half the last digit of the percentage of that end, so that 33.33 % reaches the
      // node at one third.
      TE.onElectrode = (count, range) => {
        const {decimals, share} = RESOLUTION.electrodeRounding, reach = end => {
          const [digits, power = 0] = TE.formatInputNumber(100 * end).split('E'), typed = (digits.split('.')[1] ?? '').length - Number(power);
          return Math.max(RESOLUTION.electrodePosition, share / 100 / 10 ** Math.max(decimals, typed));
        }, least = range[0] - reach(range[0]), most = range[1] + reach(range[1]);
        return i => i / count >= least && i / count <= most;
      };
      // First and last covered node positions on a side of `count` cells, or null when no node is covered.
      TE.electrodeExtent = (count, range) => {
        const covered = TE.onElectrode(count, range);
        let first = null, last = null;
        for (let i = 0; i <= count; i++) if (covered(i)) {
          if (first === null) first = i / count;
          last = i / count;
        }
        return first === null ? null : [first, last];
      };
    })(globalThis.TE = globalThis.TE || {});

    /* Conservative application operating envelope, not material certification. */
    (function (TE) {
      TE.resultLimits = Object.freeze({temperature: LIMITS.temperature.maximum, ...LIMITS.results});
      TE.checkRange = (value, key) => {
        const limit = TE.resultLimits[key];
        if (!(Number.isFinite(value) && Math.abs(value) <= limit && (key !== 'temperature' || value >= LIMITS.temperature.minimum))) throw new Error(`Result rejected: ${key} is outside the application operating range (${key === 'temperature' ? `${LIMITS.temperature.minimum}–${LIMITS.temperature.maximum} K` : 'absolute limit ' + limit + ' SI units'}). Check units, dimensions, excitation and material properties. No clipped result is used.`);
        return value;
      };
      // The same for every value of an array. The comparison is false for NaN.
      TE.checkRanges = (values, key) => {
        const hi = TE.resultLimits[key], lo = key === 'temperature' ? LIMITS.temperature.minimum : -hi;
        for (let i = 0; i < values.length; i++) if (!(values[i] >= lo && values[i] <= hi)) TE.checkRange(values[i], key);
      };
      // Lowest and highest value of each node over the states of a result.
      TE.nodeExtremes = rows => {
        const least = Float64Array.from(rows[0]), most = least.slice();
        for (const row of rows) for (let i = 0; i < row.length; i++) {
          if (row[i] < least[i]) least[i] = row[i];
          if (row[i] > most[i]) most[i] = row[i];
        }
        return {least, most, swing: most.reduce((swing, v, i) => Math.max(swing, (v - least[i]) / 2), 0)};
      };
      TE.allFinite = values => {
        for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) return false;
        return true;
      };
      TE.checkResult = r => {
        const periodic = r.method !== 'steady';
        for (const key of ['temperature', 'voltage', 'current', 'terminalVoltage', 'Jx', 'Jy', 'qx', 'qy', ...(r.Jz || r.qz ? ['Jz', 'qz'] : [])]) {
          const kind = key === 'terminalVoltage' ? 'voltage' : key,
            value = r[key];
          const scan = v => {
            if (Array.isArray(v)) v.forEach(scan);else TE.checkRange(v, kind);
          };
          scan(value);
        }
        if (periodic) for (const [key, orders] of Object.entries(r.harmonics)) {
          const kind = key === 'terminalVoltage' ? 'voltage' : key;
          const scan = z => {
            if (Array.isArray(z)) z.forEach(scan);else {
              TE.assert(Number.isFinite(z.re) && Number.isFinite(z.im), 'Result rejected: nonfinite harmonic.');
              TE.assert(Math.hypot(z.re, z.im) <= TE.resultLimits[kind] * 2, 'Result rejected: harmonic exceeds the application operating range.');
            }
          };
          scan(orders);
        }
        return r;
      };
    })(globalThis.TE);
    (function (TE) {
      // Peak phasors: u(t)=U0+Re(sum(Un*exp(i*n*omega*t))).
      TE.extractHarmonics = (history, count = 3) => {
        const n = history.length,
          scalar = typeof history[0] === 'number';
        TE.assert(Number.isInteger(count) && count >= 0 && n > 2 * count, 'Too few samples for requested harmonics.');
        const data = scalar ? history.map(v => [v]) : history,
          width = data[0].length;
        return Array.from({
          length: count + 1
        }, (_, k) => {
          const row = Array.from({
            length: width
          }, () => ({
            re: 0,
            im: 0
          }));
          for (let i = 0; i < n; i++) {
            const a = 2 * Math.PI * k * i / n,
              scale = (k ? 2 : 1) / n;
            for (let j = 0; j < width; j++) {
              row[j].re += data[i][j] * Math.cos(a) * scale;
              row[j].im -= data[i][j] * Math.sin(a) * scale;
            }
          }
          return scalar ? row[0] : row;
        });
      };
      // Aitken-style extrapolation of three successive cycle-start states a, b, c. Returns the shift
      // d·λ/(1 − λ) along d = c − b when the drift is geometric (0 < λ < maxRatio) along a stable
      // direction (cosine between successive drifts > minCosine); otherwise null. For models without a thermal
      // anchor: there net heating leaves a drift whose ratio approaches 1 from below, and a wider window
      // would throw such a state toward the operating limit. Anchored models use CycleJumps.
      TE.cycleExtrapolation = ([a, b, c], {
        maxRatio = SOLVER.extrapolation.maximumRatio,
        minCosine = SOLVER.extrapolation.minimumCosine
      } = {}) => {
        let d11 = 0,
          d12 = 0,
          d22 = 0;
        for (let i = 0; i < c.length; i++) {
          const d1 = b[i] - a[i],
            d2 = c[i] - b[i];
          d11 += d1 * d1;
          d12 += d1 * d2;
          d22 += d2 * d2;
        }
        if (!(d11 > 0 && d22 > 0 && Number.isFinite(d11 + d12 + d22))) return null;
        const ratio = d12 / d11,
          cosine = d12 / Math.sqrt(d11 * d22);
        if (!(ratio > 0 && ratio < maxRatio && cosine > minCosine)) return null;
        const factor = ratio / (1 - ratio);
        return {
          factor,
          shift: c.map((v, i) => (v - b[i]) * factor)
        };
      };
    })(globalThis.TE);
    /* Volume geometry: a block 0…lx, 0…ly, 0…depth along x, y, z. Its faces are named by their outward normal, −X to
       +Z (TE.faceName). The 3D view shows +X toward the user, +Y to the right and +Z up; the xy section is seen from +Z.
       In the model and in the files each face has a short key: left, right, bottom, top, back, front (TE.sides).
       Nz = 1 is the planar model of the parent program TE_3D: one node plane, nothing varies across the
       thickness. Nz ≥ 2 resolves the thickness with Nz + 1 node planes. */
    (function (TE) {
      TE.sides = Object.freeze(['left', 'right', 'bottom', 'top', 'back', 'front']);
      const faceNames = Object.freeze({left: '−X', right: '+X', bottom: '−Y', top: '+Y', back: '−Z', front: '+Z'});
      TE.faceName = side => faceNames[side] ?? String(side);
      TE.isHighFace = side => ['right', 'top', 'front'].includes(side);
      TE.layers = c => c.nz ?? 1;
      TE.isVolume = c => TE.layers(c) > 1;
      TE.nodePlanes = c => TE.isVolume(c) ? c.nz + 1 : 1;
      TE.nodeCount = c => (c.nx + 1) * (c.ny + 1) * TE.nodePlanes(c);
      TE.cellCount = c => c.nx * c.ny * TE.layers(c);
      TE.nodeIndex = (c, i, j, k) => (k * (c.ny + 1) + j) * (c.nx + 1) + i;
      TE.nodePosition = (c, node) => {
        const plane = (c.nx + 1) * (c.ny + 1), inPlane = node % plane;
        return [inPlane % (c.nx + 1), Math.floor(inPlane / (c.nx + 1)), Math.floor(node / plane)];
      };
      TE.cellPosition = (c, cell) => {
        const layer = c.nx * c.ny, inLayer = cell % layer;
        return [inLayer % c.nx, Math.floor(inLayer / c.nx), Math.floor(cell / layer)];
      };
      // Height of a node plane. The single plane of a planar model stands for the whole thickness: mid-height.
      TE.planeHeight = (c, k) => TE.isVolume(c) ? k * c.depth / c.nz : c.depth / 2;
      // Nodes of a cell: a (i, j), b (i+1, j), c (i, j+1), d (i+1, j+1), then the same four one plane further.
      TE.cellNodes = (c, cell) => {
        const [i, j, k] = TE.cellPosition(c, cell), a = TE.nodeIndex(c, i, j, k), row = c.nx + 1,
          nodes = [a, a + 1, a + row, a + row + 1];
        return TE.isVolume(c) ? [...nodes, ...nodes.map(n => n + row * (c.ny + 1))] : nodes;
      };
      // Cells that share a node: 1 to 4 in a planar model, 1 to 8 in a volume.
      TE.cellsAtNode = (c, node) => {
        const [i, j, k] = TE.nodePosition(c, node), cells = [];
        for (const kk of TE.isVolume(c) ? [k - 1, k] : [0]) for (const jj of [j - 1, j]) for (const ii of [i - 1, i])
          if (ii >= 0 && jj >= 0 && kk >= 0 && ii < c.nx && jj < c.ny && kk < TE.layers(c)) cells.push((kk * c.ny + jj) * c.nx + ii);
        return cells;
      };
      // Links of a cell as [from, to] in cell-node order, grouped by axis (0 x, 1 y, 2 z).
      const topology = (nodes, groups) => Object.freeze({
        nodes,
        links: groups.flat().length,
        perAxis: groups[0].length,
        from: groups.flat().map(l => l[0]),
        to: groups.flat().map(l => l[1]),
        axis: groups.flatMap((g, d) => g.map(() => d))
      });
      const planar = topology(4, [[[0, 1], [2, 3]], [[0, 2], [1, 3]]]),
        volume = topology(8, [[[0, 1], [2, 3], [4, 5], [6, 7]], [[0, 2], [1, 3], [4, 6], [5, 7]], [[0, 4], [1, 5], [2, 6], [3, 7]]]);
      TE.cellTopology = c => TE.isVolume(c) ? volume : planar;
      // Field components of a result: Jz and qz exist only when the thickness is resolved.
      TE.cellFields = c => TE.isVolume(c) ? ['Jx', 'Jy', 'Jz', 'qx', 'qy', 'qz'] : ['Jx', 'Jy', 'qx', 'qy'];
      TE.nodalFields = Object.freeze(['temperature', 'voltage']);
      TE.isNodal = key => TE.nodalFields.includes(key);
      TE.fieldUnit = key => key === 'temperature' ? 'K' : key === 'voltage' ? 'V' : key.startsWith('q') ? 'W/m²' : 'A/m²';
      // The two directions of a face. On ±X and ±Y the second one is z; on ±Z it is y.
      TE.faceAxes = side => ['left', 'right'].includes(side) ? ['y', 'z'] : ['bottom', 'top'].includes(side) ? ['x', 'z'] : ['x', 'y'];
      TE.faceNormal = side => ['left', 'right'].includes(side) ? 'x' : ['bottom', 'top'].includes(side) ? 'y' : 'z';
      TE.isFace = side => side === 'front' || side === 'back';
      TE.axisCells = (c, axis) => axis === 'x' ? c.nx : axis === 'y' ? c.ny : TE.layers(c);
      TE.axisLength = (c, axis) => axis === 'x' ? c.lx : axis === 'y' ? c.ly : c.depth;
      // Electrode of a model: its side and its ranges along the two directions of that side. In a planar model
      // an edge electrode covers the whole thickness.
      TE.electrodeOf = (c, name) => ({
        side: c.electrical[name + 'Side'],
        ranges: [c.electrical[name + 'Range'], TE.isVolume(c) ? c.electrical[name + 'Range2'] ?? [0, 1] : [0, 1]]
      });
      // Nodes of a side inside two ranges, in increasing order along the first direction, then the second.
      TE.faceNodes = (c, side, range = [0, 1], range2 = [0, 1]) => {
        const [first, second] = TE.faceAxes(side), n1 = TE.axisCells(c, first), n2 = TE.axisCells(c, second),
          flat = second === 'z' && !TE.isVolume(c), out = [], covered = TE.onElectrode(n1, range), covered2 = TE.onElectrode(n2, range2);
        for (let v = 0; v <= (flat ? 0 : n2); v++) {
          if (!flat && !covered2(v)) continue;
          for (let u = 0; u <= n1; u++) if (covered(u)) {
            const at = {x: 0, y: 0, z: 0, [first]: u, [second]: v};
            if (side === 'right') at.x = c.nx;
            if (side === 'top') at.y = c.ny;
            if (side === 'front' && TE.isVolume(c)) at.z = c.nz;
            out.push(TE.nodeIndex(c, at.x, at.y, at.z));
          }
        }
        return out;
      };
      // Magnetic field vector (T). The in-plane components are optional and default to 0.
      TE.fieldVector = c => [c.magneticFieldX ?? 0, c.magneticFieldY ?? 0, c.magneticField ?? 0];
      TE.fieldStrength = c => {
        const [x, y, z] = TE.fieldVector(c);
        return x || y ? Math.hypot(x, y, z) : Math.abs(z);
      };
      TE.fieldText = (c, format = String) => {
        const [x, y, z] = TE.fieldVector(c);
        return x || y ? `B = (${format(x)}, ${format(y)}, ${format(z)}) T` : `Bz = ${format(z)} T`;
      };
      // The solver reads the mesh from flat arrays; a volume has millions of links. Link k = M·c + i is link i of the
      // M links of cell c: it joins the nodes linkA[k] and linkB[k], along topology.axis[i], and its cross-section
      // and length depend on that axis only (linkArea, linkLength). cellNode[P·c + p] is node p of the P nodes of cell c.
      class VolumeMesh {
        constructor({
          nx,
          ny,
          nz = 1,
          lx,
          ly,
          depth = 1,
          materialMap
        }) {
          TE.assert(Number.isInteger(nx) && Number.isInteger(ny) && Number.isInteger(nz) && nx >= 2 && ny >= 1 && nz >= 1, 'Use at least 2 cells along x and 1 along y and z.');
          const limit = TE.nodeLimit('steady', {nz});
          TE.assert(TE.nodeCount({nx, ny, nz}) <= limit, `Maximum ${limit} nodes.`);
          TE.assert([lx, ly, depth].every(v => Number.isFinite(v) && v > 0), 'Dimensions and thickness must be positive.');
          Object.assign(this, {
            nx,
            ny,
            nz,
            lx,
            ly,
            depth
          });
          this.dx = lx / nx;
          this.dy = ly / ny;
          this.dz = depth / nz;
          const volumetric = nz > 1,
            {dx, dy, dz} = this,
            topology = this.topology = TE.cellTopology(this),
            corners = topology.nodes;
          this.n = TE.nodeCount(this);
          this.map = materialMap ?? Array(nx * ny * nz).fill(0);
          TE.assert(this.map.length === nx * ny * nz, 'Material map size does not match the grid.');
          this.x = [];
          this.y = [];
          this.z = [];
          for (let k = 0; k < TE.nodePlanes(this); k++) for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
            this.x.push(i * dx);
            this.y.push(j * dy);
            this.z.push(TE.planeHeight(this, k));
          }
          // Cross-sections of a cell normal to x, y and z. Each is shared by the parallel links of the cell
          // (two in a planar model, four in a volume).
          this.section = [dy * dz, dx * dz, dx * dy];
          const volume = dx * dy * dz,
            area = this.section.map(v => v / topology.perAxis),
            length = [dx, dy, dz];
          TE.assert([volume / corners, ...area].every(v => Number.isFinite(v) && v > 0), 'Dimensions produce zero or overflowing volumes/areas.');
          this.linkArea = area;
          this.linkLength = length;
          this.cellVolume = volume;
          this.cellCount = nx * ny * nz;
          this.linkCount = topology.links * this.cellCount;
          this.cellNode = new Int32Array(corners * this.cellCount);
          this.linkA = new Int32Array(this.linkCount);
          this.linkB = new Int32Array(this.linkCount);
          for (let c = 0, k = 0; c < this.cellCount; c++) {
            const nodes = TE.cellNodes(this, c);
            for (let p = 0; p < corners; p++) this.cellNode[corners * c + p] = nodes[p];
            for (let l = 0; l < topology.links; l++, k++) {
              this.linkA[k] = nodes[topology.from[l]];
              this.linkB[k] = nodes[topology.to[l]];
            }
          }
          // Boundary nodes with their share A of the face area. Back and front of a planar model act on the one
          // node plane, i.e. on the layer as a whole.
          this.sides = {};
          const half = (i, n) => i === 0 || i === n ? .5 : 1;
          for (const side of TE.sides) {
            const [first, second] = TE.faceAxes(side),
              n1 = TE.axisCells(this, first),
              n2 = TE.axisCells(this, second),
              flat = second === 'z' && !volumetric,
              section = this.section[{left: 0, right: 0, bottom: 1, top: 1, back: 2, front: 2}[side]];
            this.sides[side] = TE.faceNodes(this, side).map((node, i) => {
              const u = i % (n1 + 1), v = Math.floor(i / (n1 + 1));
              return {node, A: section * half(u, n1) * (flat ? 1 : half(v, n2))};
            });
          }
        }
        // The same data as one object per link and per cell, for inspection and tests. The solver does not use them.
        get links() {
          const {topology: {links: M, axis}} = this;
          return Array.from(this.linkA, (a, k) => {
            const cell = Math.floor(k / M), d = axis[k % M];
            return {a, b: this.linkB[k], m: this.map[cell], A: this.linkArea[d], L: this.linkLength[d], axis: d, cell};
          });
        }
        get cells() {
          const {topology: {nodes: P, links: M}} = this;
          return Array.from({length: this.cellCount}, (_, c) => ({
            nodes: [...this.cellNode.subarray(P * c, P * (c + 1))], m: this.map[c], volume: this.cellVolume, links: Array.from({length: M}, (_, i) => M * c + i)
          }));
        }
        electrode(side, range = [0, 1], range2 = [0, 1]) {
          const valid = r => r.length === 2 && r.every(Number.isFinite) && r[0] >= 0 && r[1] <= 1 && r[1] > r[0];
          TE.assert(this.sides[side] && valid(range) && valid(range2), 'Invalid electrode side/range.');
          TE.assert(this.nz > 1 || !TE.isFace(side), 'An electrode on the −Z or +Z face needs at least two layers (Nz ≥ 2).');
          const [first, second] = TE.faceAxes(side),
            covered = (axis, r) => {
              const extent = TE.electrodeExtent(TE.axisCells(this, axis), r);
              return extent !== null && extent[1] > extent[0];
            };
          TE.assert(covered(first, range) && (this.nz === 1 || covered(second, range2)),
            this.nz === 1 ? 'Each electrode needs at least two boundary nodes. Refine the grid or increase coverage.' : 'Each electrode needs at least two boundary nodes in each direction of its face. Refine the grid or increase coverage.');
          return TE.faceNodes(this, side, range, range2);
        }
      }
      TE.VolumeMesh = VolumeMesh;
    })(globalThis.TE);
    (function (TE) {
      // Geometric multigrid on the box grid of the mesh nodes: one V-cycle approximates the inverse of a matrix
      // that couples a node only to its (at most 26) neighbours. It is the preconditioner of the large systems.
      //  - Coarsening halves the number of cells, but only along the directions of strong coupling: a thin film is
      //    first coarsened through its thickness. Two planes that are still strongly coupled merge into one.
      //  - Interpolation follows the matrix: a removed node takes the value that balances its own row, summed over
      //    the directions that are not coarsened. The flow, not the gradient, is then continuous across a jump of
      //    conductivity. Restriction is the transpose, and each coarse matrix is the Galerkin product.
      //  - Smoothing is one Gauss–Seidel sweep down and one, in the reverse order, up: for a symmetric matrix the
      //    cycle is symmetric too, as conjugate gradients require. The coarsest system is solved directly.
      const MULTIGRID = SOLVER.linear.multigrid, SLOTS = 8, STAR = 7; // corners of a coarse cell; entries of a row without corner couplings
      const bitCount = t => (t & 1) + (t >> 1 & 1) + (t >> 2);
      // One level. Its arrays are indexed by grid position and carry a layer of unused nodes on every side, so a
      // neighbour is always at a fixed offset. `nodes`: the free nodes in increasing order.
      function makeLevel(count, spacing, isFree, star) {
        const size = count.map(n => n + 2),
          stride = [1, size[0], size[0] * size[1]],
          length = size[0] * size[1] * size[2],
          at = (i, j, k) => (i + 1) * stride[0] + (j + 1) * stride[1] + (k + 1) * stride[2],
          steps = [], nodes = [], free = new Uint8Array(length);
        for (let c = -1; c <= 1; c++) for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
          const step = [a, b, c], reach = Math.abs(a) + Math.abs(b) + Math.abs(c);
          if (star ? reach <= 1 : step.every((v, d) => !v || count[d] > 1)) steps.push(step);
        }
        let index = 0;
        for (let k = 0; k < count[2]; k++) for (let j = 0; j < count[1]; j++) for (let i = 0; i < count[0]; i++) if (isFree(index++)) {
          const n = at(i, j, k);
          free[n] = 1;
          nodes.push(n);
        }
        return {count, spacing, stride, length, at, steps, free, nodes: Int32Array.from(nodes),
          offsets: Int32Array.from(steps, s => s[0] * stride[0] + s[1] * stride[1] + s[2] * stride[2]),
          width: steps.length, middle: (steps.length - 1) / 2,
          x: new Float64Array(length), b: new Float64Array(length), r: new Float64Array(length)};
      }
      // The next coarser level, with the interpolation pattern `up` from it to the level `f`.
      // type: bit d is set where the node was removed along direction d. Its value comes from 2^(number of bits)
      // coarse nodes: target[start[n]] and following.
      function coarsen(f) {
        const strength = f.spacing.map((h, d) => f.count[d] > 1 ? 1 / h ** 2 : 0),
          strongest = Math.max(...strength),
          along = strength.map(v => v > 0 && v >= MULTIGRID.strongCoupling * strongest),
          map = [], removed = [];
        for (let d = 0; d < 3; d++) {
          const n = f.count[d];
          map[d] = Int32Array.from({length: n}, (_, i) => along[d] ? i >> 1 : i);
          removed[d] = Uint8Array.from({length: n}, (_, i) => along[d] ? i & 1 : 0);
          // The last node of a direction is kept, except when only two are left.
          if (removed[d][n - 1] && n > 2) {
            removed[d][n - 1] = 0;
            map[d][n - 1] = n >> 1;
          }
        }
        const count = map.map(m => m[m.length - 1] + 1), kept = new Uint8Array(count[0] * count[1] * count[2]),
          type = new Uint8Array(f.length), base = [];
        for (let k = 0; k < f.count[2]; k++) for (let j = 0; j < f.count[1]; j++) for (let i = 0; i < f.count[0]; i++) {
          const n = f.at(i, j, k);
          type[n] = removed[0][i] | removed[1][j] << 1 | removed[2][k] << 2;
          if (type[n] === 0) kept[map[0][i] + count[0] * (map[1][j] + count[1] * map[2][k])] = f.free[n];
          base.push(n, map[0][i], map[1][j], map[2][k]);
        }
        const c = makeLevel(count, f.spacing.map((h, d) => along[d] ? 2 * h : h), index => kept[index], false),
          corner = Int32Array.from({length: SLOTS}, (_, bits) => (bits & 1) * c.stride[0] + (bits >> 1 & 1) * c.stride[1] + (bits >> 2) * c.stride[2]),
          // corners[t]: the corners used by a node of type t; place[t][bits]: position of a corner in that list.
          corners = Array.from({length: SLOTS}, (_, t) => Array.from({length: SLOTS}, (_, bits) => bits).filter(bits => (bits & ~t) === 0)),
          place = corners.map(list => Array.from({length: SLOTS}, (_, bits) => list.indexOf(bits))),
          start = new Int32Array(f.length + 1), target = [];
        for (let n = 0, q = 0; n < f.length; n++) {
          start[n] = target.length;
          if (base[q] !== n) continue;
          if (f.free[n]) for (const bits of corners[type[n]]) target.push(c.at(base[q + 1], base[q + 2], base[q + 3]) + corner[bits]);
          q += 4;
        }
        start[f.length] = target.length;
        // For a node of type t, the neighbour s seen along the coarsened directions only: offset, and the corner bits it sets.
        const seen = Array.from({length: SLOTS}, (_, t) => f.steps.map(step => {
          const s = step.map((v, d) => t >> d & 1 ? v : 0);
          return {offset: s[0] * f.stride[0] + s[1] * f.stride[1] + s[2] * f.stride[2], bits: (s[0] > 0) | (s[1] > 0) << 1 | (s[2] > 0) << 2};
        }));
        // Position in a coarse row of a neighbour at a given distance in memory.
        const reach = c.stride[0] + c.stride[1] + c.stride[2], column = new Int32Array(2 * reach + 1).fill(-1);
        c.offsets.forEach((offset, s) => column[reach + offset] = s);
        const byType = [1, 2, 3].map(bits => f.nodes.filter(n => bitCount(type[n]) === bits));
        c.up = {type, start, target: Int32Array.from(target), corners, place, seen, byType, reach, column};
        return c;
      }
      // Levels of a mesh with a set of fixed nodes. star: the matrix has no couplings across cell diagonals.
      // spacing: cell sizes that express the strength of the couplings; those of the mesh for an isotropic conductivity.
      function layout(mesh, fixed, star, spacing = [mesh.dx, mesh.dy, mesh.dz]) {
        const levels = [makeLevel([mesh.nx + 1, mesh.ny + 1, TE.nodePlanes(mesh)], spacing, node => !fixed.has(node), star)];
        while (levels.at(-1).nodes.length > MULTIGRID.directUnknowns && levels.at(-1).count.some(n => n > 1)) levels.push(coarsen(levels.at(-1)));
        return {levels, fine: levels[0]};
      }
      // Arrays of one matrix on these levels. Fill A[0] (rows of `width` entries, without the couplings to fixed
      // nodes), then call build.
      const allocate = ({levels}) => ({
        A: levels.map(l => new Float64Array(l.width * l.length)),
        inverse: levels.map(l => new Float64Array(l.length)),
        weight: levels.map(l => l.up ? new Float64Array(l.up.target.length) : null),
        rounding: levels.map(l => new Float64Array(l.length)), // of the entries of each row
        direct: null
      });
      // A node takes part of its value from each coarse neighbour, in proportion to the couplings. In a conductor whose
      // couplings along the removed direction lead through an insulator, they are differences of far larger entries and can be
      // nothing but rounding: weights from them would spoil the convergence. Such a node takes the value of one neighbour, the
      // one that conducts worst. Its own couplings are lost beside those of the conductor, so it takes over the part of the
      // conductor. Shares from both sides would tie the materials there to each other.
      function interpolate(f, c, A, weight, rounding) {
        const {type, start, corners, place, seen, byType} = c.up, {width, middle} = f;
        weight.fill(0);
        for (const n of f.nodes) if (type[n] === 0) weight[start[n]] = 1;
        // Nodes removed along one direction first: those removed along two or three interpolate from them.
        for (const list of byType) for (const n of list) {
          const t = type[n], o = width * n, first = start[n], noise = width * rounding[n];
          let own = 0, neighbours = 0, least = Infinity, worst = 0;
          for (let s = 0; s < width; s++) {
            const a = A[o + s];
            if (a === 0) continue;
            const {offset, bits} = seen[t][s];
            if (offset === 0) {
              own += a;
              continue;
            }
            neighbours -= a;
            const m = n + offset, from = corners[type[m]], diagonal = A[width * m + middle];
            for (let e = start[m]; e < start[m + 1]; e++) weight[first + place[t][from[e - start[m]] | bits]] -= a * weight[e];
            if (diagonal < least) {
              least = diagonal;
              worst = s;
            }
          }
          let sum = Math.max(own, neighbours);
          if (sum <= noise && least < Infinity) {
            const {offset, bits} = seen[t][worst], m = n + offset, from = corners[type[m]];
            weight.fill(0, first, start[n + 1]);
            for (let e = start[m]; e < start[m + 1]; e++) weight[first + place[t][from[e - start[m]] | bits]] = weight[e];
            sum = 1;
          }
          for (let e = first; e < start[n + 1]; e++) weight[e] = sum > 0 ? weight[e] / sum : 0;
        }
      }
      function galerkin(f, c, A, weight, C, rounding, coarseRounding) {
        const {start, target, reach, column} = c.up, {width, offsets} = f,
          sum = new Float64Array(c.length), marked = new Uint8Array(c.length), touched = new Int32Array(c.length);
        C.fill(0);
        coarseRounding.fill(0);
        for (const n of f.nodes) {
          let m = 0;
          for (let s = 0; s < width; s++) {
            const a = A[width * n + s];
            if (a === 0) continue;
            const g = n + offsets[s];
            for (let e = start[g]; e < start[g + 1]; e++) {
              if (weight[e] === 0) continue;
              const j = target[e];
              if (!marked[j]) {
                marked[j] = 1;
                sum[j] = 0;
                touched[m++] = j;
              }
              sum[j] += a * weight[e];
            }
          }
          for (let e = start[n]; e < start[n + 1]; e++) {
            const w = weight[e], i = target[e];
            coarseRounding[i] += Math.abs(w) * rounding[n];
            if (w !== 0) for (let q = 0; q < m; q++) C[c.width * i + column[reach + touched[q] - i]] += w * sum[touched[q]];
          }
          for (let q = 0; q < m; q++) marked[touched[q]] = 0;
        }
      }
      // Dense LU factors of the coarsest matrix. The tie of an enclosed conductor to its surroundings can be lost in the
      // rounding of the matrix. What is left as a pivot is then rounding: that node takes no part, its value stays 0.
      function factor(l, A) {
        const n = l.nodes.length, M = new Float64Array(n * n), position = new Int32Array(l.length).fill(-1);
        l.nodes.forEach((node, i) => position[node] = i);
        l.nodes.forEach((node, i) => {
          for (let s = 0; s < l.width; s++) {
            const j = position[node + l.offsets[s]];
            if (j >= 0) M[i * n + j] = A[l.width * node + s];
          }
        });
        const own = Float64Array.from({length: n}, (_, k) => M[k * n + k]);
        for (let k = 0; k < n; k++) {
          if (!(M[k * n + k] > n * Number.EPSILON * own[k])) M[k * n + k] = Infinity;
          for (let i = k + 1; i < n; i++) {
            const f = M[i * n + k] /= M[k * n + k];
            if (f !== 0) for (let j = k + 1; j < n; j++) M[i * n + j] -= f * M[k * n + j];
          }
        }
        return M;
      }
      function build({levels}, values) {
        const {A, weight, rounding} = values, {nodes, width, middle} = levels[0];
        for (const n of nodes) rounding[0][n] = Number.EPSILON * A[0][width * n + middle];
        levels.forEach((l, q) => {
          if (q) {
            interpolate(levels[q - 1], l, A[q - 1], weight[q], rounding[q - 1]);
            galerkin(levels[q - 1], l, A[q - 1], weight[q], A[q], rounding[q - 1], rounding[q]);
          }
          for (const n of l.nodes) values.inverse[q][n] = 1 / (A[q][l.width * n + l.middle] || Infinity); // 0 as in factor()
        });
        values.direct = factor(levels.at(-1), A.at(-1));
        return values;
      }
      function solveDirectly({nodes, x, b}, M) {
        const n = nodes.length;
        for (let i = 0; i < n; i++) {
          let s = b[nodes[i]];
          for (let j = 0; j < i; j++) s -= M[i * n + j] * x[nodes[j]];
          x[nodes[i]] = s;
        }
        for (let i = n - 1; i >= 0; i--) {
          let s = x[nodes[i]];
          for (let j = i + 1; j < n; j++) s -= M[i * n + j] * x[nodes[j]];
          x[nodes[i]] = s / M[i * n + i];
        }
      }
      // Sweep down from x = 0, then the residual: every equation was satisfied when its node was visited, so
      // what remains comes from the nodes visited later.
      function smoothDown({nodes, width, middle, offsets, stride: [, sy, sz], x, b, r}, A, inverse) {
        const count = nodes.length;
        if (width === STAR) {
          for (let q = 0; q < count; q++) {
            const n = nodes[q], o = STAR * n;
            x[n] = (b[n] - A[o] * x[n - sz] - A[o + 1] * x[n - sy] - A[o + 2] * x[n - 1]) * inverse[n];
          }
          for (let q = 0; q < count; q++) {
            const n = nodes[q], o = STAR * n;
            r[n] = -(A[o + 4] * x[n + 1] + A[o + 5] * x[n + sy] + A[o + 6] * x[n + sz]);
          }
          return;
        }
        for (let q = 0; q < count; q++) {
          const n = nodes[q], o = width * n;
          let v = b[n];
          for (let s = 0; s < middle; s++) v -= A[o + s] * x[n + offsets[s]];
          x[n] = v * inverse[n];
        }
        for (let q = 0; q < count; q++) {
          const n = nodes[q], o = width * n;
          let v = 0;
          for (let s = middle + 1; s < width; s++) v -= A[o + s] * x[n + offsets[s]];
          r[n] = v;
        }
      }
      function smoothUp({nodes, width, middle, offsets, stride: [, sy, sz], x, b}, A, inverse) {
        for (let q = nodes.length - 1; q >= 0; q--) {
          const n = nodes[q], o = width * n;
          let v = b[n];
          if (width === STAR) v -= A[o] * x[n - sz] + A[o + 1] * x[n - sy] + A[o + 2] * x[n - 1] + A[o + 4] * x[n + 1] + A[o + 5] * x[n + sy] + A[o + 6] * x[n + sz];
          else {
            for (let s = 0; s < middle; s++) v -= A[o + s] * x[n + offsets[s]];
            for (let s = middle + 1; s < width; s++) v -= A[o + s] * x[n + offsets[s]];
          }
          x[n] = v * inverse[n];
        }
      }
      // One V-cycle: levels[q].x ≈ A⁻¹·levels[q].b.
      function cycle(levels, values, q = 0) {
        const l = levels[q];
        if (q === levels.length - 1) return solveDirectly(l, values.direct);
        const c = levels[q + 1], {start, target} = c.up, weight = values.weight[q + 1], {nodes, x, r} = l, {x: cx, b: cb} = c, count = nodes.length;
        smoothDown(l, values.A[q], values.inverse[q]);
        cb.fill(0);
        for (let i = 0; i < count; i++) {
          const n = nodes[i];
          for (let e = start[n]; e < start[n + 1]; e++) cb[target[e]] += weight[e] * r[n];
        }
        cycle(levels, values, q + 1);
        for (let i = 0; i < count; i++) {
          const n = nodes[i];
          let v = 0;
          for (let e = start[n]; e < start[n + 1]; e++) v += weight[e] * cx[target[e]];
          x[n] += v;
        }
        smoothUp(l, values.A[q], values.inverse[q]);
      }
      // out ≈ A⁻¹·v for vectors numbered like the free nodes of the mesh.
      const apply = ({levels, fine: {nodes, x, b}}, values, v, out) => {
        for (let i = 0; i < nodes.length; i++) b[nodes[i]] = v[i];
        cycle(levels, values);
        for (let i = 0; i < nodes.length; i++) out[i] = x[nodes[i]];
      };
      // out = A·v, same numbering.
      const multiply = ({fine: {nodes, x, width, offsets}}, {A: [A]}, v, out) => {
        for (let i = 0; i < nodes.length; i++) x[nodes[i]] = v[i];
        for (let i = 0; i < nodes.length; i++) {
          const n = nodes[i], o = width * n;
          let sum = 0;
          for (let s = 0; s < width; s++) sum += A[o + s] * x[n + offsets[s]];
          out[i] = sum;
        }
      };
      TE.multigrid = {layout, allocate, build, apply, multiply};
    })(globalThis.TE);
    (function (TE) {
      const below = (values, limit) => {
        for (let i = 0; i < values.length; i++) if (values[i] < limit) return true;
        return false;
      };
      // Cache only topology and work buffers: conductances and boundary values are rebuilt.
      const layouts = new WeakMap();
      function graphLayout(mesh, fixed) {
        let cache = layouts.get(mesh);
        if (!cache) layouts.set(mesh, cache = new Map());
        const key = [...fixed.keys()].sort((a, b) => a - b).join(',');
        if (cache.has(key)) return cache.get(key);
        const idx = new Int32Array(mesh.n).fill(-1),
          free = [];
        for (let i = 0; i < mesh.n; i++) if (!fixed.has(i)) {
          idx[i] = free.length;
          free.push(i);
        }
        // Free-node numbers of the two ends of each link, −1 at a fixed node.
        const {linkA, linkB, linkCount, topology} = mesh, endA = linkA.map(node => idx[node]), endB = linkB.map(node => idx[node]);
        // Flat typed arrays of the edges joining two free nodes: the hot matrix-vector product then avoids
        // per-link array destructuring and boundary tests. An interior edge carries two parallel half-face
        // links, one from each adjacent cell: they share one entry (innerEdge maps each link to its edge),
        // whose conductance is their sum, which nearly halves the product.
        const inner = [],
          innerEdge = [],
          edgeA = [],
          edgeB = [],
          edges = new Int32Array(3 * mesh.n).fill(-1); // edge leaving each node along each axis
        for (let l = 0; l < linkCount; l++) {
          if (endA[l] < 0 || endB[l] < 0) continue;
          const slot = 3 * Math.min(linkA[l], linkB[l]) + topology.axis[l % topology.links];
          if (edges[slot] < 0) {
            edges[slot] = edgeA.length;
            edgeA.push(endA[l]);
            edgeB.push(endB[l]);
          }
          inner.push(l);
          innerEdge.push(edges[slot]);
        }
        const layout = {
          free,
          endA,
          endB,
          innerLink: Int32Array.from(inner),
          innerEdge: Int32Array.from(innerEdge),
          innerA: Int32Array.from(edgeA),
          innerB: Int32Array.from(edgeB),
          innerG: new Float64Array(edgeA.length)
        };
        for (const name of ['D', 'anchor', 'b', 'x', 'r', 'z', 'p', 'Ap']) layout[name] = new Float64Array(free.length);
        // Bounded cache for callers that repeatedly change boundary-node selections.
        if (cache.size >= SOLVER.linear.cachedLayouts) cache.delete(cache.keys().next().value);
        cache.set(key, layout);
        return layout;
      }
      // Multigrid hierarchy for the matrix with diagonal D and edges layout.innerG. A stored one is reused while
      // every conductance, and every coupling to a fixed value, has changed by nearly the same factor: if the
      // factors lie between s and c·s, so does the ratio of the two matrices, and the condition number of the
      // preconditioned system grows at most by c. The electrical and thermal systems can share a layout, hence
      // more than one stored hierarchy.
      function hierarchy(layout, mesh, fixed) {
        const {innerA, innerB, innerG, D} = layout, edges = innerG.length, anchor = layout.anchor.slice();
        if (!layout.grid) {
          const grid = layout.grid = TE.multigrid.layout(mesh, fixed, true), {nodes, width, offsets} = grid.fine;
          layout.stored = [];
          // Entries of each edge in the rows of its two nodes.
          layout.entryA = Int32Array.from(innerA, (a, k) => width * nodes[a] + offsets.indexOf(nodes[innerB[k]] - nodes[a]));
          layout.entryB = Int32Array.from(innerB, (b, k) => width * nodes[b] + offsets.indexOf(nodes[innerA[k]] - nodes[b]));
        }
        const {coefficientDrift, storedHierarchies} = SOLVER.linear.multigrid,
          usable = ({G, anchor: old}) => {
            let lo = Infinity, hi = 0;
            const inRange = (now, then) => {
              if (now === 0 && then === 0) return true;
              const ratio = now / then;
              if (ratio < lo) lo = ratio;
              if (ratio > hi) hi = ratio;
              return hi <= coefficientDrift * lo;
            };
            for (let k = 0; k < edges; k++) if (!inRange(innerG[k], G[k])) return false;
            for (let i = 0; i < anchor.length; i++) if (!inRange(anchor[i], old[i])) return false;
            return true;
          },
          found = layout.stored.findIndex(usable);
        if (found >= 0) return {anchor, values: layout.stored[found].values};
        const {grid, entryA, entryB} = layout, {nodes, width, middle} = grid.fine,
          values = layout.stored.length < storedHierarchies ? TE.multigrid.allocate(grid) : layout.stored.shift().values, // the oldest
          [A] = values.A;
        for (let i = 0; i < nodes.length; i++) A[width * nodes[i] + middle] = D[i];
        for (let k = 0; k < edges; k++) A[entryA[k]] = A[entryB[k]] = -innerG[k];
        layout.stored.push({G: Float64Array.from(innerG), anchor, values: TE.multigrid.build(grid, values)});
        return {anchor, values};
      }
      // maxIter: by default a few times the number of unknowns, with a minimum for small meshes. Conjugate gradients
      // carry information one link per iteration, so a strip of N cells between its electrodes needs at
      // least N iterations (in exact arithmetic at most one per unknown); a fixed limit rejected long meshes.
      // atMost: after so many iterations, or when rounding ends them, the solution reached is returned, not an error.
      // Each iteration improves it.
      TE.graphSolve = (mesh, conductance, diagonal, rhs, fixed, {
        rtol = SOLVER.linear.relativeTolerance,
        maxIter,
        atMost,
        initial
      } = {}) => {
        TE.assert(Number.isFinite(rtol) && rtol > 0 && rtol < 1, 'Linear relative tolerance must satisfy 0 < rtol < 1.');
        TE.assert(maxIter === undefined || Number.isInteger(maxIter) && maxIter > 0, 'Linear iteration limit must be positive.');
        TE.assert(conductance.length === mesh.linkCount && TE.allFinite(conductance) && !below(conductance, Number.MIN_VALUE), 'Invalid face conductance.');
        TE.assert(!initial || initial.length === mesh.n && TE.allFinite(initial), 'Invalid linear initial guess.');
        TE.assert(rhs.length === mesh.n && diagonal.length === mesh.n && TE.allFinite(rhs) && TE.allFinite(diagonal) && !below(diagonal, 0), 'Invalid linear coefficients.');
        for (const [i, v] of fixed) TE.assert(Number.isInteger(i) && i >= 0 && i < mesh.n && Number.isFinite(v), 'Invalid fixed boundary value.');
        const limit = atMost ?? maxIter ?? Math.max(SOLVER.linear.conjugateGradients.minimumIterations, SOLVER.linear.conjugateGradients.iterationsPerUnknown * (mesh.n - fixed.size)),
          solved = TE.kernel.solve(mesh, conductance, diagonal, rhs, fixed, {rtol, limit, initial, partial: Boolean(atMost)});
        if (solved) return solved;
        const layout = graphLayout(mesh, fixed), {
          free,
          endA,
          endB,
          innerLink,
          innerEdge,
          innerA,
          innerB,
          innerG,
          D,
          anchor, // of each row: its sum, what ties the node to fixed values
          b,
          x,
          r,
          z,
          p,
          Ap
        } = layout;
        const {linkA, linkB, linkCount} = mesh, out = new Float64Array(mesh.n);
        let highest = 0; // of the fixed values
        for (const [i, v] of fixed) {
          out[i] = v;
          highest = Math.max(highest, Math.abs(v));
        }
        const nf = free.length;
        if (!nf) return out;
        for (let k = 0; k < nf; k++) {
          const i = free[k];
          D[k] = anchor[k] = diagonal[i];
          b[k] = rhs[i];
          x[k] = initial ? initial[i] : 0;
        }
        let least = Infinity; // conductance
        for (let l = 0; l < linkCount; l++) {
          const a = endA[l],
            bb = endB[l],
            g = conductance[l];
          if (g > 0 && (a >= 0 || bb >= 0)) least = Math.min(least, g);
          if (a >= 0) {
            D[a] += g;
            if (bb < 0) {
              anchor[a] += g;
              b[a] += g * out[linkB[l]];
            }
          }
          if (bb >= 0) {
            D[bb] += g;
            if (a < 0) {
              anchor[bb] += g;
              b[bb] += g * out[linkA[l]];
            }
          }
        }
        for (const d of D) TE.assert(d > 0 && Number.isFinite(d), 'Unanchored or invalid system.');
        // Jacobi-weighted residual norm √(rᵀD⁻¹r) = √(r·z). The unweighted norm is dominated by
        // high-conductance rows (Cu) and stopped before low-conductance regions were resolved.
        let bDb = 0;
        for (let i = 0; i < nf; i++) bDb += b[i] * b[i] / D[i];
        // Zero right-hand side: the SPD system has the exact solution 0. Returning it directly keeps
        // warm starts safe (a nonzero guess could never meet a zero relative target).
        if (bDb === 0) {
          free.forEach(node => out[node] = 0);
          return out;
        }
        const ni = innerG.length;
        innerG.fill(0);
        for (let k = 0; k < innerLink.length; k++) innerG[innerEdge[k]] += conductance[innerLink[k]];
        const multiply = v => {
          for (let i = 0; i < nf; i++) Ap[i] = D[i] * v[i];
          for (let k = 0; k < ni; k++) {
            const a = innerA[k],
              bb = innerB[k],
              g = innerG[k];
            Ap[a] -= g * v[bb];
            Ap[bb] -= g * v[a];
          }
        };
        const dot = (a, b) => {
          let v = 0;
          for (let i = 0; i < nf; i++) v += a[i] * b[i];
          return v;
        };
        const target = rtol * Math.max(Math.sqrt(bDb), SOLVER.linear.conjugateGradients.smallestNorm);
        let iteration = 0, norm = Infinity;
        // From differences, g·(x_a − x_b): in D·x − Σ g·x the large terms cancel and leave rounding noise.
        const trueResidual = () => {
          for (let k = 0; k < nf; k++) r[k] = rhs[free[k]] - diagonal[free[k]] * x[k];
          for (let l = 0; l < linkCount; l++) {
            const a = endA[l], bb = endB[l];
            if (a < 0 && bb < 0) continue;
            const flow = conductance[l] * ((a < 0 ? out[linkA[l]] : x[a]) - (bb < 0 ? out[linkB[l]] : x[bb]));
            if (a >= 0) r[a] -= flow;
            if (bb >= 0) r[bb] += flow;
          }
        };
        const residual = () => {
          trueResidual();
          let sum = 0;
          for (let i = 0; i < nf; i++) sum += r[i] * (r[i] / D[i]);
          norm = Math.sqrt(sum);
        };
        // Conjugate gradients from the current x and r, up to a total number of iterations. Returns false when the
        // matrix is not positive definite to rounding.
        const descend = stop => {
          if (norm <= target || iteration >= stop) return true;
          for (let i = 0; i < nf; i++) p[i] = z[i] = r[i] / D[i];
          let rz = dot(r, z);
          while (norm > target && iteration < stop) {
            iteration++;
            multiply(p);
            const den = dot(p, Ap);
            if (!(den > 0 && Number.isFinite(den))) return false;
            const step = rz / den;
            for (let i = 0; i < nf; i++) {
              x[i] += step * p[i];
              r[i] -= step * Ap[i];
              z[i] = r[i] / D[i];
            }
            const next = dot(r, z),
              beta = next / rz;
            for (let i = 0; i < nf; i++) p[i] = z[i] + beta * p[i];
            rz = next;
            norm = Math.sqrt(Math.max(rz, 0));
          }
          return true;
        };
        // The same with one multigrid cycle as preconditioner, for the systems that are hard for D⁻¹, among them thin
        // films. Their couplings through the thickness can exceed those along the film a million times, and two
        // precautions keep the error along the film small as well:
        //  - Flows are computed from differences, g·(x_a − x_b). In D·x − Σ g·x the large terms cancel and leave
        //    rounding noise (10⁻⁶ K in a 1 µm film, more than the nonlinear iteration tolerates). Each pass starts from the
        //    true residual, until that one meets the tolerance or no longer improves.
        //  - √(r·z) must meet the tolerance too. It measures the error in the energy norm, relative to that of x.
        //  - z, about the error of each value, must be small beside the largest value. Neither norm sees an error inside
        //    poor material, for example the one that starting values keep from a system with other conductances.
        const descendMultigrid = (stop, {anchor, values}) => {
          const cycle = () => TE.multigrid.apply(layout.grid, values, r, z),
            multiplyDifferences = () => {
              for (let i = 0; i < nf; i++) Ap[i] = anchor[i] * p[i];
              for (let k = 0; k < ni; k++) {
                const a = innerA[k], bb = innerB[k], flow = innerG[k] * (p[a] - p[bb]);
                Ap[a] += flow;
                Ap[bb] -= flow;
              }
            },
            weighted = () => {
              let sum = 0;
              for (let i = 0; i < nf; i++) sum += r[i] * r[i] / D[i];
              return Math.sqrt(sum);
            },
            energyTarget = () => Math.max(target, rtol * Math.sqrt(Math.max(dot(x, b), 0))),
            settled = () => {
              let most = highest, change = 0;
              for (let i = 0; i < nf; i++) {
                most = Math.max(most, Math.abs(x[i]));
                change = Math.max(change, Math.abs(z[i]));
              }
              return change <= Math.max(rtol, SOLVER.linear.multigrid.cycleTolerance) * most;
            };
          for (let last = Infinity;;) {
            trueResidual();
            norm = weighted();
            if (!Number.isFinite(norm)) return false;
            cycle();
            let rz = dot(r, z);
            const error = Math.sqrt(Math.max(rz, 0));
            // Accepted at the tolerance, or at the rounding level: this pass met it, but the true residual stays above.
            if (norm <= target && error <= energyTarget() && settled()) return true;
            if (!(norm <= last * SOLVER.linear.multigrid.passReduction)) {
              norm = Math.min(norm, target);
              return true;
            }
            last = norm;
            p.set(z);
            for (;;) {
              if (iteration >= stop) return false;
              iteration++;
              multiplyDifferences();
              const den = dot(p, Ap);
              if (!(den > 0 && Number.isFinite(den))) return false;
              const step = rz / den;
              for (let i = 0; i < nf; i++) {
                x[i] += step * p[i];
                r[i] -= step * Ap[i];
              }
              cycle();
              const next = dot(r, z),
                beta = next / rz;
              rz = next;
              if (weighted() <= target && Math.sqrt(Math.max(rz, 0)) <= energyTarget() && settled()) break;
              for (let i = 0; i < nf; i++) p[i] = z[i] + beta * p[i];
            }
          }
        };
        const proceed = stop => {
          if (!descend(stop) && !atMost) throw Object.assign(new Error('The conjugate gradients found no solution.'), {unresolved: true});
        };
        residual();
        TE.assert(Number.isFinite(target) && Number.isFinite(norm), 'Linear system exceeds the finite numerical range.');
        // Jacobi preconditioning is cheapest for easy systems: small meshes, the time steps of a periodic run, good
        // starting values. Beyond jacobiIterations multigrid takes over; the next solve of this layout then starts
        // with it, until a solve proves easy again. The first solve of a large mesh, without a starting value, starts with it too.
        const {jacobiIterations, maximumIterations, easyIterations, immediateUnknowns, immediateSpread, doubtfulIterations} = SOLVER.linear.multigrid;
        // The weighted residual does not see the potential of a conductor enclosed by far poorer ones: an error e there
        // leaves only e times the ratio of the conductances. Such systems always pass the energy test of the multigrid
        // stage. A node tied to a fixed value itself, or to the heat it stores in a time step, is not in doubt.
        let most = 0, anchors = 0;
        for (let k = 0; k < nf; k++) {
          if (D[k] > immediateSpread * anchor[k]) most = Math.max(most, D[k]);
          anchors += anchor[k];
        }
        const doubtful = most > immediateSpread * Math.min(least, anchors);
        layout.hard ??= nf > immediateUnknowns && !initial;
        if (!layout.hard && !doubtful) proceed(Math.min(limit, jacobiIterations));
        if ((norm > target || doubtful) && iteration < limit) {
          const before = iteration,
            sound = descendMultigrid(Math.min(limit, iteration + (doubtful ? doubtfulIterations : maximumIterations)), hierarchy(layout, mesh, fixed));
          layout.hard = iteration - before > easyIterations;
          if (!sound) {
            // Not expected; the plain iteration then finishes the solve.
            if (!TE.allFinite(x)) x.fill(0);
            residual();
            proceed(limit);
          }
        }
        if (!((norm <= target || atMost) && TE.allFinite(x))) throw Object.assign(new Error(`Sparse linear solver did not converge to a finite result in ${limit} iterations.`), {iterationLimit: true});
        free.forEach((node, i) => out[node] = x[i]);
        return out;
      };
    })(globalThis.TE);
    /* The compiled kernel (kernel/kernel.rs, WebAssembly with SIMD): the conjugate gradients of TE.graphSolve and the banded
       LU, two to four times faster than in JavaScript. A call returns null when the kernel is not available or has not
       reached the solution; the JavaScript solver then does the work and words the errors. */
    (function (TE) {
      let wasm, // exports of the module; null when it cannot run here; undefined before the first use
        owner = null, // the mesh whose data fill the memory: one at a time
        epoch = 0; // changes when the memory is released
      const grids = new Map(), bands = new Map(), // by fixed nodes
        floats = (at, length) => new Float64Array(wasm.memory.buffer, at, length),
        integers = (at, length) => new Int32Array(wasm.memory.buffer, at, length),
        bytes = (at, length) => new Uint8Array(wasm.memory.buffer, at, length),
        release = mesh => {
          owner = mesh;
          epoch++;
          grids.clear();
          bands.clear();
          wasm?.reset();
        };
      // Runs `work` with the memory of the kernel reserved for the mesh. The module is started at the first use: the page
      // itself solves nothing.
      const use = (mesh, work) => {
        try {
          if (wasm === undefined) wasm = compiled && typeof WebAssembly === 'object' && typeof atob === 'function'
            ? new WebAssembly.Instance(new WebAssembly.Module(Uint8Array.from(atob(compiled.module), c => c.charCodeAt(0)))).exports : null;
          if (!wasm) return null;
          if (owner !== mesh || grids.size + bands.size > SOLVER.linear.cachedLayouts) release(mesh);
          return work();
        } catch {
          // No SIMD in this browser, or out of memory: JavaScript for the rest of the run.
          wasm = null;
          release(null);
          return null;
        }
      };
      function createGrid(mesh, fixed, hard) {
        const {topology: t} = mesh, planes = TE.nodePlanes(mesh), {strongCoupling, directUnknowns} = SOLVER.linear.multigrid,
          mask = wasm.alloc(mesh.n), free = bytes(mask, mesh.n).fill(1);
        for (const i of fixed.keys()) free[i] = 0;
        const grid = wasm.create(mesh.nx + 1, mesh.ny + 1, planes, mesh.dx, mesh.dy, mesh.dz, mask, planes > 1 ? 1 : 0, strongCoupling, directUnknowns, hard ? 1 : 0),
          corner = wasm.alloc(t.links), axis = wasm.alloc(t.links); // lower end and direction of each link of a cell
        bytes(corner, t.links).set(t.from.map((p, i) => Math.min(p, t.to[i])));
        bytes(axis, t.links).set(t.axis);
        return {grid, corner, axis, values: wasm.compact_values(grid), conductances: wasm.conductances(grid)};
      }
      TE.kernel = {
        available: () => Boolean(use(owner, () => true)),
        // The arguments of TE.graphSolve, already checked.
        solve: (mesh, conductance, diagonal, rhs, fixed, {rtol, limit, initial, partial}) => fixed.size === mesh.n ? null : use(mesh, () => {
          const {jacobiIterations, maximumIterations, easyIterations, passReduction, cycleTolerance, coefficientDrift, immediateUnknowns, immediateSpread, doubtfulIterations} = SOLVER.linear.multigrid,
            key = [...fixed.keys()].sort((a, b) => a - b).join(',');
          if (!grids.has(key)) grids.set(key, createGrid(mesh, fixed, mesh.n - fixed.size > immediateUnknowns && !initial));
          const {grid, corner, axis, values, conductances} = grids.get(key),
            load = (data, store) => {
              floats(values, mesh.n).set(data);
              store(grid);
            };
          floats(conductances, mesh.linkCount).set(conductance);
          wasm.load_cond(grid, mesh.topology.links, corner, axis);
          load(diagonal, wasm.load_diag);
          load(rhs, wasm.load_rhs);
          const start = initial ? Float64Array.from(initial) : new Float64Array(mesh.n);
          for (const [i, v] of fixed) start[i] = v;
          load(start, wasm.load_x);
          const ended = wasm.assemble(grid) && wasm.solve(grid, rtol, SOLVER.linear.conjugateGradients.smallestNorm, limit, jacobiIterations, maximumIterations, easyIterations, passReduction, cycleTolerance, coefficientDrift, immediateSpread, doubtfulIterations);
          if (ended !== 1 && !(ended === 2 && partial)) return null;
          wasm.read_x(grid);
          const out = floats(values, mesh.n).slice();
          return TE.allFinite(out) ? out : null;
        }),
        // Storage for a banded matrix of n rows of `width` entries, half-bandwidth kl. Each key has one place, which its next matrix
        // overwrites: solve then returns false.
        band: (mesh, key, n, width, kl) => use(mesh, () => {
          if (!bands.has(key)) bands.set(key, {matrix: wasm.alloc(Float64Array.BYTES_PER_ELEMENT * n * width), pivots: wasm.alloc(Int32Array.BYTES_PER_ELEMENT * n),
            upper: wasm.alloc(Int32Array.BYTES_PER_ELEMENT * n), rhs: wasm.alloc(Float64Array.BYTES_PER_ELEMENT * n), uses: 0});
          const place = bands.get(key), {matrix, pivots, upper, rhs} = place, own = [epoch, ++place.uses];
          return {
            A: floats(matrix, n * width).fill(0),
            // rightmost: last column of each row that can hold a nonzero. Returns 1, 0 for a singular matrix, −1 for a nonfinite one.
            factorize: rightmost => use(mesh, () => {
              integers(upper, n).set(rightmost);
              return wasm.band_factor(matrix, n, kl, width, pivots, upper);
            }),
            solve: b => {
              if (!wasm || own[0] !== epoch || own[1] !== place.uses) return false;
              floats(rhs, n).set(b);
              wasm.band_solve(matrix, n, kl, width, pivots, upper, rhs);
              b.set(floats(rhs, n));
              return true;
            }
          };
        })
      };
    })(globalThis.TE);
    (function (TE) {
      // Solver of the non-symmetric systems of the magnetic model (Hall, Righi–Leduc, Ettingshausen).
      // Direct: banded Gaussian elimination with partial pivoting, about n·w² operations, exact at any Hall
      // angle. Free nodes are numbered along the shorter mesh directions, so a cell couples rows at most w
      // apart: min(nx, ny) + 2 in a planar model, but the size of a whole cross-section in a volume. Meshes
      // beyond directWork operations use BiCGStab instead, preconditioned by multigrid, or by an incomplete LU
      // factorization where multigrid stalls (Hall angles far above 1).
      TE.directWork = SOLVER.linear.directWork;
      TE.usesDirectSolver = c => {
        const [p, q] = [c.nx + 1, c.ny + 1, TE.isVolume(c) ? c.nz + 1 : 1].sort((a, b) => a - b), w = p * q + p + 1;
        return TE.nodeCount(c) * w * w <= TE.directWork;
      };
      TE.nonsymmetricSolverName = c => TE.usesDirectSolver(c) ? 'banded LU' : 'multigrid-BiCGStab';
      const layouts = new WeakMap();
      function cached(mesh, fixed, kind, build) {
        let cache = layouts.get(mesh);
        if (!cache) layouts.set(mesh, cache = new Map());
        const key = kind + [...fixed.keys()].sort((a, b) => a - b).join(',');
        if (cache.has(key)) return cache.get(key);
        const layout = build();
        if (cache.size >= SOLVER.linear.cachedLayouts) cache.delete(cache.keys().next().value);
        cache.set(key, layout);
        return layout;
      }
      const bandLayout = (mesh, fixed) => cached(mesh, fixed, 'band', () => {
        const counts = [mesh.nx + 1, mesh.ny + 1, TE.nodePlanes(mesh)],
          pos = new Int32Array(mesh.n).fill(-1),
          order = [],
          // Outer loop over the direction with most nodes, inner loop over the one with fewest.
          [inner, middle, outer] = [2, 0, 1].sort((a, b) => counts[a] - counts[b]),
          at = [0, 0, 0];
        for (at[outer] = 0; at[outer] < counts[outer]; at[outer]++) for (at[middle] = 0; at[middle] < counts[middle]; at[middle]++) for (at[inner] = 0; at[inner] < counts[inner]; at[inner]++) {
          const node = TE.nodeIndex(mesh, ...at);
          if (!fixed.has(node)) {
            pos[node] = order.length;
            order.push(node);
          }
        }
        let w = 0;
        const {cellNode, topology: {nodes: P}} = mesh;
        for (let c = 0; c < cellNode.length; c += P) {
          let lo = Infinity, hi = -1;
          for (let p = 0; p < P; p++) {
            const at = pos[cellNode[c + p]];
            if (at < 0) continue;
            lo = Math.min(lo, at);
            hi = Math.max(hi, at);
          }
          if (hi >= 0) w = Math.max(w, hi - lo);
        }
        return {pos, order, w};
      });
      // cellMatrices: P² entries per cell (P = 4 or 8 nodes), row-major over the nodes of mesh.cellNode. Entry (p, q) is
      // the outflow at node p per volt (or kelvin) at node q. diagonal: extra term per node.
      // Returns solve(rhs, fixedValues, options): one factorization serves any number of right-hand sides.
      // options {initial, rtol} matter only to the iterative solver, which sets solve.iterative.
      // purpose: systems of different purposes keep their factorizations at the same time.
      TE.cellSystem = (mesh, cellMatrices, diagonal, fixed, purpose = '') => {
        const P = mesh.topology.nodes;
        TE.assert(cellMatrices.length === P * P * mesh.cellCount && diagonal.length === mesh.n, 'Invalid cell system.');
        return TE.usesDirectSolver(mesh) ? bandedSystem(mesh, cellMatrices, diagonal, fixed, purpose) : iterativeSystem(mesh, cellMatrices, diagonal, fixed);
      };
      function bandedSystem(mesh, cellMatrices, diagonal, fixed, purpose) {
        const {pos, order, w} = bandLayout(mesh, fixed),
          P = mesh.topology.nodes,
          n = order.length,
          kl = w,
          W = 3 * w + 1,
          kernel = TE.kernel.band(mesh, purpose + [...fixed.keys()].join(','), n, W, kl),
          A = kernel ? kernel.A : new Float64Array(n * W),
          couplings = [];
        // Row r stores columns r − kl … r + 2·kl (the upper kl diagonals take the pivoting fill-in).
        // `upper[r]` tracks the rightmost column in row r that can hold a nonzero, avoiding work on empty fill-in slots.
        const upper = new Int32Array(n);
        for (let r = 0; r < n; r++) {
          A[r * W + kl] += diagonal[order[r]];
          upper[r] = r;
        }
        for (let c = 0; c < mesh.cellCount; c++) {
          for (let p = 0; p < P; p++) {
            const row = pos[mesh.cellNode[P * c + p]];
            if (row < 0) continue;
            for (let q = 0; q < P; q++) {
              const v = cellMatrices[P * (P * c + p) + q];
              if (v === 0) continue;
              const node = mesh.cellNode[P * c + q],
                col = pos[node];
              if (col >= 0) {
                A[row * W + col - row + kl] += v;
                if (col > upper[row]) upper[row] = col;
              } else couplings.push(row, node, v);
            }
          }
        }
        // Scaled to a unit diagonal, as the iterative solvers do. Otherwise the pivoting exchanges the row of an insulator with
        // that of a conductor beside it, and the potential inside the insulator is lost.
        const scale = Float64Array.from(order, (_, r) => A[r * W + kl] > 0 ? 1 / Math.sqrt(A[r * W + kl]) : 1);
        for (let r = 0; r < n; r++) for (let c = Math.max(0, r - kl); c <= upper[r]; c++) A[r * W + c - r + kl] *= scale[r] * scale[c];
        const again = () => bandedSystem(mesh, cellMatrices, diagonal, fixed, purpose), singular = 'Singular linear system: check that the domain is anchored.';
        let substitute, repeated = null;
        if (kernel) {
          const status = kernel.factorize(upper);
          if (status === null) return again(); // the kernel has stopped: in JavaScript
          TE.assert(status !== -1, 'Linear system exceeds the finite numerical range.');
          TE.assert(status === 1, singular);
          substitute = kernel.solve;
        } else {
          TE.assert(A.every(Number.isFinite), 'Linear system exceeds the finite numerical range.');
          substitute = factorizeBand(A, n, kl, W, upper, singular);
        }
        return (rhs, fixedValues) => {
          if (repeated) return repeated(rhs, fixedValues);
          const b = new Float64Array(n);
          for (let r = 0; r < n; r++) b[r] = rhs[order[r]];
          for (let i = 0; i < couplings.length; i += 3) b[couplings[i]] -= couplings[i + 2] * fixedValues.get(couplings[i + 1]);
          for (let r = 0; r < n; r++) b[r] *= scale[r];
          if (!substitute(b)) {
            // Another matrix has taken the place of these factors in the kernel.
            repeated = again();
            return repeated(rhs, fixedValues);
          }
          const out = new Float64Array(mesh.n);
          for (const [node, v] of fixedValues) out[node] = v;
          for (let r = 0; r < n; r++) out[order[r]] = b[r] * scale[r];
          TE.assert(out.every(Number.isFinite), 'Linear solve produced a nonfinite result.');
          return out;
        };
      }
      // LU factors in place of the banded matrix A. Returns the function that replaces a right-hand side by its solution.
      function factorizeBand(A, n, kl, W, upper, singular) {
        const piv = new Int32Array(n);
        for (let k = 0; k < n; k++) {
          const last = Math.min(n - 1, k + kl),
            kBase = k * W - k + kl;
          let p = k,
            best = Math.abs(A[k * W + kl]);
          for (let r = k + 1; r <= last; r++) {
            const v = Math.abs(A[r * W + k - r + kl]);
            if (v > best) {
              best = v;
              p = r;
            }
          }
          TE.assert(best > 0, singular);
          piv[k] = p;
          if (p !== k) {
            const swapEnd = Math.max(upper[k], upper[p]),
              pBase = p * W - p + kl;
            for (let c = k; c <= swapEnd; c++) {
              const t = A[kBase + c];
              A[kBase + c] = A[pBase + c];
              A[pBase + c] = t;
            }
            const u = upper[k];
            upper[k] = upper[p];
            upper[p] = u;
          }
          const uk = upper[k],
            pivot = A[k * W + kl];
          for (let r = k + 1; r <= last; r++) {
            const rBase = r * W - r + kl,
              ir = rBase + k,
              f = A[ir] / pivot;
            A[ir] = f;
            if (f !== 0) {
              if (uk > upper[r]) upper[r] = uk;
              for (let c = k + 1; c <= uk; c++) A[rBase + c] -= f * A[kBase + c];
            }
          }
        }
        return b => {
          for (let k = 0; k < n; k++) {
            const p = piv[k];
            if (p !== k) {
              const t = b[k];
              b[k] = b[p];
              b[p] = t;
            }
            const bk = b[k],
              last = Math.min(n - 1, k + kl);
            if (bk !== 0) for (let r = k + 1; r <= last; r++) b[r] -= A[r * W + k - r + kl] * bk;
          }
          for (let k = n - 1; k >= 0; k--) {
            const uk = upper[k],
              kBase = k * W - k + kl;
            let s = b[k];
            for (let c = k + 1; c <= uk; c++) s -= A[kBase + c] * b[c];
            b[k] = s / A[k * W + kl];
          }
          return true;
        };
      }
      // Sparse rows of the free nodes: each couples to the (at most 27) free nodes of its surrounding cells.
      const sparseLayout = (mesh, fixed) => cached(mesh, fixed, 'sparse', () => {
        const pos = new Int32Array(mesh.n).fill(-1), order = [], P = mesh.topology.nodes;
        for (let node = 0; node < mesh.n; node++) if (!fixed.has(node)) {
          pos[node] = order.length;
          order.push(node);
        }
        const n = order.length, start = new Int32Array(n + 1), columns = [];
        for (let r = 0; r < n; r++) {
          const [i, j, k] = TE.nodePosition(mesh, order[r]);
          for (let kk = k - 1; kk <= k + 1; kk++) for (let jj = j - 1; jj <= j + 1; jj++) for (let ii = i - 1; ii <= i + 1; ii++) {
            if (ii < 0 || jj < 0 || kk < 0 || ii > mesh.nx || jj > mesh.ny || kk >= TE.nodePlanes(mesh)) continue;
            const col = pos[TE.nodeIndex(mesh, ii, jj, kk)];
            if (col >= 0) columns.push(col); // increasing, as nodes are numbered x first, then y, then z
          }
          start[r + 1] = columns.length;
        }
        const column = Int32Array.from(columns), diagonalAt = new Int32Array(n),
          slot = new Int32Array(P * P * mesh.cellCount).fill(-1); // entry of each cell-matrix element
        const find = (r, col) => {
          for (let s = start[r]; s < start[r + 1]; s++) if (column[s] === col) return s;
          return -1;
        };
        for (let r = 0; r < n; r++) diagonalAt[r] = find(r, r);
        for (let c = 0; c < mesh.cellCount; c++) {
          for (let p = 0; p < P; p++) for (let q = 0; q < P; q++) {
            const row = pos[mesh.cellNode[P * c + p]], col = pos[mesh.cellNode[P * c + q]];
            if (row >= 0 && col >= 0) slot[P * (P * c + p) + q] = find(row, col);
          }
        }
        return {pos, order, start, column, diagonalAt, slot};
      });
      // Operators of a cell system scaled to a unit diagonal: multiply(v, out) and precondition(v, out). Unknowns
      // are the free nodes in increasing order, for both preconditioners.
      const stalled = new WeakSet(); // meshes on which multigrid failed: later systems start with ILU
      // Cell sizes at which an isotropic material would have the couplings of this matrix. A strong field along one axis
      // lowers the conductivity across it by 1 + (R_H·σ·B)²: the cells then act as if they were short along the field.
      // The coupling along an axis is the flow through a cell under a unit difference; geometric mean over the cells.
      function effectiveSpacing({topology: {nodes: P, to, axis}, cellCount}, cellMatrices) {
        const upper = [0, 1, 2].map(d => {
            const v = Array(P).fill(0);
            axis.forEach((a, i) => { if (a === d) v[to[i]] = 1; });
            return v;
          }), logarithm = [0, 0, 0];
        for (let c = 0; c < cellCount; c++) for (let d = 0; d < 3; d++) {
          let flow = 0;
          for (let p = 0; p < P; p++) if (upper[d][p]) for (let q = 0; q < P; q++) if (upper[d][q]) flow += cellMatrices[P * (P * c + p) + q];
          logarithm[d] += Math.log2(flow) / cellCount;
        }
        return logarithm.map(v => 2 ** ((logarithm[0] - v) / 2)); // relative to the x axis
      }
      function multigridOperators(mesh, cellMatrices, diagonal, fixed, scale) {
        const effective = effectiveSpacing(mesh, cellMatrices), spacing = effective.every(Number.isFinite) ? effective : undefined,
          // Matrices whose couplings compare alike share their levels.
          kind = 'multigrid' + (spacing ? spacing.map(v => Math.round(2 * Math.log2(v))) : '') + ':',
          grid = cached(mesh, fixed, kind, () => TE.multigrid.layout(mesh, fixed, false, spacing)),
          {nodes, width, middle, offsets, free} = grid.fine,
          values = TE.multigrid.allocate(grid), [A] = values.A, P = mesh.topology.nodes, n = nodes.length,
          position = node => { const [i, j, k] = TE.nodePosition(mesh, node); return grid.fine.at(i, j, k); },
          corner = Array.from(mesh.cellNode.subarray(0, P), position), entry = [];
        for (let p = 0; p < P; p++) for (let q = 0; q < P; q++) entry.push(offsets.indexOf(corner[q] - corner[p]));
        for (let node = 0; node < mesh.n; node++) if (!fixed.has(node)) A[width * position(node) + middle] = diagonal[node];
        for (let c = 0; c < mesh.cellCount; c++) {
          const shift = position(mesh.cellNode[P * c + 0]) - corner[0];
          for (let p = 0; p < P; p++) {
            const row = corner[p] + shift;
            if (free[row]) for (let q = 0; q < P; q++) if (free[corner[q] + shift]) A[width * row + entry[P * p + q]] += cellMatrices[P * (P * c + p) + q];
          }
        }
        TE.multigrid.build(grid, values);
        const scaled = new Float64Array(n);
        return {
          multiply(v, out) {
            for (let i = 0; i < n; i++) scaled[i] = v[i] * scale[i];
            TE.multigrid.multiply(grid, values, scaled, out);
            for (let i = 0; i < n; i++) out[i] *= scale[i];
          },
          precondition(v, out) {
            for (let i = 0; i < n; i++) scaled[i] = v[i] / scale[i];
            TE.multigrid.apply(grid, values, scaled, out);
            for (let i = 0; i < n; i++) out[i] /= scale[i];
          }
        };
      }
      function incompleteOperators(mesh, cellMatrices, diagonal, fixed, scale) {
        const settings = SOLVER.linear.bicgstab,
          {order, start, column, diagonalAt, slot} = sparseLayout(mesh, fixed),
          n = order.length, A = new Float64Array(column.length);
        for (let r = 0; r < n; r++) A[diagonalAt[r]] += diagonal[order[r]];
        for (let e = 0; e < slot.length; e++) if (slot[e] >= 0) A[slot[e]] += cellMatrices[e];
        for (let r = 0; r < n; r++) for (let s = start[r]; s < start[r + 1]; s++) A[s] *= scale[r] * scale[column[s]];
        const LU = Float64Array.from(A), where = new Int32Array(n).fill(-1);
        for (let r = 0; r < n; r++) {
          for (let s = start[r]; s < start[r + 1]; s++) where[column[s]] = s;
          for (let s = start[r]; s < diagonalAt[r]; s++) {
            const k = column[s], f = LU[s] /= LU[diagonalAt[k]];
            if (f !== 0) for (let t = diagonalAt[k] + 1; t < start[k + 1]; t++) if (where[column[t]] >= 0) LU[where[column[t]]] -= f * LU[t];
          }
          for (let s = start[r]; s < start[r + 1]; s++) where[column[s]] = -1;
          if (!(Math.abs(LU[diagonalAt[r]]) > settings.smallestPivot && Number.isFinite(LU[diagonalAt[r]]))) throw Object.assign(new Error('The incomplete factorization broke down: the Hall angle or the conductivity contrast is too large for the iterative solver. Reduce the mesh so that the direct solver applies.'), {field: true});
        }
        const multiply = (v, out) => {
          for (let r = 0; r < n; r++) {
            let sum = 0;
            for (let s = start[r]; s < start[r + 1]; s++) sum += A[s] * v[column[s]];
            out[r] = sum;
          }
        };
        const precondition = (v, out) => {
          for (let r = 0; r < n; r++) {
            let sum = v[r];
            for (let s = start[r]; s < diagonalAt[r]; s++) sum -= LU[s] * out[column[s]];
            out[r] = sum;
          }
          for (let r = n - 1; r >= 0; r--) {
            let sum = out[r];
            for (let s = diagonalAt[r] + 1; s < start[r + 1]; s++) sum -= LU[s] * out[column[s]];
            out[r] = sum / LU[diagonalAt[r]];
          }
        };
        return {multiply, precondition};
      }
      // BiCGStab, right-preconditioned, on the system scaled to a unit diagonal. The residual norm is therefore the
      // Jacobi-weighted one of the conjugate-gradient solver, with the same default tolerance.
      function iterativeSystem(mesh, cellMatrices, diagonal, fixed) {
        const settings = SOLVER.linear.bicgstab, P = mesh.topology.nodes, order = [], couplings = [],
          pos = new Int32Array(mesh.n).fill(-1), own = Float64Array.from(diagonal);
        for (let node = 0; node < mesh.n; node++) if (!fixed.has(node)) {
          pos[node] = order.length;
          order.push(node);
        }
        TE.assert(cellMatrices.every(Number.isFinite), 'Linear system exceeds the finite numerical range.');
        for (let c = 0; c < mesh.cellCount; c++) {
          for (let p = 0; p < P; p++) {
            const row = pos[mesh.cellNode[P * c + p]];
            if (row < 0) continue;
            own[mesh.cellNode[P * c + p]] += cellMatrices[P * (P * c + p) + p];
            for (let q = 0; q < P; q++) {
              const v = cellMatrices[P * (P * c + p) + q];
              if (v !== 0 && pos[mesh.cellNode[P * c + q]] < 0) couplings.push(row, mesh.cellNode[P * c + q], v);
            }
          }
        }
        const n = order.length, scale = Float64Array.from(order, node => {
          TE.assert(own[node] > 0 && Number.isFinite(own[node]), 'Singular linear system: check that the domain is anchored.');
          return 1 / Math.sqrt(own[node]);
        });
        const incomplete = () => incompleteOperators(mesh, cellMatrices, diagonal, fixed, scale);
        let coarse = !stalled.has(mesh),
          operators = coarse ? multigridOperators(mesh, cellMatrices, diagonal, fixed, scale) : incomplete();
        const dot = (a, b) => {
          let v = 0;
          for (let i = 0; i < n; i++) v += a[i] * b[i];
          return v;
        };
        // atMost: as in TE.graphSolve. It is the iterate with the smallest residual, because rounding can make the iteration
        // diverge. The later solves then keep their preconditioner.
        // The last iteration must have left all values nearly unchanged. The residual alone does not see an error inside poor
        // material, for example the one that starting values keep from a system with other conductances.
        const solve = (rhs, fixedValues, {initial, rtol = SOLVER.linear.relativeTolerance, atMost} = {}) => {
          const settled = Math.max(rtol, SOLVER.linear.multigrid.cycleTolerance);
          const b = new Float64Array(n), x = new Float64Array(n), r = new Float64Array(n), p = new Float64Array(n), reached = atMost ? new Float64Array(n) : x,
            v = new Float64Array(n), s = new Float64Array(n), t = new Float64Array(n), y = new Float64Array(n), z = new Float64Array(n);
          for (let i = 0; i < n; i++) b[i] = rhs[order[i]];
          for (let i = 0; i < couplings.length; i += 3) b[couplings[i]] -= couplings[i + 2] * fixedValues.get(couplings[i + 1]);
          for (let i = 0; i < n; i++) b[i] *= scale[i];
          const size = Math.sqrt(dot(b, b)), target = rtol * size,
            finish = () => {
              const out = new Float64Array(mesh.n);
              for (const [node, value] of fixedValues) out[node] = value;
              for (let i = 0; i < n; i++) out[order[i]] = reached[i] * scale[i];
              TE.assert(out.every(Number.isFinite), 'Linear solve produced a nonfinite result.');
              return out;
            };
          let least = size;
          const keep = left => {
            if (!atMost || left >= least) return;
            least = left;
            reached.set(x);
          };
          TE.assert(Number.isFinite(size), 'Linear system exceeds the finite numerical range.');
          if (size === 0) return finish();
          const begin = () => {
            for (let i = 0; i < n; i++) x[i] = initial ? initial[order[i]] / scale[i] : 0;
          };
          begin();
          // The recursive residual drifts from the true one: when it meets the tolerance, the true residual is
          // recomputed, and the iteration restarts from it until that one is met too (to within rounding).
          let iteration = 0;
          const iterate = maxIter => {
            const {multiply, precondition} = operators;
            // The true residual at the last restart; whether the recursive one met the tolerance since; whether the values settled.
            let last = Infinity, met = false, steady = false;
            for (let restart = 0; restart < settings.restarts; restart++) {
              multiply(x, r);
              for (let i = 0; i < n; i++) r[i] = b[i] - r[i];
              const left = Math.sqrt(dot(r, r)),
                // As with conjugate gradients: a pass that no longer lowers the true residual has reached the rounding level.
                stopped = left > SOLVER.linear.multigrid.passReduction * last;
              keep(left);
              if (left <= Math.max(target, settings.roundingOfRightHandSide * size, settings.roundingOfSolution * Math.sqrt(dot(x, x)))) {
                if (steady || stopped || !left) return true;
              } else if (met && stopped && left <= SOLVER.linear.changeTolerance * size) return true;
              last = left;
              const shadow = Float64Array.from(r);
              let rho = dot(r, r);
              p.set(r);
              while (iteration++ < maxIter) {
                precondition(p, y);
                multiply(y, v);
                const alpha = rho / dot(shadow, v);
                if (!Number.isFinite(alpha)) break;
                for (let i = 0; i < n; i++) s[i] = r[i] - alpha * v[i];
                precondition(s, z);
                multiply(z, t);
                const tt = dot(t, t), omega = tt > 0 ? dot(t, s) / tt : 0;
                let change = 0, most = 0;
                for (let i = 0; i < n; i++) {
                  const step = alpha * y[i] + omega * z[i];
                  x[i] += step;
                  r[i] = s[i] - omega * t[i];
                  change = Math.max(change, Math.abs(step * scale[i]));
                  most = Math.max(most, Math.abs(x[i] * scale[i]));
                }
                const next = dot(shadow, r), beta = next / rho * (alpha / omega), left = Math.sqrt(dot(r, r));
                keep(left);
                met = left <= settings.innerTargetFraction * target;
                steady = change <= settled * most;
                if (met && steady || !Number.isFinite(beta) || Math.abs(next) < settings.breakdown * size * size) break;
                rho = next;
                for (let i = 0; i < n; i++) p[i] = r[i] + beta * (p[i] - omega * v[i]);
              }
              if (iteration >= maxIter || atMost) break;
            }
            return Boolean(atMost) && (met || !solve.multigridOnly);
          };
          if (coarse) {
            if (iterate(SOLVER.linear.multigrid.maximumBicgstab)) return finish();
            // The caller has a better remedy than ILU: see VolumeSolver.electric.
            if (solve.multigridOnly) throw Object.assign(new Error('Multigrid does not converge.'), {field: true});
            stalled.add(mesh);
            coarse = false;
            operators = incomplete();
            iteration = 0;
            begin();
          }
          if (iterate(atMost ?? Math.max(settings.minimumIterations, n))) return finish();
          throw Object.assign(new Error(`Sparse linear solver did not converge to a finite result in ${iteration} iterations.`), {iterationLimit: true, field: true});
        };
        solve.iterative = true;
        return solve;
      }
    })(globalThis.TE);
    (function (TE) {
      // Value of an input at the time t, or its mean over a cycle, for t = null.
      TE.boundarySignal = (s, t, f) => {
        if (typeof s === 'number') return TE.finite(s, 'Boundary');
        TE.assert(s && typeof s === 'object' && !Array.isArray(s), 'Invalid boundary signal.');
        for (const k of ['bias', 'amplitude', 'phase']) if (s[k] !== undefined) TE.assert(typeof s[k] === 'number' && Number.isFinite(s[k]), 'Boundary ' + k + ' must be a finite number.');
        return TE.finite((s.bias ?? 0) + (t === null ? 0 : (s.amplitude ?? 0) * Math.cos(2 * Math.PI * f * t + TE.phaseRadians(s.phase ?? 0))), 'Boundary');
      };
      const differs = (a, b) => {
        if (a.length !== b.length) return true;
        for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
        return false;
      };
      const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      // Transport tensors of the magnetic model, three weights per cell link: the flow along a link of axis d is
      //   I = w[d]·f + Σ_{d' ≠ d} w[d']·f̄_d',
      // f its own longitudinal field and f̄_d' the cell average over the links of axis d'. At uniform cell
      // temperature the averages keep the antisymmetric (Hall) part dissipation-free and the symmetric part positive.
      // sign(d, d') = +1 for x→y, y→z, z→x and −1 for the reverse; the third axis carries the field component.
      const sign = (d, e) => e === (d + 1) % 3 ? 1 : -1;
      // Cell matrix from the link weights: outflow at each cell node per unit potential at each cell node.
      function addCellMatrix({topology: {nodes: P, links: M, perAxis, from, to, axis}, linkLength}, w, c, out, root) {
        const o = P * P * c;
        for (let k = 0; k < M; k++) for (let m = 0; m < M; m++) {
          if (m !== k && axis[m] === axis[k]) continue;
          const weight = w[3 * (M * c + k) + axis[m]] / (m === k ? 1 : perAxis) / linkLength[axis[m]] * (root ? root[M * c + k] * root[M * c + m] : 1);
          if (weight === 0) continue;
          out[o + P * from[k] + from[m]] += weight;
          out[o + P * from[k] + to[m]] -= weight;
          out[o + P * to[k] + from[m]] -= weight;
          out[o + P * to[k] + to[m]] += weight;
        }
      }
      // Flows of all links for node values x, plus base[k] when given.
      function cellFlows({topology: {links: M, perAxis, axis}, cellCount, linkCount, linkA, linkB, linkLength}, w, x, base) {
        const out = new Float64Array(linkCount),
          f = new Float64Array(M),
          mean = new Float64Array(3);
        for (let c = 0; c < cellCount; c++) {
          mean.fill(0);
          for (let k = 0; k < M; k++) {
            f[k] = (x[linkA[M * c + k]] - x[linkB[M * c + k]]) / linkLength[axis[k]];
            mean[axis[k]] += f[k] / perAxis;
          }
          for (let k = 0; k < M; k++) {
            const o = 3 * (M * c + k), d = axis[k], e = (d + 1) % 3, g = (d + 2) % 3;
            out[M * c + k] = (base ? base[M * c + k] : 0) + w[o + d] * f[k] + w[o + e] * mean[e] + w[o + g] * mean[g];
          }
        }
        return out;
      }
      const largest = values => {
        let most = 0;
        for (let i = 0; i < values.length; i++) most = Math.max(most, Math.abs(values[i]));
        return most;
      };
      const norm = values => {
        let sum = 0;
        for (let i = 0; i < values.length; i++) sum += values[i] * values[i];
        return Math.sqrt(sum);
      };
      // a + factor·b, element by element, and the norm of it.
      const plus = (a, b, factor = 1) => {
        const sum = new Float64Array(a.length);
        for (let i = 0; i < sum.length; i++) sum[i] = a[i] + factor * b[i];
        return sum;
      };
      const normOfSum = (a, b, factor) => {
        let sum = 0;
        for (let i = 0; i < a.length; i++) {
          const v = a[i] + factor * b[i];
          sum += v * v;
        }
        return Math.sqrt(sum);
      };
      // What the link currents I leave open at each node: the current that arrives minus the current that leaves.
      const openCurrents = ({n, linkA, linkB, linkCount}, I) => {
        const open = new Float64Array(n);
        for (let k = 0; k < linkCount; k++) {
          open[linkA[k]] -= I[k];
          open[linkB[k]] += I[k];
        }
        return open;
      };
      // The sum over the links of the current times the potential difference.
      const linkSum = ({linkA, linkB, linkCount}, I, V) => {
        let sum = 0;
        for (let k = 0; k < linkCount; k++) sum += I[k] * (V[linkA[k]] - V[linkB[k]]);
        return sum;
      };
      // Solves a small dense system whose matrix has a positive definite symmetric part. An unknown that depends on those
      // before it stays 0.
      const solveSmall = (matrix, rhs) => {
        const n = rhs.length, unit = matrix.map((row, i) => row[i] > 0 ? 1 / Math.sqrt(row[i]) : 0),
          A = matrix.map((row, i) => row.map((v, j) => v * unit[i] * unit[j])), x = rhs.map((v, i) => v * unit[i]);
        for (let k = 0; k < n; k++) {
          if (!(A[k][k] > n * Number.EPSILON)) A[k][k] = Infinity;
          for (let i = k + 1; i < n; i++) {
            const f = A[i][k] / A[k][k];
            if (!f) continue;
            for (let j = k; j < n; j++) A[i][j] -= f * A[k][j];
            x[i] -= f * x[k];
          }
        }
        for (let k = n; k--;) {
          for (let j = k + 1; j < n; j++) x[k] -= A[k][j] * x[j];
          x[k] /= A[k][k];
        }
        return x.map((v, i) => v * unit[i]);
      };
      // The solution V of an electrical system and its link currents, corrected. The currents that a solver leaves open at the
      // nodes can hide large errors: in a thin layer they are its rounding times the conductance across the layer, and not small
      // against the currents along it. Solving again for the open currents removes them.
      // The potential of a conductor enclosed by insulating material is off by its net current divided by its tie, the small
      // conductance around it, and no solver sees that beside the conductances inside it. Therefore one node of each such
      // conductor is held in every solve, and the conductors are moved separately: a shift is the change of all potentials
      // that follows when one of them moves by 1 V as a whole. The combination of the shifts that leaves no net currents is the
      // solution of a small system.
      // The error is judged by the passes. off is the largest potential that the open currents mean at a single node or
      // conductor; whole regions can be off by far more, and a pass shows by how much: it changes the potentials by reach·off.
      // The largest reach of the passes counts; a pass that moves nothing shows none. For the first solution, which no pass has
      // judged yet, it is reachMargin times the largest one of the earlier systems or, where that is larger, times spread: about
      // the reach of the most weakly tied group of nodes that is not held. The same holds when the shifts have been renewed, and
      // after a pass that leaves more than leftOpen of the open currents that it was to remove: the solver does not find what
      // is still wrong.
      // doubt: the least error of a state, whatever the reach is. For the first solution it is what shifts of the last system
      // have moved, as an unknown part of that is wrong; then, for each state, what the next pass has changed in it.
      // The passes end when the open currents are below limit·scale(link currents) and the error is below
      // potentials·span(potentials), or when several in a row lower neither the open currents nor off. The best state is then
      // the one with the smallest error or, where that is within the tolerance, with the smallest open currents. A state is
      // refused when its error or its open currents are still large; such a one is the best only if all are refused.
      // system: see VolumeSolver.electricalSystem. base: link currents at zero potential.
      function corrected(mesh, system, V, base, scale = norm, span = largest) {
        const {solve, flows, limit, potentials, electrodes, fixed, conductors, ties, stiffness, former, reached, spread} = system, {n} = mesh, kind = base ? 'base' : 'unit',
          {refusal, progress, idlePasses, maximumIterations, shiftReduction, reachMargin, leftOpen} = SOLVER.linear.correction,
          options = {rtol: SOLVER.linear.changeTolerance, atMost: maximumIterations};
        let I = flows(V, base), best, idle = 0, least = Infinity, leastGap = Infinity, before = 0, reach = 0;
        const estimate = reached[kind] ? reachMargin * Math.max(reached[kind], spread) : Infinity,
          errorOf = ({off, doubt}) => Math.max(off * (reach || estimate), doubt),
          fault = state => errorOf(state) > potentials * state.voltage ? errorOf(state) : 0,
          objection = state => errorOf(state) > refusal * state.voltage ? 'The solver did not find the potentials.' : state.gap > refusal * state.currents ? 'The currents at the nodes do not balance.' : '',
          better = (a, b) => (Boolean(objection(a)) - Boolean(objection(b)) || fault(a) - fault(b) || a.gap - b.gap) < 0;
        const openAt = currents => {
          const open = openCurrents(mesh, currents);
          for (const i of electrodes.keys()) open[i] = 0;
          return open;
        };
        // The current that the link currents bring into a conductor. The sum over its nodes would hold the rounding of the
        // currents inside, which can be far larger.
        const net = ({into, outOf}, currents) => {
          let sum = 0;
          for (const k of into) sum += currents[k];
          for (const k of outOf) sum -= currents[k];
          return sum;
        };
        const add = (change, currents) => {
          V = plus(V, change);
          I = plus(I, currents);
          return largest(change);
        };
        // Conductor j moves by amounts[j] as a whole: the potentials when everything else stays, and the link currents when
        // the potentials around the conductors follow. Inside a conductor the following changes are tiny, and would lose
        // their digits in a sum with the amount.
        const rigid = amounts => {
          const moved = new Float64Array(n);
          conductors.forEach(({nodes}, j) => { if (amounts[j]) for (const i of nodes) moved[i] += amounts[j]; });
          return moved;
        };
        const movingCurrents = (moved, around) => plus(flows(moved), flows(around));
        // system.shifts: what the potentials around each conductor do when it moves by 1 V. power: the sum of current times
        // change of the potential difference over the links; it is 0 for each conductor when the currents balance. Each
        // conductor counts as one potential in it: the changes inside, times the rounding of the currents there, can be more
        // than the currents around the conductors of a thin film. They are tiny in a good conductor; what they mean in a poor
        // one is left to the next passes. Only the conductors around this one have different potentials inside.
        const alone = j => rigid(conductors.map((_, i) => i === j ? 1 : 0)),
          weights = j => {
            const {node} = conductors[j], shift = system.shifts[j].slice();
            for (const other of conductors) if (other.node === node || !other.nodes.includes(node)) for (const i of other.nodes) shift[i] = 0;
            return shift;
          },
          power = (currents, j) => linkSum(mesh, currents, weights(j)) - net(conductors[j], currents);
        const prepare = shifts => {
          system.shifts = shifts;
          system.matrix = shifts.map(() => []);
          const all = shifts.map((_, i) => weights(i));
          shifts.forEach((around, j) => {
            const currents = movingCurrents(alone(j), around), open = openCurrents(mesh, currents);
            // power(), with its sum over the links written as one over the nodes: far shorter for many conductors.
            all.forEach((weight, i) => {
              let sum = 0;
              for (let node = 0; node < n; node++) sum -= open[node] * weight[node];
              system.matrix[i][j] = sum - net(conductors[i], currents);
            });
          });
        };
        const renew = () => {
          const last = system.shifts ?? former ?? conductors.map(() => new Float64Array(n));
          prepare(last.map((shift, j) => {
            const change = solve(openAt(movingCurrents(alone(j), shift)), fixed, options);
            return plus(shift, change);
          }));
          system.borrowed = false;
        };
        const settle = () => {
          if (!conductors.length) return 0;
          const amounts = solveSmall(system.matrix, conductors.map((_, j) => -power(I, j))), moved = rigid(amounts), around = new Float64Array(n);
          system.shifts.forEach((shift, j) => { for (let i = 0; i < n; i++) around[i] += amounts[j] * shift[i]; });
          return add(plus(moved, around), movingCurrents(moved, around));
        };
        // The shifts of the last system also serve this one, as long as they lower off fast.
        if (conductors.length && !system.shifts) {
          if (former) {
            prepare(former);
            system.borrowed = true;
          } else renew();
        }
        const first = settle();
        let doubt = system.borrowed ? first : 0;
        for (;;) {
          const open = openAt(I), gap = norm(open);
          if (!gap) return [V, I];
          let off = largest(conductors.map((conductor, j) => net(conductor, I) / ties[j]));
          for (let i = 0; i < n; i++) off = Math.max(off, Math.abs(open[i] / stiffness[i]));
          const state = {V, I, gap, off, doubt, currents: scale(I, gap), voltage: span(V, I)};
          if (gap <= limit * state.currents && !fault(state)) return [V, I];
          if (system.borrowed && before && off > shiftReduction * before) {
            renew();
            settle();
            before = reach = 0;
            continue;
          }
          if (!best || better(state, best)) best = state;
          if (off < progress * least || gap < progress * leastGap) idle = 0;
          else if (++idle >= idlePasses) {
            const message = objection(best);
            if (message) throw Object.assign(new Error(message), solve.iterative ? {field: true} : {unresolved: true});
            return [best.V, best.I];
          }
          least = Math.min(least, off);
          leastGap = Math.min(leastGap, gap);
          before = off;
          const change = solve(open, fixed, options), currents = flows(change), asked = open.slice(), left = plus(open, openCurrents(mesh, currents));
          for (const i of fixed.keys()) asked[i] = left[i] = 0; // settle() balances the held conductors
          const moved = Math.max(add(change, currents), settle());
          state.doubt = Math.max(doubt, moved);
          doubt = 0;
          if (!(norm(left) <= leftOpen * norm(asked))) reach = 0;
          else if (off && moved) {
            reach = Math.max(1, reach, moved / off);
            reached[kind] = Math.max(reached[kind], reach);
          }
        }
      }
      // The one explanation of a failed electrical solve. A solver that ran out of iterations (error.iterationLimit) has not
      // shown that an insulator is in the way: the contrast is then named as the likely cause, not as a fact. BiCGStab, the
      // iterative solver of a magnetic field (error.field), stops at far smaller contrasts. error.unresolved: see corrected().
      const contrast = TE.powerText(Number((1 / RESOLUTION.conductivityContrast).toPrecision(3)));
      TE.electricalSolveError = error => Object.assign(new Error(`Electrical solve failed (${error.message}) ` + (error?.unresolved
        ? 'The conductances differ too much for double precision, most often because the elements are far wider than they are thick. One layer, or thicker ones, then help. Otherwise make the conductivities less different.'
        : error?.field ? 'The iterative solver for models in a magnetic field fails for some irregular mixtures of good and poor conductors. Use fewer elements, so that the direct solver does the work, or make the conductivities less different.'
        : error?.iterationLimit ? `The iterative solver ran out of iterations. The likely cause is a conductivity contrast beyond about ${contrast} between materials that carry current, or elements that are far wider than they are thick: check the conductivities, the electrode positions and the mesh.`
        : `Current must cross material that is far too insulating compared with the conductors (contrast beyond about ${contrast}), for example an electrode placed on an insulator, or the elements are far wider than they are thick. Move the electrode onto a conductor, raise the insulator conductivity, or use one layer or thicker ones.`)), {electrical: true});
      TE.electricalConnectionMessage = `Source and sink have no conducting path within double-precision resolution (conductivity contrast beyond about ${contrast}). The terminal voltage cannot be resolved. Connect the electrodes through conducting material or reduce the conductivity contrast; a small leakage conductivity does not imply zero open-circuit voltage.`;
      TE.leakageMessage = `Source and sink have no conducting path: only material at least ${contrast} times less conductive than the best conductor joins them. The prescribed voltage is kept, and the computed current is the leakage through that material. Inside the good conductors, the map of so small a current can be rounding noise.`;
      // Groups of nodes: join(a, b) unites two, find(i) gives the same node for all of a group.
      const nodeGroups = nodeCount => {
        const parent = Int32Array.from({length: nodeCount}, (_, i) => i), rank = new Uint8Array(nodeCount);
        const find = i => {
          while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; }
          return i;
        };
        const join = (a, b) => {
          a = find(a); b = find(b);
          if (a === b) return;
          if (rank[a] < rank[b]) [a, b] = [b, a];
          parent[b] = a;
          if (rank[a] === rank[b]) rank[a]++;
        };
        return {find, join};
      };
      // The complete rectangular nodal graph is connected. Discard only links beyond the same
      // conductivity contrast used by electrode validation, then test the remaining graph. Links
      // sharing a corner node and nodes tied together by an equipotential electrode do connect.
      TE.hasResolvedElectricalPath = (nodeCount, source, sink, visitLinks) => {
        let best = 0, least = Infinity;
        visitLinks((a, b, sigma) => { best = Math.max(best, sigma); least = Math.min(least, sigma); });
        const floor = best * RESOLUTION.conductivityContrast;
        if (least >= floor) return true;
        const {find, join} = nodeGroups(nodeCount);
        for (const nodes of [source, sink]) for (const node of nodes) join(nodes[0], node);
        visitLinks((a, b, sigma) => { if (sigma >= floor) join(a, b); });
        return find(source[0]) === find(sink[0]);
      };
      // The conductors without an electrode that far poorer material encloses: groups of nodes joined by links of at least a
      // certain conductance, which takes each value of the model in turn. A group counts when two ratios are large: that of the
      // largest conductance inside it to its tie, the sum of the conductances around it (conductorSpread), and that of the
      // largest conductivities inside and around (conductorContrast). The node columns of a thin film fulfil only the first,
      // and the solvers find their potentials. A conductor can contain others; what is inside those does not count for it. For a
      // group around another conductor the second ratio is enough: the balance of the inner one holds the currents between the
      // two, and beside them the small net current of the whole group would be lost. In a thin film the conductance across a
      // layer of insulator can exceed that along the film so far that the insulator above a pad belongs to the conductor.
      // conductances: of the links of one cell, for each material.
      // Returns {conductors, spread}. A conductor is {nodes, into, outOf, node}: its nodes, the links that lead into it and out
      // of it, and the node to hold. This node is in none of the conductors inside it, at one of its best links outside those: a
      // node in a poor part of it would take up the rounding of all the currents in the good ones. If the best links join
      // conductors inside it directly, it takes the place of one of them: together they have no more potentials than that.
      // spread: the first of the two ratios, its largest value among the groups that do not count.
      TE.enclosedConductors = ({n, map, cellCount, linkA, linkB, topology: {links}}, electrodes, conductances, {conductorSpread, conductorContrast}) => {
        const steps = [...new Set([...conductances.values()].flat())].sort((a, b) => b - a), found = [];
        let spread = 0;
        if (!(steps[0] > Math.min(conductorSpread, SOLVER.linear.multigrid.immediateSpread) * steps.at(-1))) return {conductors: found, spread};
        const visitLinks = (cells, visit) => {
          for (let c = 0; c < cellCount; c++) {
            const g = conductances.get(map[c]);
            // g[0] stands for the conductivity: the cells are all of one size.
            if (cells(g)) for (let k = links * c; k < links * (c + 1); k++) visit(linkA[k], linkB[k], g[k - links * c], k, g[0]);
          }
        };
        const {find, join} = nodeGroups(n), joined = new Uint8Array(n), former = new Int32Array(n),
          owner = new Int32Array(n).fill(-1); // the largest conductor found so far of each node
        for (const step of steps.slice(0, -1)) {
          visitLinks(g => g.includes(step), (a, b, g) => {
            if (g !== step) return;
            join(a, b);
            joined[a] = joined[b] = 1;
          });
          const numbers = new Map(electrodes.map(node => [find(node), -1])), members = [], group = new Int32Array(n).fill(-1);
          for (let node = 0; node < n; node++) if (joined[node]) {
            const root = find(node);
            if (!numbers.has(root)) numbers.set(root, members.push([]) - 1);
            group[node] = numbers.get(root);
            members[group[node]]?.push(node);
          }
          // The groups that have not grown are the same as at the last step.
          const grown = members.map(nodes => nodes.some(node => former[node] !== nodes.length));
          if (!grown.includes(true)) continue;
          members.forEach(nodes => { for (const node of nodes) former[node] = nodes.length; });
          // tie, the largest conductance inside, the largest conductivities inside and around; best: conductance inside at each node
          const [tie, inside, good, poor] = Array.from({length: 4}, () => new Float64Array(members.length)), best = new Float64Array(n);
          visitLinks(() => true, (a, b, g, k, sigma) => {
            const i = group[a], j = group[b];
            if (i !== j) {
              for (const side of [i, j]) if (side >= 0) {
                tie[side] += g;
                poor[side] = Math.max(poor[side], sigma);
              }
            } else if (i >= 0 && (owner[a] < 0 || owner[a] !== owner[b])) {
              inside[i] = Math.max(inside[i], g);
              good[i] = Math.max(good[i], sigma);
              best[a] = Math.max(best[a], g);
              best[b] = Math.max(best[b], g);
            }
          });
          const kept = members.map((nodes, j) => {
            if (!grown[j]) return null;
            const others = nodes.some(node => owner[node] >= 0);
            if (!((others || inside[j] > conductorSpread * tie[j]) && good[j] > conductorContrast * poor[j])) {
              spread = Math.max(spread, inside[j] / tie[j]);
              return null;
            }
            const ends = nodes.filter(node => best[node] === inside[j]), own = ends.filter(node => owner[node] < 0), conductor = {nodes, into: [], outOf: []};
            let number = owner[ends[0]];
            if (own.length) number = found.push({...conductor, node: own[own.length >> 1]}) - 1;
            else Object.assign(found[number], conductor);
            for (const node of nodes) owner[node] = number;
            return found[number];
          });
          if (kept.some(Boolean)) visitLinks(() => true, (a, b, g, k) => {
            if (group[a] === group[b]) return;
            kept[group[a]]?.outOf.push(k);
            kept[group[b]]?.into.push(k);
          });
        }
        return {conductors: found, spread};
      };
      // Second-law limit of the magnetic model. With the Peltier tensor T·(α + N·B·R) (Onsager), the entropy
      // production is T·ṡ = ρ′|J|² + 2·N·B·J·(R∇T) + κ|∇T|²/T: the Seebeck and Hall terms cancel. It stays
      // nonnegative for every J and ∇T only while the Ettingshausen figure of merit
      // Z_E·T = N²B²T/(ρ′κ) = σ′N²B²T/κ is below 1 (ρ′ = ρₑ(1 + m·B²)). Returns Z_E·T, 0 at B = 0.
      TE.ettingshausenMerit = (rhoE, kappa, m, T, B) => {
        if (!B || !m.nernst) return 0;
        const n = m.nernst * B;
        return T * n * n / (rhoE * (1 + (m.magnetoresistance ?? 0) * B * B) * kappa);
      };
      TE.ettingshausenMessage = merit => `At ${merit.T.toPrecision(4)} K, ${merit.name} has an Ettingshausen figure of merit σN²B²T/κ = ${merit.value.toPrecision(3)} ≥ 1: entropy production is no longer positive (the Nernst-driven current carries heat up the gradient), so the state violates the second law and is not physical. Reduce N, the field or the heating.`;
      // Starting value of the nonlinear iteration of a time step. d is the change against the same instant of the last cycle
      // or, in the first cycle, the temperature itself. It is smooth in time, so it is extrapolated by a polynomial through
      // its last values, of the degree that would have been best one step earlier. Accepted steps do not depend on it.
      class StepPredictor {
        constructor(n) {
          this.n = n;
          this.d = []; // latest first
          this.degree = 0;
          this.cyclic = false;
        }
        // T: the present state. before and after: the states of the last cycle at this instant and at the next one.
        next(T, before, after) {
          const {n} = this, cyclic = Boolean(before && after), d = new Float64Array(n);
          if (cyclic && !this.cyclic) this.d = []; // the meaning of d changes once, after the first cycle
          this.cyclic = cyclic;
          for (let i = 0; i < n; i++) d[i] = cyclic ? T[i] - before[i] : T[i];
          this.d.unshift(d);
          if (this.d.length > SOLVER.periodic.predictorDegree + 1) this.d.pop();
          // Degree m: d(+1) = Σ_q (−1)^q·C(m + 1, q + 1)·d(−q).
          this.trials = this.d.map((_, degree) => {
            const guess = new Float64Array(n);
            for (let q = 0, weight = degree + 1; q <= degree; q++, weight *= -(degree + 1 - q) / (q + 1)) {
              const v = this.d[q];
              for (let i = 0; i < n; i++) guess[i] += weight * v[i];
            }
            if (cyclic) for (let i = 0; i < n; i++) guess[i] += after[i];
            return guess;
          });
          const guess = this.trials[Math.min(this.degree, this.trials.length - 1)], {minimum, maximum} = LIMITS.temperature;
          return guess.every(v => v > minimum && v < maximum) ? guess : T;
        }
        // The accepted state: selects the degree of the next prediction, one more when the highest one was the best.
        learn(T) {
          let best = Infinity;
          this.trials.forEach((guess, degree) => {
            let error = 0;
            for (let i = 0; i < this.n; i++) error = Math.max(error, Math.abs(guess[i] - T[i]));
            if (error < best) {
              best = error;
              this.degree = degree;
            }
          });
          if (this.degree === this.trials.length - 1) this.degree = Math.min(this.degree + 1, SOLVER.periodic.predictorDegree);
        }
        // The state jumped by `by`.
        shift(by) {
          for (const d of this.d) for (let i = 0; i < this.n; i++) d[i] += by[i];
        }
      }
      // Anderson mixing for an iteration x → x + f. states: the last ones, {x, f, gain}, the newest at the end. Their combination
      // with the smallest f, by least squares over the differences between them, is the next x; null without a useful one.
      // A steady state can be unstable: where warming adds more heat than it takes away, no block stays in it. The iteration moves
      // away from such a state as the block does, but the mixing would find it. So it uses only differences that shrink by
      // themselves: gain is the heat that the nodes gain at x or, between cycles, their change, and −Δxᵀ·Δgain must keep positive
      // determinants, from the latest difference on. The first one that grows turns the sign; the states before it are dropped.
      const mixed = states => {
        const last = states.at(-1), keys = ['x', 'f', 'gain'], basis = [],
          dot = (a, b) => {
            let sum = 0;
            for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
            return sum;
          },
          subtract = (a, b, factor) => {
            for (let i = 0; i < a.length; i++) a[i] -= factor * b[i];
          };
        // Modified Gram–Schmidt on f, from the latest state backwards. A difference that adds nothing beyond rounding is left out.
        for (let age = 1; age < states.length; age++) {
          const state = states.at(-1 - age), d = {age};
          for (const key of keys) d[key] = plus(last[key], state[key], -1);
          const size = Math.sqrt(dot(d.f, d.f));
          for (const q of basis) {
            const c = dot(q.f, d.f);
            for (const key of keys) subtract(d[key], q[key], c);
          }
          const left = Math.sqrt(dot(d.f, d.f));
          if (!(left > SOLVER.mixing.independence * size)) continue;
          for (const key of keys) for (let i = 0; i < d[key].length; i++) d[key][i] /= left;
          basis.push(d);
        }
        // Elimination on that matrix, over the basis: each pivot is the ratio of a determinant to the one before it.
        const shrinking = basis.map(a => basis.map(b => -dot(a.x, b.gain)));
        let used = 0;
        for (; used < basis.length && shrinking[used][used] > 0; used++) for (let row = used + 1; row < basis.length; row++) {
          const c = shrinking[row][used] / shrinking[used][used];
          for (let k = used; k < basis.length; k++) shrinking[row][k] -= c * shrinking[used][k];
        }
        if (used < basis.length) states.splice(0, states.length - basis[used].age);
        if (!used) return null;
        const f = last.f.slice(), x = plus(last.x, f);
        for (const d of basis.slice(0, used)) {
          const c = dot(d.f, f);
          subtract(f, d.f, c);
          subtract(x, d.x, c);
          subtract(x, d.f, c);
        }
        return TE.allFinite(x) ? x : null;
      };
      // Jumps between the cycles of a periodic run with a thermal anchor. The heat stored over a cycle is the imbalance of the
      // cycle-averaged heat equation, so one steady solve (VolumeSolver.steadyCorrection) estimates the distance to the periodic
      // state for all slow modes at once. Mixing over the last cycles removes what that estimate leaves. The state of
      // BDF2 is a pair of temperatures: T, and the one a step older. Here it is one vector.
      class CycleJumps {
        constructor(n) {
          this.n = n;
          this.states = []; // see mixed; x: state at the start of a cycle, f: its proposed change
          this.state = null; // at the start of the cycle that runs
          this.lastChange = this.lastDistance = Infinity;
          this.stalls = 0;
        }
        // start, T: states at the two ends of the cycle. shift: steady correction. scale: tolerance of the periodic state per node.
        // accepted: the distance to the periodic state, K, that lets the run end.
        // Returns the states {T, older} to try, the best one first; none when a plain cycle is the better choice.
        propose({start, T, older, shift, scale, accepted, samples}) {
          const {n} = this, {stopBelow, stalledCycles, noiseLevel, slowModes} = SOLVER.extrapolation,
            begun = this.state, state = this.state = new Float64Array(2 * n);
          state.set(T);
          state.set(older, n);
          const aim = state.slice();
          let change = 0, distance = 0, far = false;
          for (let i = 0; i < n; i++) {
            change = Math.max(change, Math.abs(T[i] - start[i]) / scale[i]);
            distance = Math.max(distance, Math.abs(shift[i]) / scale[i]);
            far ||= Math.abs(shift[i]) > accepted;
            aim[i] += shift[i];
            // At the new state no heat is stored over a cycle: the last step loses its share of what was.
            aim[n + i] += shift[i] + (T[i] - start[i]) / samples;
          }
          this.stalls = change < stopBelow * this.lastChange ? 0 : this.stalls + 1;
          this.lastChange = change;
          if (this.stalls >= stalledCycles && change < noiseLevel) {
            // The jumps no longer help: what is left is the noise of the solvers, which plain cycles settle.
            this.stalls = 0;
            this.lastChange = Infinity;
            this.states = [];
            this.state = null;
            return [];
          }
          // Where the distance is small against the change over the cycle, every mode is fast and plain cycles settle by themselves.
          // Otherwise jump while the state moves, while it is too far away for the run to end, or while it is farther away than the
          // tolerance and comes closer.
          const slow = distance > slowModes * change,
            closing = distance > 1 && distance < stopBelow * this.lastDistance;
          if (!slow || !(change > stopBelow || far || closing)) return [];
          this.distance = distance;
          let best = null;
          if (begun) {
            const f = aim.map((v, i) => v - begun[i]);
            this.states.push({x: begun, f, gain: f});
            if (this.states.length > SOLVER.mixing.states) this.states.shift();
            best = mixed(this.states);
          }
          return [best, aim].filter(Boolean).map(v => ({T: v.slice(0, n), older: v.slice(n)}));
        }
        // One of the proposed states starts the next cycle.
        accept({T, older}) {
          this.state.set(T);
          this.state.set(older, this.n);
          this.lastDistance = this.distance;
        }
      }
      class VolumeSolver {
        constructor(mesh, materials, boundaries, electrical, {
          magneticField = 0
        } = {}) {
          // A number is Bz; an array is the field vector (Bx, By, Bz).
          const vector = Array.isArray(magneticField) ? magneticField : [0, 0, magneticField];
          this.mesh = mesh;
          this.materials = materials;
          this.openCurrents = SOLVER.linear.relativeTolerance; // for a steady state; the cycles of a periodic run set their own
          this.noSteadyState = false; // a periodic run has found none under its mean heat
          // Back and front faces are insulated unless defined.
          const insulated = {kind: 'flux', value: 0, h: 0};
          this.boundaries = {...boundaries, back: boundaries.back ?? insulated, front: boundaries.front ?? insulated};
          this.electrical = electrical;
          this.frequency = 0;
          TE.assert(vector.length === 3 && vector.every(Number.isFinite), 'Magnetic field must be finite.');
          TE.assert(mesh.nz > 1 || !vector[0] && !vector[1], 'An in-plane field (Bx, By) needs at least two layers (Nz ≥ 2).');
          const [Bx, By, Bz] = vector;
          this.field = vector;
          this.B = Bx || By ? Math.hypot(Bx, By, Bz) : Math.abs(Bz); // field strength
          this.b = vector.map(v => this.B ? v / this.B : 0); // unit vector along the field
          const used = [...new Set(mesh.map)].map(id => materials[id]),
            any = key => this.B !== 0 && used.some(m => m && m[key]);
          // Hall, magnetoresistance and Nernst act in the electrical solve; Ettingshausen (from Nernst)
          // and Righi–Leduc in the heat balance. Without them the equations without field are solved unchanged.
          this.hallActive = any('hall') || any('magnetoresistance') || any('nernst');
          this.nernstActive = any('nernst');
          this.righiLeducActive = any('righiLeduc');
          mesh.map.forEach(id => TE.assert(Number.isInteger(id) && materials[id], 'Unknown material in map.'));
          TE.assert(['voltage', 'current', 'open_circuit'].includes(electrical.kind), 'Unknown electrical mode.');
          this.source = mesh.electrode(electrical.sourceSide, electrical.sourceRange, electrical.sourceRange2);
          this.sink = mesh.electrode(electrical.sinkSide, electrical.sinkRange, electrical.sinkRange2);
          const sourceSet = new Set(this.source);
          TE.assert(!this.sink.some(i => sourceSet.has(i)), 'Electrodes overlap at a node.');
          this.held = new Map([...this.source, ...this.sink].map(i => [i, 0])); // the electrode nodes at 0 V
          for (const side of TE.sides) {
            const b = this.boundaries[side];
            TE.assert(b && ['temperature', 'flux', 'convection'].includes(b.kind), 'Define the thermal boundaries of the −X, +X, −Y and +Y faces.');
            TE.assert(mesh.nz > 1 || !TE.isFace(side) || b.kind !== 'temperature', 'A fixed temperature on the −Z or +Z face needs at least two layers (Nz ≥ 2).');
            TE.assert(Number.isFinite(b.h ?? 0) && (b.h ?? 0) >= 0, 'Convection coefficient must be nonnegative.');
          }
        }
        // Properties of every link at the temperatures T, as arrays over the links: conductances g and k, link means of
        // the Seebeck coefficient alpha and the resistivity rho, and kappa with Righi–Leduc conduction. New arrays at
        // each call: callers keep them. cap: heat capacity of each node.
        properties(T) {
          TE.checkRanges(T, 'temperature');
          const {map, cellNode, cellCount, linkCount, linkA, linkB, linkArea, linkLength, topology: {nodes: P, links: M, axis}, n} = this.mesh,
            cap = this.heatCapacity(T);
          if (!this.byMaterial) {
            // Cells of each material, and the nodes at which its laws are needed.
            const lists = new Map();
            for (let c = 0; c < cellCount; c++) {
              if (!lists.has(map[c])) lists.set(map[c], []);
              lists.get(map[c]).push(c);
            }
            this.byMaterial = [...lists].map(([id, cells]) => {
              const seen = new Uint8Array(n), nodes = [];
              for (const c of cells) for (let p = P * c; p < P * (c + 1); p++) if (!seen[cellNode[p]]) {
                seen[cellNode[p]] = 1;
                nodes.push(cellNode[p]);
              }
              return {material: this.materials[id], cells: Int32Array.from(cells), nodes: Int32Array.from(nodes)};
            });
            this.nodal = {resistivity: new Float64Array(n), k: new Float64Array(n), alpha: new Float64Array(n)};
          }
          const {resistivity, k: conductivity, alpha: seebeck} = this.nodal,
            p = {g: new Float64Array(linkCount), k: new Float64Array(linkCount), alpha: new Float64Array(linkCount), rho: new Float64Array(linkCount)},
            kappa = this.righiLeducActive ? p.kappa = new Float64Array(linkCount) : null;
          for (const {material, cells, nodes} of this.byMaterial) {
            material.evaluateAt('sigma', T, nodes, resistivity);
            for (const i of nodes) resistivity[i] = 1 / resistivity[i];
            material.evaluateAt('k', T, nodes, conductivity);
            material.evaluateAt('alpha', T, nodes, seebeck);
            for (let q = 0; q < cells.length; q++) for (let i = 0, l = M * cells[q]; i < M; i++, l++) {
              const a = linkA[l], b = linkB[l], A = linkArea[axis[i]], L = linkLength[axis[i]],
                rho = (resistivity[a] + resistivity[b]) / 2;
              p.rho[l] = rho;
              p.g[l] = A / (L * rho);
              p.k[l] = A / L * (conductivity[a] + conductivity[b]) / 2;
              p.alpha[l] = (seebeck[a] + seebeck[b]) / 2;
              if (kappa) kappa[l] = (conductivity[a] + conductivity[b]) / 2;
            }
          }
          return {
            p,
            cap
          };
        }
        // Heat capacity of each node, J/K. With constant ρ and Cp it is computed once.
        heatCapacity(T) {
          if (this.constantCapacity) return this.constantCapacity;
          const {map, cellNode, cellCount, cellVolume, topology: {nodes: P}, n} = this.mesh, cap = new Float64Array(n);
          let constant = true;
          for (let c = 0; c < cellCount; c++) {
            const a = this.materials[map[c]], fixed = typeof a.rho === 'number' && typeof a.Cp === 'number';
            if (!fixed) constant = false;
            for (let p = P * c; p < P * (c + 1); p++) {
              const i = cellNode[p];
              cap[i] += a.density(T[i]) * a.heatCapacity(T[i]) * cellVolume / P;
            }
          }
          for (let i = 0; i < n; i++) TE.assert(Number.isFinite(cap[i]) && cap[i] > 0, 'Heat capacities overflow or underflow the numerical range.');
          if (constant) this.constantCapacity = cap;
          return cap;
        }
        thermal(t) {
          const m = this.mesh,
            fixed = new Map(),
            diag = new Float64Array(m.n),
            rhs = new Float64Array(m.n);
          for (const [side, faces] of Object.entries(m.sides)) {
            const b = this.boundaries[side],
              v = TE.boundarySignal(b.value, t, this.frequency);
            // An inactive convection side (h = 0) adds nothing, so its ambient value is not checked.
            if (b.kind === 'temperature' || b.kind === 'convection' && (b.h ?? 0) > 0) TE.assert(v > 0, `The temperature of the ${TE.faceName(side)} face must remain strictly above 0 K.`);
            for (const {
              node,
              A
            } of faces) {
              if (b.kind === 'temperature') {
                if (fixed.has(node)) TE.assert(Math.abs(fixed.get(node) - v) < RESOLUTION.cornerTemperature, 'Conflicting temperatures at a corner. Use compatible boundary temperatures.');
                fixed.set(node, v);
              }
              if (b.kind === 'flux') {
                rhs[node] -= v * A;
              }
              if (b.kind === 'convection') {
                diag[node] += (b.h ?? 0) * A;
                rhs[node] += (b.h ?? 0) * A * v;
              }
            }
          }
          return {
            fixed,
            diag,
            rhs
          };
        }
        checkElectricalConnection(p) {
          if (this.electrical.kind === 'voltage') return;
          const m = this.mesh;
          if (!TE.hasResolvedElectricalPath(m.n, this.source, this.sink,
            visit => { for (let k = 0; k < m.linkCount; k++) visit(m.linkA[k], m.linkB[k], 1 / p.rho[k]); })) {
            throw new Error(TE.electricalConnectionMessage);
          }
        }
        electric(T, p, t) {
          if (this.hallActive) {
            try {
              return this.magneticElectric(T, p, t);
            } catch (error) {
              // BiCGStab can fail with many small parts that conduct far better than what is around them. Held as conductors
              // they are no difficulty, but each of them costs one more solve: they are held from here on.
              if (!error.electrical || this.smallHeld || TE.usesDirectSolver(this.mesh)) throw error;
              this.smallHeld = true;
              this.searched = this.electricCache = null;
              return this.magneticElectric(T, p, t);
            }
          }
          this.checkElectricalConnection(p);
          const m = this.mesh,
            {linkA, linkB, linkCount} = m,
            {g, alpha} = p,
            emf = new Float64Array(linkCount); // link currents at zero potential: Seebeck EMFs
          for (let k = 0; k < linkCount; k++) emf[k] = g[k] * alpha[k] * (T[linkA[k]] - T[linkB[k]]);
          // Unchanged conductances (β = 0) keep the unit solution of the last solve.
          if (!this.electricCache || differs(g, this.electricCache.g)) {
            this.findConductors(p.rho);
            this.electricCache = {g, ...this.electricalSystem(g, {
              solve: (source, fixed, options) => TE.graphSolve(m, g, new Float64Array(m.n), source, fixed, options),
              flows: (V, base) => {
                const I = new Float64Array(linkCount);
                for (let k = 0; k < linkCount; k++) I[k] = g[k] * (V[linkA[k]] - V[linkB[k]]);
                return base ? plus(I, base) : I;
              },
              limit: this.openCurrents,
              potentials: SOLVER.linear.correction.potentials
            })};
          }
          return this.superpose(this.electricCache, emf, t);
        }
        // Both electrical models superpose V = base + U·unit (unit: source at 1 V, sink at 0 V, no EMFs; base: both electrodes
        // at 0 V, with the EMFs).
        // Passive sign convention: the sink is grounded, the terminal voltage is U = V(source) − V(sink), and I is the current
        // entering at the source, so a resistor gives U = R·I and absorbs U·I.
        // The current entering the source is I = Σ I_k·Δu_k, u the unit solution, for any link currents that satisfy KCL, NOT
        // the sum over the links of the electrode. Potential differences are tiny inside highly conductive contacts (Cu) and
        // lose all precision when a resistive region sets the current.
        // Warm starts from the previous solutions (same electrodes, slowly varying conductances) reach the unchanged tolerance
        // in fewer iterations than a start from zero.
        // The system of both for the link conductances g, with its unit solution.
        // solve(source, fixed, options): the potentials for node currents. flows(V, base): the link currents of V, plus base.
        // limit: the accepted ratio of open currents to currents. potentials: the accepted error of the potentials, relative to
        // the largest one. electrodes: their nodes, at 0 V. fixed: the same and the held nodes of the enclosed conductors.
        // ties: the sum of the conductances around each conductor. stiffness: at each node. former: the shifts of the last
        // system. reached: the largest reach so far of each kind of solution. spread: see TE.enclosedConductors.
        electricalSystem(g, parts) {
          const {mesh, conductors, held: electrodes, fixed} = this, {n, linkA, linkB, linkCount} = mesh, stiffness = new Float64Array(n);
          for (let k = 0; k < linkCount; k++) {
            stiffness[linkA[k]] += g[k];
            stiffness[linkB[k]] += g[k];
          }
          const system = {...parts, electrodes, fixed, conductors, stiffness, former: this.shifts, reached: this.reached, spread: this.spread,
            ties: conductors.map(({into, outOf}) => [...into, ...outOf].reduce((sum, k) => sum + g[k], 0))};
          try {
            const [V, I] = corrected(mesh, system, this.resumed(system, new Float64Array(n), this.source.map(i => [i, 1]), this.lastUnit));
            this.lastUnit = V;
            this.shifts = system.shifts;
            system.unit = {V, I, current: this.enteringCurrent(I, V)};
          } catch (error) {
            // Validation keeps electrodes on conductors; this message covers any remaining unresolvable contrast.
            throw TE.electricalSolveError(error);
          }
          return system;
        }
        // The first solution, from that of the last solve, if there is one: the held conductors stay where they were. With
        // BiCGStab it is a rough one, which the corrections complete: some mixtures never meet the full tolerance in one solve.
        resumed({solve, fixed, conductors}, source, electrodes, last) {
          return solve(source, new Map([...fixed, ...electrodes, ...conductors.map(({node}) => [node, last?.[node] ?? 0])]),
            {initial: last, rtol: solve.iterative ? SOLVER.linear.changeTolerance : undefined});
        }
        // The conductors that far poorer material separates from both electrodes. Their potentials are held in the solvers;
        // where BiCGStab has failed, from far smaller ratios on (smallHeld). They follow from the least link resistivity of
        // each material, and are searched again when one has changed by the factor conductorDrift since the last search. What
        // the earlier systems have shown then no longer holds.
        findConductors(rho) {
          const {mesh, held} = this, {map, cellCount, linkArea, linkLength, topology: {links, axis}} = mesh, {conductorDrift} = SOLVER.linear.correction,
            least = new Float64Array(this.materials.length).fill(Infinity);
          for (let c = 0; c < cellCount; c++) for (let k = links * c; k < links * (c + 1); k++) least[map[c]] = Math.min(least[map[c]], rho[k]);
          if (this.searched?.every((last, id) => last === least[id] || last < conductorDrift * least[id] && least[id] < conductorDrift * last)) return;
          const ofMaterial = new Map();
          least.forEach((value, id) => { if (value < Infinity) ofMaterial.set(id, Array.from(axis, d => linkArea[d] / linkLength[d] / value)); });
          const {conductors, spread} = TE.enclosedConductors(mesh, [...held.keys()], ofMaterial, this.smallHeld ? SOLVER.linear.bicgstab : SOLVER.linear.correction);
          Object.assign(this, {searched: least, conductors, spread, fixed: new Map([...held, ...conductors.map(({node}) => [node, 0])]), shifts: null, reached: {unit: 0, base: 0}});
        }
        superpose(system, emf, t) {
          const {mesh, electrical: {kind, value}} = this, {limit, unit} = system,
            prescribed = kind === 'open_circuit' ? 0 : TE.boundarySignal(value, t, this.frequency),
            voltage = entering => kind === 'voltage' ? prescribed : (prescribed - entering) / unit.current,
            driven = norm(emf), // the least scale: at open circuit the total can be rounding noise
            last = {}, // the current that enters with the last link currents, which is needed several times
            entersWith = I => {
              if (last.I !== I) Object.assign(last, {I, value: this.enteringCurrent(I, unit.V)});
              return last.value;
            },
            scale = (I, open) => open <= limit * driven ? driven : Math.max(driven, normOfSum(I, unit.I, voltage(entersWith(I)))),
            span = (V, I) => Math.max(largest(V), Math.abs(voltage(entersWith(I))));
          TE.assert(unit.current > 0 && Number.isFinite(unit.current), 'Electrodes have no conducting connection.');
          let base, Ibase;
          try {
            [base, Ibase] = corrected(mesh, system, this.resumed(system, openCurrents(mesh, emf), [], this.lastBase), emf, scale, span);
          } catch (error) {
            throw TE.electricalSolveError(error);
          }
          this.lastBase = base;
          const entering = entersWith(Ibase), terminalVoltage = voltage(entering);
          TE.assert(Number.isFinite(entering), 'Electrodes have no conducting connection.');
          const V = plus(base, unit.V, terminalVoltage);
          TE.assert(TE.allFinite(V), 'Voltage exceeds the finite numerical range. Check excitation and material values.');
          TE.checkRanges(V, 'voltage');
          const I = plus(Ibase, unit.I, terminalVoltage), terminalCurrent = kind === 'open_circuit' ? 0 : entering + terminalVoltage * unit.current;
          TE.checkRange(terminalCurrent, 'current');
          TE.assert(TE.allFinite(I) && Number.isFinite(terminalCurrent) && Number.isFinite(terminalVoltage), 'Current or terminal voltage exceeds the finite numerical range.');
          // The mean over a cycle: at constant temperatures the AC part is the unit solution times the AC peak of the terminal voltage.
          const peak = t !== null || kind === 'open_circuit' ? 0 : (value.amplitude ?? 0) / (kind === 'voltage' ? 1 : unit.current);
          return {
            V,
            I,
            alternating: peak ? {V: unit.V, I: unit.I, meanSquare: peak ** 2 / 2} : null,
            terminalVoltage,
            current: terminalCurrent
          };
        }
        enteringCurrent(I, unit) {
          return linkSum(this.mesh, I, unit);
        }
        // Electrical solve in the field B. With E = ρ[J + m(B²J − (B·J)B)] + R_H·B×J + α∇T + N·B×∇T, b = B/|B|,
        // ρ′ = ρ(1 + mB²) and h = R_H|B|, the current is J = σ̂(E − α∇T − N·B×∇T) with
        //   σ̂ = σL(I − bb) + bb/ρ − σH·b×,  σL = ρ′/(ρ′² + h²),  σH = h/(ρ′² + h²).
        // For a planar model B is along z and σ̂ reduces to its in-plane block. The operator is non-symmetric;
        // the base and unit problems share one factorization.
        magneticElectric(T, p, t) {
          this.checkElectricalConnection(p);
          const m = this.mesh,
            {B, b} = this,
            {topology: {nodes: P, links: M, perAxis, axis}, cellCount: nc, linkA, linkB, linkArea, linkLength, map} = m,
            flow0 = new Float64Array(M * nc);
          // The matrix depends on temperature only through ρ(T): its factorization is reused while every
          // link resistivity is unchanged (for β = 0, for the whole run).
          let cache = this.electricCache;
          if (!cache || differs(p.rho, cache.rho)) {
            const w = new Float64Array(3 * M * nc);
            for (let c = 0; c < nc; c++) {
              const mat = this.materials[map[c]],
                h = mat.hall * B,
                mr = 1 + mat.magnetoresistance * B * B;
              for (let i = 0; i < M; i++) {
                const k = M * c + i,
                  rho = p.rho[k],
                  r = rho * mr,
                  D = r * r + h * h,
                  d = axis[i],
                  A = linkArea[d],
                  along = A * r / D,
                  hall = A * h / D,
                  difference = A / rho - along; // extra conductance along the field
                w[3 * k + d] = along + difference * b[d] * b[d];
                for (const f of [(d + 1) % 3, (d + 2) % 3]) w[3 * k + f] = sign(d, f) * hall * b[3 - d - f] + difference * b[d] * b[f];
              }
            }
            this.findConductors(p.rho);
            const K = new Float64Array(P * P * nc);
            for (let c = 0; c < nc; c++) addCellMatrix(m, w, c, K);
            let solve;
            try {
              solve = TE.cellSystem(m, K, new Float64Array(m.n), this.fixed, 'electrical');
              solve.multigridOnly = !this.smallHeld;
            } catch (error) {
              throw TE.electricalSolveError(error);
            }
            cache = this.electricCache = {rho: p.rho, w, ...this.electricalSystem(Float64Array.from({length: M * nc}, (_, k) => w[3 * k + axis[k % M]] / linkLength[axis[k % M]]), {
              solve,
              flows: (V, base) => cellFlows(m, w, V, base),
              // The banded LU repeats a solve at little cost: its currents close to the tolerance of the linear solvers.
              limit: solve.iterative ? this.openCurrents : Math.min(this.openCurrents, SOLVER.linear.relativeTolerance),
              potentials: (solve.iterative ? SOLVER.linear.bicgstab : SOLVER.linear.correction).potentials
            })};
          }
          const {w} = cache,
            seebeck = new Float64Array(M), // −α∇T along each link
            force = [0, 0, 0]; // cell average of −α∇T − N·B×∇T, per axis; −N·B×∇T alone for the own axis
          for (let c = 0; c < nc; c++) {
            const NB = this.materials[map[c]].nernst * B,
              grad = [0, 0, 0],
              mean = [0, 0, 0];
            for (let i = 0; i < M; i++) {
              const k = M * c + i,
                g = (T[linkB[k]] - T[linkA[k]]) / linkLength[axis[i]];
              seebeck[i] = -p.alpha[k] * g;
              mean[axis[i]] += seebeck[i] / perAxis;
              grad[axis[i]] += g / perAxis;
            }
            const turned = NB ? cross(b, grad) : [0, 0, 0];
            for (let d = 0; d < 3; d++) force[d] = -NB * turned[d];
            for (let i = 0; i < M; i++) {
              const o = 3 * (M * c + i), d = axis[i], f = (d + 1) % 3, g = (d + 2) % 3,
                flow = w[o + d] * (seebeck[i] + force[d]) + w[o + f] * (mean[f] + force[f]) + w[o + g] * (mean[g] + force[g]);
              flow0[M * c + i] = flow; // link current at zero potential: Seebeck and Nernst EMFs
            }
          }
          return this.superpose(cache, flow0, t);
        }
        // Heat flow a→b along each link by conduction. In a field, the Righi–Leduc (thermal Hall) term
        // q = −κ(∇T − S·B×∇T) couples each link to the links of the other directions of its cell.
        conductionFlows(T, p) {
          const m = this.mesh, {linkA, linkB, linkCount} = m;
          if (this.righiLeducActive) return cellFlows(m, this.thermalWeights(p), T);
          const out = new Float64Array(linkCount);
          for (let k = 0; k < linkCount; k++) out[k] = p.k[k] * (T[linkA[k]] - T[linkB[k]]);
          return out;
        }
        thermalWeights(p) {
          const {topology: {links: M, axis}, cellCount, linkCount, linkArea, map} = this.mesh,
            w = new Float64Array(3 * linkCount);
          for (let c = 0; c < cellCount; c++) {
            const SB = this.materials[map[c]].righiLeduc * this.B;
            for (let i = 0; i < M; i++) {
              const k = M * c + i, d = axis[i], along = linkArea[d] * p.kappa[k];
              w[3 * k + d] = along;
              for (const f of [(d + 1) % 3, (d + 2) % 3]) w[3 * k + f] = sign(d, f) * along * SB * this.b[3 - d - f];
            }
          }
          return w;
        }
        // Thermal linear solve: conjugate gradients for the symmetric operator; TE.cellSystem (banded LU, or
        // BiCGStab for large volumes) for the non-symmetric ones, with Righi–Leduc conduction or the implicit
        // Ettingshausen matrix `extra`. Reuses the factorization whenever the cell matrix, diagonal and fixed
        // nodes are unchanged.
        thermalSolve(p, diag, rhs, fixed, initial, rtol, extra = null) {
          const m = this.mesh,
            {nodes: P, links: M, from, to} = m.topology;
          if (!this.righiLeducActive && !extra) try {
            return TE.graphSolve(m, p.k, diag, rhs, fixed, {initial, rtol});
          } catch (error) {
            throw new Error(`Thermal solve failed (${error.message}) The values of k, or of h, differ too much for double precision, or the elements are far wider than they are thick: make them less different.`);
          }
          let K;
          if (!extra) {
            // Only Righi–Leduc conduction reaches this branch (without it, the CG solve above returned).
            let base = this.thermalBaseCache;
            if (!base || differs(p.kappa, base.cond)) {
              const K0 = new Float64Array(P * P * m.cellCount),
                w = this.thermalWeights(p);
              for (let c = 0; c < m.cellCount; c++) addCellMatrix(m, w, c, K0);
              base = this.thermalBaseCache = {cond: p.kappa, K0};
            }
            K = base.K0;
          } else {
            K = Float64Array.from(extra);
            if (this.righiLeducActive) {
              const w = this.thermalWeights(p);
              for (let c = 0; c < m.cellCount; c++) addCellMatrix(m, w, c, K);
            } else for (let c = 0; c < m.cellCount; c++) for (let i = 0; i < M; i++) {
              const g = p.k[M * c + i], a = from[i], b = to[i], o = P * P * c;
              K[o + P * a + a] += g; K[o + P * a + b] -= g; K[o + P * b + a] -= g; K[o + P * b + b] += g;
            }
          }
          const fixedKeys = [...fixed.keys()];
          let cache = this.thermalCache;
          const same = cache && !differs(fixedKeys, cache.fixedKeys) && !differs(diag, cache.diag) && (cache.K === K || !differs(K, cache.K));
          if (!same) {
            cache = this.thermalCache = {
              K,
              diag: Float64Array.from(diag),
              fixedKeys,
              solve: TE.cellSystem(m, K, diag, fixed, 'thermal')
            };
          }
          return cache.solve(rhs, fixed, {initial, rtol});
        }
        // Electrical solution and heat sources at the temperatures T and the time t. For t = null: their means over a cycle at constant
        // temperatures. There the AC part adds only Joule heat; its Peltier heat has no mean.
        // solved (optional): the electrical solution at T and t, when it is already known.
        balance(T, t, solved = null) {
          const m = this.mesh,
            {
              p,
              cap
            } = this.properties(T),
            elect = solved ?? this.electric(T, p, t),
            {linkA, linkB, linkCount} = m,
            {I, V, alternating: ac} = elect,
            source = new Float64Array(m.n),
            peltier = new Float64Array(m.n),
            q = new Float64Array(linkCount),
            limit = TE.resultLimits.power;
          for (let k = 0; k < linkCount; k++) {
            const a = linkA[k],
              b = linkB[k],
              P = I[k] * (V[a] - V[b]) + (ac ? ac.meanSquare * ac.I[k] * (ac.V[a] - ac.V[b]) : 0),
              aI = p.alpha[k] * I[k],
              pel = p.alpha[k] * (T[a] + T[b]) / 2 * I[k];
            if (!(Math.abs(P) <= limit && Math.abs(pel) <= limit)) {
              TE.checkRange(P, 'power');
              TE.checkRange(pel, 'power');
            }
            source[a] += -pel + P / 2;
            source[b] += pel + P / 2;
            // With P = I²/g + αI(Tb − Ta), the link adds −αI·Ta + I²/2g to node a and +αI·Tb + I²/2g
            // to node b: every node source is −T_i·peltier_i + Joule, exactly (Peltier and Thomson).
            peltier[a] += aI;
            peltier[b] -= aI;
            q[k] = pel - p.k[k] * (T[b] - T[a]);
          }
          const ettingshausen = this.nernstActive ? new Float64Array(m.topology.nodes ** 2 * m.cellCount) : null;
          if (this.nernstActive || this.righiLeducActive) this.magneticHeat(T, p, I, source, q, ettingshausen);
          TE.assert(TE.allFinite(source) && TE.allFinite(q), 'Heat balance exceeds the finite numerical range.');
          return {
            p,
            cap,
            ...elect,
            source,
            peltier,
            ettingshausen,
            q
          };
        }
        // Ettingshausen transport q = T·N·B×J, from the Peltier tensor Π (Onsager), and the
        // Righi–Leduc part of conduction in the link heat flows q. Heat moves along links from node to node,
        // so the global energy balance stays exact; the Ettingshausen part enters the node sources.
        // jacobian (optional, P² per cell of P nodes): the outflow of each cell node per kelvin at each cell node due
        // to the Ettingshausen flows at fixed current, T_mid·s with s = A·N·(B×J̄) along the link. Picard treats it implicitly.
        magneticHeat(T, p, I, source, q, jacobian = null) {
          const m = this.mesh, {linkA, linkB, linkCount, linkArea, topology: {nodes: P, links: M, from, to, axis}} = m;
          if (this.righiLeducActive) {
            const flows = this.conductionFlows(T, p);
            for (let k = 0; k < linkCount; k++) q[k] += flows[k] + p.k[k] * (T[linkB[k]] - T[linkA[k]]);
          }
          if (!this.nernstActive) return;
          const mean = [0, 0, 0];
          for (let c = 0; c < m.cellCount; c++) {
            const NB = this.materials[m.map[c]].nernst * this.B;
            if (NB === 0) continue;
            const turned = cross(this.b, this.cellMean(I, c, mean)), o = P * P * c;
            for (let i = 0; i < M; i++) {
              const k = M * c + i,
                Tm = (T[linkA[k]] + T[linkB[k]]) / 2,
                s = linkArea[axis[i]] * NB * turned[axis[i]],
                ett = s * Tm;
              TE.checkRange(ett, 'power');
              source[linkA[k]] -= ett;
              source[linkB[k]] += ett;
              q[k] += ett;
              if (jacobian) {
                const a = from[i], b = to[i], h = s / 2;
                jacobian[o + P * a + a] += h; jacobian[o + P * a + b] += h;
                jacobian[o + P * b + a] -= h; jacobian[o + P * b + b] -= h;
              }
            }
          }
        }
        // Mean flux density of cell c from the link flows, written to sum: per axis, the flow of the parallel links
        // over the cross-section of the cell. The z component of a planar model is 0.
        cellMean(flow, c, sum) {
          const {section, topology: {links: M, axis}} = this.mesh;
          sum[0] = sum[1] = sum[2] = 0;
          for (let i = 0; i < M; i++) sum[axis[i]] += flow[M * c + i];
          for (let d = 0; d < 3; d++) sum[d] /= section[d];
          return sum;
        }
        // Temperatures at the start of a run: T or, without it, 300 K, a trace uneven: a perfectly even or symmetric block would
        // stay so in the calculation, even where the least unevenness grows. Without a thermal anchor nothing evens it out again.
        initial(T) {
          const {n, x, y, z, lx, ly, depth} = this.mesh, uneven = TE.hasThermalAnchor({thermal: this.boundaries}) ? SOLVER.nonlinear.unevenStart : 0;
          T ??= Float64Array.from({length: n}, (_, i) => PHYSICS.initialTemperature * (1 + uneven * (x[i] + y[i] + z[i]) / (lx + ly + depth)));
          for (const [i, v] of this.thermal(0).fixed) T[i] = v;
          this.properties(T);
          return T;
        }
        heatResidual(T, t, target, gammaDt, atol = SOLVER.nonlinear.heatResidualAbsolute, rtol = SOLVER.nonlinear.heatResidualRelative) {
          const b = this.balance(T, t),
            bc = this.thermal(t),
            m = this.mesh;
          // Reused by the next time step, which starts from this exact state and time.
          this.lastBalance = {
            T,
            t,
            V: b.V,
            I: b.I,
            current: b.current,
            terminalVoltage: b.terminalVoltage
          };
          const {linkA, linkB, linkCount, n} = m, net = new Float64Array(n), stored = new Float64Array(n), scale = new Float64Array(n), // W
            stiffness = Float64Array.from(bc.diag, (h, i) => h + (gammaDt ? b.cap[i] / gammaDt : 0)); // W/K: the heat flow per kelvin at a node
          for (let i = 0; i < n; i++) {
            const v = b.source[i], exchanged = bc.rhs[i] - bc.diag[i] * T[i];
            if (gammaDt) stored[i] = b.cap[i] * (T[i] - target[i]) / gammaDt;
            net[i] = v + exchanged;
            scale[i] = Math.abs(v) + Math.abs(exchanged) + Math.abs(stored[i]);
          }
          const flows = this.righiLeducActive ? this.conductionFlows(T, b.p) : null;
          for (let k = 0; k < linkCount; k++) {
            const a = linkA[k], e = linkB[k], q = flows ? flows[k] : b.p.k[k] * (T[a] - T[e]);
            net[a] -= q;
            net[e] += q;
            scale[a] += Math.abs(q);
            scale[e] += Math.abs(q);
            stiffness[a] += b.p.k[k];
            stiffness[e] += b.p.k[k];
          }
          this.lastBalance.net = net;
          let normalized = 0,
            watts = 0;
          for (let i = 0; i < m.n; i++) if (!bc.fixed.has(i)) {
            const open = Math.abs(net[i] - stored[i]);
            watts = Math.max(watts, open);
            normalized = Math.max(normalized, open / (atol + rtol * scale[i] + SOLVER.nonlinear.heatResidualRounding * stiffness[i] * T[i]));
          }
          TE.assert(Number.isFinite(normalized), 'Nonfinite heat-balance residual.');
          return {
            normalized,
            watts
          };
        }
        // Picard iteration between the temperatures and the electrical solution, for one time step, or for the steady state without
        // gammaDt. Each iteration solves the heat equation for the change of T, with the heat balance of T on the right-hand side:
        // the tolerance of the linear solver is relative to what the balance still lacks. Solved for T itself, about 300 K, its error
        // times capacity / time step, or times the conductance across a thin layer, can exceed the heat flows of a node.
        // Some couplings contract slowly or not at all: the current that the Seebeck voltage drives at a high figure of merit ZT,
        // the Peltier heat of a weakly cooled block, and in a field the Ettingshausen heat. Mixing over the last iterations removes them.
        picard(t, target, gammaDt, {
          initial,
          tolerance = SOLVER.nonlinear.tolerance,
          maxIterations = SOLVER.nonlinear.maximumIterations,
          residualAtol = SOLVER.nonlinear.heatResidualAbsolute,
          residualRtol = SOLVER.nonlinear.heatResidualRelative,
          mixing = true
        } = {}) {
          TE.assert(Number.isFinite(tolerance) && tolerance > 0, 'Nonlinear tolerance must be positive.');
          TE.assert(Number.isInteger(maxIterations) && maxIterations >= 1, 'Nonlinear iteration limit must be a positive integer.');
          TE.assert([residualAtol, residualRtol].every(v => Number.isFinite(v) && v > 0), 'Heat residual tolerances must be positive and finite.');
          const m = this.mesh,
            bc = this.thermal(t),
            still = new Map([...bc.fixed.keys()].map(i => [i, 0])), // the change of the fixed nodes
            states = [],
            {idleIterations} = SOLVER.nonlinear;
          let T = Float64Array.from(initial),
            error = Infinity,
            least = Infinity, // the smallest update so far
            idle = 0, // iterations since then
            linearRtol = SOLVER.linear.changeTolerance,
            lastResidual = null;
          for (const [i, v] of bc.fixed) T[i] = v;
          for (let iteration = 0; iteration < maxIterations && idle < idleIterations; iteration++) {
            // Semi-implicit Peltier: a node source −T·c with c > 0 (Peltier cooling) is moved to the
            // diagonal by adding c·T to both sides. The fixed point, the SPD matrix and the acceptance
            // test are unchanged; a lagged cooling term would make Picard oscillate at high current.
            // Ettingshausen flows T_mid·s carry heat from node to node like a convection term: their exact
            // linearization at the current J goes into the matrix (TE.cellSystem), so the fixed point is
            // again unchanged. Lagged, they stall Picard or make it diverge.
            const b = this.balance(T, t),
              flows = this.conductionFlows(T, b.p),
              diag = new Float64Array(m.n),
              heat = new Float64Array(m.n); // that each node gains at T, W, less what a time step stores
            for (let i = 0; i < m.n; i++) {
              diag[i] = bc.diag[i] + Math.max(0, b.peltier[i]) + (gammaDt ? b.cap[i] / gammaDt : 0);
              heat[i] = b.source[i] + bc.rhs[i] - bc.diag[i] * T[i] - (gammaDt ? b.cap[i] * (T[i] - target[i]) / gammaDt : 0);
            }
            for (let k = 0; k < m.linkCount; k++) {
              heat[m.linkA[k]] -= flows[k];
              heat[m.linkB[k]] += flows[k];
            }
            const change = this.thermalSolve(b.p, diag, heat, still, new Float64Array(m.n), linearRtol, b.ettingshausen),
              candidate = plus(T, change);
            error = largest(change);
            TE.assert(candidate.every(v => Number.isFinite(v) && v > 0), 'Nonphysical temperature. Check excitation and material laws.');
            TE.checkRanges(candidate, 'temperature');
            if (error <= tolerance) {
              const residual = this.heatResidual(candidate, t, target, gammaDt, residualAtol, residualRtol);
              this.lastNonlinearDiagnostics = {
                iterations: iteration + 1,
                updateKelvin: error,
                heatResidualWatts: residual.watts,
                heatResidualNormalized: residual.normalized
              };
              if (residual.normalized <= 1) {
                // Converged, but a state past the second-law limit is not physical: reject it like any
                // result outside the operating range.
                const merit = this.nernstActive ? this.maxEttingshausenMerit(candidate) : null;
                if (merit && merit.value >= 1) throw Object.assign(new Error(TE.ettingshausenMessage(merit)), {final: true});
                return candidate;
              }
              // The update has converged but the heat balance has not: tighten the tolerance of the linear solver, down to a
              // limit; closer to rounding, the solvers would stall and fail with an unrelated message. The banded LU of the
              // magnetic model is exact to rounding and has no tolerance: there the next iteration only relinearizes.
              lastResidual = residual.normalized;
              if (!this.righiLeducActive && !b.ettingshausen || !TE.usesDirectSolver(m)) linearRtol = Math.max(linearRtol / SOLVER.linear.tighteningFactor, SOLVER.linear.tightestTolerance);
            }
            idle = error < least ? 0 : idle + 1;
            least = Math.min(least, error);
            states.push({x: T, f: change, gain: heat});
            if (states.length > SOLVER.mixing.states) states.shift();
            const next = mixing && mixed(states);
            T = next && this.lawsHold(next) ? next : candidate;
          }
          const merit = this.nernstActive ? this.maxEttingshausenMerit(T) : null;
          throw new Error(`Nonlinear thermal iteration failed (update ${error.toExponential(2)} K${lastResidual === null ? '' : `, heat-balance residual ${lastResidual.toExponential(2)}`}). ` +
            (merit && merit.value >= 1 ? TE.ettingshausenMessage(merit) + ' ' : '') +
            (gammaDt && t !== null ? 'Reduce the excitation or use more time steps per period.' : 'Reduce the excitation, or check the materials and h.'));
        }
        // Whether the temperatures T are in the operating range and in that of the material laws.
        lawsHold(T) {
          try {
            this.properties(T);
            return true;
          } catch {
            return false;
          }
        }
        // Largest Ettingshausen figure of merit over the nodes (see TE.ettingshausenMerit), for error messages.
        maxEttingshausenMerit(T) {
          let best = {value: 0, T: 0, name: ''};
          const {map, cellNode, cellCount, topology: {nodes: P}} = this.mesh;
          for (let c = 0; c < cellCount; c++) {
            const a = this.materials[map[c]];
            for (let p = P * c; p < P * (c + 1); p++) {
              const i = cellNode[p], value = TE.ettingshausenMerit(a.electricalResistivity(T[i]), a.thermalConductivity(T[i]), a, T[i], this.B);
              if (value > best.value) best = {value, T: T[i], name: a.name};
            }
          }
          return best;
        }
        snapshot(T, t = 0, solved = null) {
          const m = this.mesh,
            b = this.balance(T, t, solved),
            {linkA, linkB, linkCount} = m,
            letters = TE.isVolume(m) ? ['x', 'y', 'z'] : ['x', 'y'],
            fields = Object.fromEntries(TE.cellFields(m).map(key => [key, new Float64Array(m.cellCount)])),
            mean = [0, 0, 0];
          for (const [name, flow] of [['J', b.I], ['q', b.q]]) for (let c = 0; c < m.cellCount; c++) {
            this.cellMean(flow, c, mean);
            for (let d = 0; d < letters.length; d++) fields[name + letters[d]][c] = mean[d];
          }
          for (const [key, values] of Object.entries(fields)) {
            TE.checkRanges(values, key);
            fields[key] = Array.from(values);
          }
          const bc = this.thermal(t),
            res = new Float64Array(m.n);
          for (let i = 0; i < m.n; i++) res[i] = b.source[i] + bc.rhs[i] - bc.diag[i] * T[i];
          const flows = this.righiLeducActive ? this.conductionFlows(T, b.p) : null;
          for (let k = 0; k < linkCount; k++) {
            const v = flows ? flows[k] : b.p.k[k] * (T[linkA[k]] - T[linkB[k]]);
            res[linkA[k]] -= v;
            res[linkB[k]] += v;
          }
          // Heat (W, positive outward) through each face. A node held by two or three fixed faces shares its heat by area,
          // except the Peltier heat of the terminal current, which crosses the face of the electrode.
          let heatOut = 0;
          const faceHeat = {}, held = this.heldArea ??= this.fixedArea(), contact = this.contactFace ??= this.electrodeFaces();
          for (const [side, faces] of Object.entries(m.sides)) {
            const c = this.boundaries[side],
              v = TE.boundarySignal(c.value, t, this.frequency);
            let heat = 0;
            for (const {node, A} of faces) {
              if (c.kind === 'temperature') {
                const carried = contact.has(node) ? -T[node] * b.peltier[node] : 0;
                heat += (res[node] - carried) * A / held[node] + (contact.get(node) === side ? carried : 0);
                continue;
              }
              const flow = A * (c.kind === 'flux' ? v : (c.h ?? 0) * (T[node] - v));
              heatOut += flow;
              heat += flow;
            }
            faceHeat[side] = heat;
          }
          for (const [i] of bc.fixed) heatOut += res[i];
          const electricalPower = b.current * b.terminalVoltage;
          TE.checkRange(electricalPower, 'power');
          TE.assert([electricalPower, heatOut].every(Number.isFinite) && TE.allFinite(res), 'Derived current density, heat flux or power exceeds the finite numerical range.');
          return {
            temperature: Array.from(T),
            voltage: Array.from(b.V),
            ...fields,
            current: b.current,
            terminalVoltage: b.terminalVoltage,
            electricalPower,
            // Heat leaving through the boundaries minus absorbed electrical power U·I: zero in a steady state.
            // In a periodic run it is the rate of change of the stored heat, and only its cycle mean vanishes.
            energyResidual: heatOut - electricalPower,
            faceHeat,
            freeResidualWatts: res.reduce((largest, v, i) => bc.fixed.has(i) ? largest : Math.max(largest, Math.abs(v)), 0)
          };
        }
        // Area of the fixed-temperature faces at each node.
        fixedArea() {
          const area = new Float64Array(this.mesh.n);
          for (const [side, faces] of Object.entries(this.mesh.sides)) if (this.boundaries[side].kind === 'temperature') for (const {node, A} of faces) area[node] += A;
          return area;
        }
        // Face of the electrode at each of its nodes, for electrodes on fixed-temperature faces.
        electrodeFaces() {
          const {sourceSide, sinkSide} = this.electrical;
          return new Map([[this.source, sourceSide], [this.sink, sinkSide]].flatMap(([nodes, side]) => this.boundaries[side].kind === 'temperature' ? nodes.map(node => [node, side]) : []));
        }
        // The steady state that the block reaches in time from the temperatures T, for a model whose state the iteration does not find:
        // on its way it can leave the range of a material law although the state lies inside. Steps of backward Euler, each as long as
        // the iteration allows, with a change of at most about longestChange times the temperature. Whenever the fastest change has
        // slowed down to half its rate, `solve` starts again from there. After idleSteps steps without that, or at rest, there is no
        // such state: at rest means that a step longer than all the time before changes less than the tolerance of the steps.
        follow(T, solve) {
          const {longestChange, growth, reduction, idleSteps, tolerance} = SOLVER.following,
            {fixed} = this.thermal(null),
            largest = values => values.reduce((most, v, i) => fixed.has(i) ? most : Math.max(most, Math.abs(v)), 0);
          this.heatResidual(T, null, null, 0);
          const cap = this.heatCapacity(T);
          let lowest = largest(this.lastBalance.net.map((heat, i) => heat / cap[i] / T[i])), // relative rate of the fastest change, 1/s
            dt = longestChange / lowest, time = 0, resting = false, idle = 0, path = '', reason;
          while (idle++ < idleSteps) {
            let next;
            try {
              next = this.picard(null, T, dt, {initial: T, tolerance, residualAtol: Number.MAX_VALUE});
            } catch (error) {
              if (error?.final) throw error;
              reason = error;
              dt /= reduction;
              continue;
            }
            const step = next.map((v, i) => v - T[i]), change = largest(step.map((v, i) => v / T[i])), rate = change / dt;
            if (change <= 2 * longestChange) {
              T = next;
              resting = dt > time && largest(step) <= tolerance;
              time += dt;
              const {lo, hi} = TE.valueRange(T), at = [...new Set([lo, hi].map(TE.shortNumber))].join('–');
              path = `: followed in time, the block ${resting ? `comes to rest at ${at} K, but the calculation does not settle there: small differences in temperature probably grow`
                : `is at ${at} K and still changes by up to ${TE.shortNumber(largest(step) / dt)} K/s`}`;
            }
            dt *= Math.min(growth, longestChange / change);
            if (change > 2 * longestChange || rate > lowest / 2) continue;
            lowest = rate;
            if (!resting) idle = 0;
            try {
              return solve(T);
            } catch (error) {
              if (error?.final) throw error;
              reason = error;
            }
          }
          throw Object.assign(new Error(`No ${resting ? 'stable ' : ''}steady state found${path}.${reason ? ' ' + reason.message : ''}`), {unsteady: true});
        }
        // The stable steady state, found from the temperatures T; in a periodic run that under the mean heat of a cycle.
        steadyState(T, options) {
          const solve = initial => this.picard(null, null, 0, {...options, initial});
          try {
            return solve(T);
          } catch (error) {
            if (error?.final) throw error;
            return this.follow(T, solve);
          }
        }
        solveSteady(options) {
          this.frequency = 0;
          TE.assert(TE.hasThermalAnchor({thermal: this.boundaries}), 'Steady state requires a thermal anchor.');
          return {
            ...this.snapshot(this.steadyState(this.initial(), options), null),
            diagnostics: {
              ...this.lastNonlinearDiagnostics
            },
            method: 'steady',
            converged: true
          };
        }
        // Temperature change that would balance, in the steady state, the heat that each node keeps, a mean over a cycle (W).
        steadyCorrection(T, kept) {
          const {p} = this.properties(T), {fixed, diag} = this.thermal(0);
          for (const i of fixed.keys()) fixed.set(i, 0);
          return TE.graphSolve(this.mesh, p.k, diag, kept, fixed, {rtol: SOLVER.extrapolation.steadyTolerance});
        }
        // Tolerances of a periodic state, from the temperatures of a cycle: of the change from cycle to cycle, at each node,
        // and of the distance to the periodic state. Both are a share of what the cycle shows, of the largest swing at a node
        // and of the span of all temperatures with those outside, and never finer than the rounding of T.
        cycleTolerances(history, atol, rtol) {
          const {signalShare, stepShare, temperatureRounding} = SOLVER.periodic, {least, most, swing} = TE.nodeExtremes(history),
            outside = Object.values(this.boundaries).filter(b => b.kind === 'convection' && b.h > 0).flatMap(b => TE.signalExtremes(b.value)),
            {lo, hi} = TE.valueRange(least, most, outside), rounding = temperatureRounding * hi, share = Math.max(rounding, signalShare * swing);
          return {change: most.map(T => Math.min(atol + rtol * T, share)), distance: Math.max(rounding, signalShare * (hi - lo)), step: Math.max(rounding, stepShare * share), span: hi - lo};
        }
        solvePeriodic(frequency, {
          samples,
          maxPeriods,
          minPeriods = SOLVER.periodic.minimumCycles,
          periodicAtol = SOLVER.periodic.temperatureAbsolute,
          periodicRtol = SOLVER.periodic.temperatureRelative,
          tolerance = SOLVER.nonlinear.tolerance,
          harmonicVoltageAtol = null,
          harmonicCurrentAtol = SOLVER.periodic.harmonicCurrentAbsolute,
          harmonicRtol = SOLVER.periodic.harmonicRelative,
          extrapolate = true,
          checkpointEvery = SOLVER.periodic.checkpointEveryCycles,
          checkpointIntervalMs = SOLVER.periodic.checkpointIntervalMs,
          onProgress = () => {},
          onCheckpoint
        } = {}) {
          TE.assert(Number.isFinite(frequency) && frequency > 0, 'Frequency must be positive.');
          const {solverMinimum, solverMaximum} = LIMITS.samplesPerPeriod;
          TE.assert(Number.isInteger(samples) && samples >= solverMinimum && samples <= solverMaximum, `Use ${solverMinimum}–${solverMaximum} integer steps per period.`);
          TE.assert(Number.isInteger(maxPeriods) && maxPeriods <= LIMITS.cycles.maximum && Number.isInteger(minPeriods) && maxPeriods >= minPeriods && minPeriods >= 2, 'Invalid cycle limit.');
          TE.assert([periodicAtol, periodicRtol, tolerance, harmonicCurrentAtol, harmonicRtol].every(v => Number.isFinite(v) && v > 0) && (harmonicVoltageAtol === null || Number.isFinite(harmonicVoltageAtol) && harmonicVoltageAtol > 0), 'Solver tolerances must be positive and finite.');
          TE.assert(Number.isInteger(checkpointEvery) && checkpointEvery >= 1 && Number.isFinite(checkpointIntervalMs) && checkpointIntervalMs >= 0, 'Invalid checkpoint cadence.');
          TE.assert(Number.isFinite(1 / (frequency * samples)) && 1 / (frequency * samples) > 0, 'Unrepresentable time step.');
          TE.assert(TE.estimateRetainedBytes({
            nx: this.mesh.nx,
            ny: this.mesh.ny,
            nz: this.mesh.nz,
            samples
          }) <= TE.retainedMemoryLimit, `Periodic retained data exceeds the ${TE.sizeText(TE.retainedMemoryLimit)} estimate. Reduce mesh size or time steps.`);
          this.frequency = frequency;
          // The periodic state lies near the steady state under the mean heat of a cycle. Where there is none, the run starts at 300 K, and
          // its result can be a state that no block stays in.
          const anchored = TE.hasThermalAnchor({thermal: this.boundaries});
          let T = this.initial();
          if (anchored) try {
            T = this.initial(this.steadyState(T));
          } catch (error) {
            if (!error?.unsteady) throw error;
            this.noSteadyState = true;
          }
          this.openCurrents = SOLVER.linear.correction.openCurrents; // a small signal lowers it
          this.electricCache = null;
          let older = null,
            cycleEnd = null, // state at the end of the last cycle, before a jump
            jumped = null, // the jump at the start of the cycle that runs
            previous = null,
            previousTerminal = null,
            history,
            solutions,
            terminal,
            cycle,
            error = Infinity;
          let temperatureError = Infinity,
            harmonicError = Infinity,
            lastCheckpoint = 0,
            packageMs = 0,
            maxHeatResidual = 0,
            maxHeatResidualWatts = 0,
            cycleStarts = [],
            stepTolerance = tolerance, // K, of the time steps
            extrapolations = 0;
          const dt = 1 / (frequency * samples),
            predictor = new StepPredictor(this.mesh.n),
            jumps = new CycleJumps(this.mesh.n);
          // Keep the voltage test consistent with the temperature test: a cycle-to-cycle temperature
          // change of periodicAtol across the strongest Seebeck coefficient moves the terminal voltage
          // by about αmax·periodicAtol. A much stricter voltage tolerance would set the cycle count
          // through the slowly settling DC Seebeck offset, long after 1ω had converged.
          const alphaMax = this.properties(T).p.alpha.reduce((s, v) => Math.max(s, Math.abs(v)), 0);
          harmonicVoltageAtol = harmonicVoltageAtol ?? Math.max(SOLVER.periodic.harmonicVoltageMinimum, alphaMax * periodicAtol);
          const fieldKeys = TE.cellFields(this.mesh);
          const packageCycle = converged => {
            const traces = {
              temperature: history,
              voltage: [],
              ...Object.fromEntries(fieldKeys.map(key => [key, []])),
              current: terminal.current,
              terminalVoltage: terminal.terminalVoltage
            };
            // Build retained fields directly; avoid a second full array of snapshot objects.
            // Cycle energy balance: in a periodic state the stored heat returns to its starting value, so the
            // cycle means of the boundary heat outflow and of U·I are equal. Their difference is the mean rate
            // of heat storage: an independent check of periodicity (thermal drift, missing anchor).
            let cycleEnergyResidual = 0,
              cycleMeanPower = 0;
            const faceHeat = Object.fromEntries(TE.sides.map(side => [side, 0]));
            // The snapshots take the electrical solutions of the time steps. Solving again would change the starting
            // values and the stored preconditioners of the next step. Checkpoints follow the wall clock, so the
            // run would then differ in its last digits from one execution to the next.
            for (let i = 0; i < samples; i++) {
              const record = this.snapshot(history[i], ((cycle - 1) * samples + i) * dt, solutions[i]);
              for (const key of ['voltage', ...fieldKeys]) traces[key].push(record[key]);
              cycleEnergyResidual += record.energyResidual / samples;
              cycleMeanPower += record.electricalPower / samples;
              for (const side of TE.sides) faceHeat[side] += record.faceHeat[side] / samples;
            }
            const harmonics = {};
            for (const [key, value] of Object.entries(traces)) harmonics[key] = TE.extractHarmonics(value, 3);
            return {
              ...traces,
              harmonics,
              faceHeat,
              time: Array.from({
                length: samples
              }, (_, i) => i * dt),
              frequency,
              samples,
              periods: cycle,
              cycleStartTime: (cycle - 1) / frequency,
              periodicError: Number.isFinite(error) ? error : null,
              finalTemperature: Array.from(T),
              method: this.hallActive || this.righiLeducActive
                ? `${TE.periodicMethod} / ${this.hallActive ? TE.nonsymmetricSolverName(this.mesh) : 'matrix-free CG'} (electrical), ${this.righiLeducActive || this.nernstActive ? TE.nonsymmetricSolverName(this.mesh) : 'matrix-free CG'} (thermal)`
                : TE.periodicMethod + ' / matrix-free CG',
              converged,
              diagnostics: {
                temperatureCycleError: Number.isFinite(temperatureError) ? temperatureError : null,
                terminalHarmonicError: Number.isFinite(harmonicError) ? harmonicError : null,
                heatResidualNormalized: maxHeatResidual,
                heatResidualWatts: maxHeatResidualWatts,
                cycleEnergyResidualWatts: cycleEnergyResidual,
                cycleMeanPowerWatts: cycleMeanPower,
                harmonicVoltageAtol,
                harmonicCurrentAtol,
                harmonicRtol,
                cycleExtrapolations: extrapolations
              }
            };
          };
          for (cycle = 1; cycle <= maxPeriods; cycle++) {
            const lastCycle = history;
            history = [];
            solutions = [];
            terminal = {
              current: [],
              terminalVoltage: []
            };
            maxHeatResidual = 0;
            maxHeatResidualWatts = 0;
            const kept = new Float64Array(this.mesh.n); // heat that each node keeps, a mean over the cycle, W
            for (let j = 0; j < samples; j++) {
              history.push(Array.from(T));
              const time = ((cycle - 1) * samples + j) * dt;
              const cached = this.lastBalance,
                electrical = cached && cached.T === T && cached.t === time ? cached : this.electric(T, this.properties(T).p, time);
              solutions.push(electrical);
              terminal.current.push(electrical.current);
              terminal.terminalVoltage.push(electrical.terminalVoltage);
              const target = T.map((v, i) => older ? 4 * v / 3 - older[i] / 3 : v),
                gamma = older ? 2 / 3 : 1;
              const predicted = predictor.next(T, lastCycle?.[j], j + 1 < samples ? lastCycle?.[j + 1] : lastCycle && cycleEnd);
              const next = this.picard(((cycle - 1) * samples + j + 1) * dt, target, gamma * dt, {
                initial: predicted,
                tolerance: stepTolerance
              });
              predictor.learn(next);
              older = T;
              T = next;
              const {net} = this.lastBalance;
              for (let i = 0; i < kept.length; i++) kept[i] += net[i] / samples;
              maxHeatResidual = Math.max(maxHeatResidual, this.lastNonlinearDiagnostics.heatResidualNormalized);
              maxHeatResidualWatts = Math.max(maxHeatResidualWatts, this.lastNonlinearDiagnostics.heatResidualWatts);
              if (j % Math.max(1, Math.floor(samples / SOLVER.periodic.progressPerCycle)) === 0 || j === samples - 1) onProgress({
                cycle,
                maxPeriods,
                step: j + 1,
                samples,
                error: Number.isFinite(error) ? error : null
              });
            }
            const terminalHarmonics = {
              current: TE.extractHarmonics(terminal.current),
              terminalVoltage: TE.extractHarmonics(terminal.terminalVoltage)
            };
            const allowed = this.cycleTolerances(history, periodicAtol, periodicRtol),
              shift = anchored ? this.steadyCorrection(T, kept) : null;
            // The errors of the time steps must stay below the change that is judged. Those of the electrical solutions change the
            // heating, and with it the temperatures by about the same share of their span.
            stepTolerance = Math.min(stepTolerance, allowed.step);
            const openCurrents = Math.max(SOLVER.linear.tightestTolerance, stepTolerance / allowed.span);
            if (openCurrents < this.openCurrents) {
              this.openCurrents = openCurrents;
              this.electricCache = null;
            }
            if (previous) {
              temperatureError = shift ? shift.reduce((most, v) => Math.max(most, Math.abs(v)), 0) / allowed.distance : 0;
              history.forEach((row, j) => row.forEach((v, i) => temperatureError = Math.max(temperatureError, Math.abs(v - previous[j][i]) / allowed.change[i])));
              harmonicError = 0;
              for (const key of ['current', 'terminalVoltage']) for (let n = 0; n <= 3; n++) {
                const a = terminalHarmonics[key][n],
                  b = previousTerminal[key][n],
                  atol = key === 'current' ? harmonicCurrentAtol : harmonicVoltageAtol;
                harmonicError = Math.max(harmonicError, Math.hypot(a.re - b.re, a.im - b.im) / (atol + harmonicRtol * Math.max(Math.hypot(a.re, a.im), Math.hypot(b.re, b.im))));
              }
              error = Math.max(temperatureError, harmonicError, maxHeatResidual);
            }
            onProgress({
              cycle,
              maxPeriods,
              step: samples,
              samples,
              error: Number.isFinite(error) ? error : null
            });
            if (cycle >= minPeriods && error <= 1) return packageCycle(true);
            // First and last cycles are always saved. Intermediate checkpoints re-evaluate every sample
            // and are throttled so packaging stays below about 10% of the run time.
            const now = Date.now();
            if (onCheckpoint && (cycle === 1 || cycle === maxPeriods || (cycle % checkpointEvery === 0 || now - lastCheckpoint >= checkpointIntervalMs) && now - lastCheckpoint >= SOLVER.periodic.checkpointCostRatio * packageMs)) {
              onCheckpoint(packageCycle(false));
              const done = Date.now();
              packageMs = done - now;
              lastCheckpoint = done;
            }
            previous = history;
            previousTerminal = terminalHarmonics;
            // The predictor compares the next cycle with the one that has just ended, which may have begun with a jump of its own.
            if (jumped) predictor.shift(jumped.map(v => -v));
            jumped = null;
            cycleEnd = T;
            // Cycle extrapolation: move the state at the start of the next cycle closer to the periodic one. Only a starting
            // state changes: acceptance still compares two unextrapolated cycles with unchanged tolerances. Never within the
            // last two cycles.
            if (!extrapolate || cycle > maxPeriods - 2) continue;
            let proposals = [];
            if (anchored) proposals = jumps.propose({samples, start: history[0], T, older, shift, scale: allowed.change, accepted: allowed.distance});
            else {
              // The slowest thermal mode dominates: successive cycle-start states differ by d_k ≈ λ·d_(k−1).
              cycleStarts.push(T);
              if (cycleStarts.length > 3) cycleStarts.shift();
              const jump = cycleStarts.length === 3 && TE.cycleExtrapolation(cycleStarts);
              if (jump) proposals = [{T: T.map((v, i) => v + jump.shift[i]), older: older.map((v, i) => v + jump.shift[i])}];
            }
            for (const state of proposals) {
              try {
                this.properties(state.T);
                this.properties(state.older);
              } catch {
                continue; // Outside the operating range or a material law: the next proposal, or a plain cycle.
              }
              jumped = state.T.map((v, i) => v - T[i]);
              predictor.shift(jumped);
              ({T, older} = state);
              if (anchored) jumps.accept(state);
              previous = null;
              previousTerminal = null;
              cycleStarts = [];
              error = temperatureError = harmonicError = Infinity;
              extrapolations++;
              break;
            }
          }
          const failure = new Error(`Periodic state not reached in ${maxPeriods} cycles (combined error ${error.toExponential(2)}).${anchored ? '' : ' ' + TE.anchorHint}`);
          failure.unconverged = true;
          throw failure;
        }
      }
      TE.VolumeSolver = VolumeSolver;
    })(globalThis.TE);

    /* Conservative retained-data budget, separate from temporary export memory. */
    (function (TE) {
      TE.retainedMemoryLimit = LIMITS.retainedBytes;
      TE.estimateRetainedBytes = (c, points = 1) => points * c.samples * (2 * TE.nodeCount(c) + TE.cellFields(c).length * TE.cellCount(c)) * LIMITS.retainedBytesPerValue;
    })(globalThis.TE);

    /* Shared validation for UI, JSON import and worker. Errors retain field paths. */
    (function (TE) {
      TE.validateConfig = c => {
        const errors = [],
          add = (path, message) => errors.push({
            path,
            message
          });
        const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
        const finite = (v, p) => {
          if (typeof v !== 'number' || !Number.isFinite(v)) {
            add(p, 'Must be a finite number.');
            return false;
          }
          return true;
        };
        const positive = (v, p) => {
          if (!finite(v, p)) return false;
          if (v <= 0) {
            add(p, 'Must be strictly positive (greater than zero).');
            return false;
          }
          return true;
        };
        const integer = (v, p, min, max = Infinity) => {
          if (!finite(v, p)) return false;
          if (!Number.isInteger(v) || v < min || v > max) {
            add(p, `Must be an integer from ${min}${max === Infinity ? ' upward' : ' to ' + max}.`);
            return false;
          }
          return true;
        };
        if (!object(c)) return [{
          path: 'model',
          message: 'The model must be a JSON object.'
        }];
        if (!['steady', 'periodic'].includes(c.mode)) add('mode', 'Select steady or periodic mode.');
        const periodic = c.mode === 'periodic';
        const nxOK = integer(c.nx, 'nx', 2),
          nyOK = integer(c.ny, 'ny', 1),
          nzOK = c.nz === undefined || integer(c.nz, 'nz', 1),
          gridOK = nxOK && nyOK && nzOK,
          volume = nzOK && TE.isVolume(c),
          nodeLimit = TE.nodeLimit(c.mode, c);
        // Field (T): magneticField is Bz; Bx and By exist only with a resolved thickness. Absent means 0.
        let fieldOK = true;
        const strongest = Math.max(...TE.fieldVector(c).map(Math.abs));
        for (const key of ['magneticFieldX', 'magneticFieldY', 'magneticField']) {
          if (c[key] === undefined) continue;
          if (!finite(c[key], key)) fieldOK = false;
          else if (TE.fieldStrength(c) > LIMITS.magneticField * (1 + RESOLUTION.fieldRounding) && (Math.abs(c[key]) > LIMITS.magneticField || Math.abs(c[key]) === strongest)) add(key, `The field may be at most ${LIMITS.magneticField} T; |B| is ${Number(TE.fieldStrength(c).toPrecision(5))} T.`);
          else if (key !== 'magneticField' && c[key] !== 0 && nzOK && !volume) add(key, 'An in-plane field needs a resolved thickness: use Nz ≥ 2, or set it to 0.');
        }
        const field = fieldOK ? TE.fieldStrength(c) : NaN;
        if (gridOK && TE.nodeCount(c) > nodeLimit) {
          const kind = periodic ? 'A periodic (AC) model' : 'The mesh';
          add('nx', `${kind} may contain at most ${nodeLimit} nodes; this mesh has ${TE.nodeCount(c)}.`);
          add('ny', `Reduce Nx${volume ? ', Ny or Nz' : ' or Ny'} to stay at or below ${nodeLimit} nodes.`);
          if (volume) add('nz', `Reduce Nx, Ny or Nz to stay at or below ${nodeLimit} nodes.`);
        }
        const lxOK = positive(c.lx, 'lx'),
          lyOK = positive(c.ly, 'ly'),
          depthOK = positive(c.depth, 'depth');
        if (gridOK && lxOK && lyOK && depthOK) {
          const dx = c.lx / c.nx,
            dy = c.ly / c.ny,
            dz = c.depth / TE.layers(c),
            share = volume ? 4 : 2;
          for (const v of [dx, dy, dz, dx * dy * dz / (2 * share), dx * dz / share, dy * dz / share, dx * dy / share, c.lx * c.ly * c.depth]) if (!Number.isFinite(v) || v <= 0) {
            add('depth', 'Dimensions produce zero or overflowing cell volumes/areas. Use numerically representable dimensions.');
            break;
          }
        }
        if (finite(c.frequency, 'frequency') && (periodic ? c.frequency <= 0 : c.frequency < 0)) add('frequency', periodic ? 'Frequency must be strictly positive for a periodic run.' : 'Frequency cannot be negative.');
        // The range of steps per period that the editor offers and project import requires. The solver's own
        // guard (solvePeriodic) stays wider for direct numerical use.
        const samplesOK = integer(c.samples, 'samples', LIMITS.samplesPerPeriod.options[0], LIMITS.samplesPerPeriod.options.at(-1));
        if (periodic && gridOK && samplesOK && TE.estimateRetainedBytes(c) > TE.retainedMemoryLimit) add('samples', `Periodic retained data exceeds the ${TE.sizeText(TE.retainedMemoryLimit)} estimate. Reduce mesh size or time steps.`);
        integer(c.maxPeriods, 'maxPeriods', LIMITS.cycles.minimum, LIMITS.cycles.maximum);
        if (periodic && Number.isFinite(c.frequency) && c.frequency > 0 && samplesOK) {
          const dt = 1 / (c.frequency * c.samples);
          if (!Number.isFinite(dt) || dt <= 0) add('frequency', 'The frequency and step count produce an unrepresentable time step.');
        }
        function signal(s, path) {
          if (typeof s === 'number') {
            finite(s, path + '.bias');
            return {
              bias: s,
              amplitude: 0,
              phase: 0
            };
          }
          if (!object(s)) {
            add(path, 'Use a finite scalar or a bias/amplitude/phase object.');
            return null;
          }
          const p = {
            bias: s.bias ?? 0,
            amplitude: s.amplitude ?? 0,
            phase: s.phase ?? 0
          };
          for (const k of Object.keys(p)) if (s[k] === null) {
            add(path + '.' + k, 'Null is not a number.');
            p[k] = NaN;
          } else finite(p[k], path + '.' + k);
          if (Number.isFinite(p.bias) && Number.isFinite(p.amplitude) && (!Number.isFinite(p.bias + Math.abs(p.amplitude)) || !Number.isFinite(p.bias - Math.abs(p.amplitude)))) add(path + '.amplitude', 'Bias and amplitude overflow the representable signal range.');
          return p;
        }
        const probeTemperatures = new Set([PHYSICS.initialTemperature]),
          thermalSignals = {};
        if (!object(c.thermal)) add('thermal', 'Define the thermal boundaries of the −X, +X, −Y and +Y faces.');
        else for (const side of Object.keys(c.thermal)) if (!TE.sides.includes(side)) add('thermal', 'Unknown thermal boundary: ' + side);
        for (const side of TE.sides) {
          const b = c.thermal?.[side],
            p = 'thermal.' + side;
          if (b === undefined && TE.isFace(side)) continue; // an absent ±Z face is insulated
          if (!object(b)) {
            add(p, 'Define this thermal boundary.');
            continue;
          }
          if (!['temperature', 'flux', 'convection'].includes(b.kind)) add(p + '.kind', 'Unknown thermal condition.');
          else if (b.kind === 'temperature' && TE.isFace(side) && nzOK && !volume) add(p + '.kind', 'With one layer, a fixed temperature here would fix the whole plate. Use flux or convection, or resolve the thickness (Nz ≥ 2).');
          const s = signal(b.value, p + '.value');
          thermalSignals[side] = s;
          const h = b.h === undefined ? 0 : b.h;
          if (finite(h, p + '.h') && h < 0) add(p + '.h', 'Convection h must be nonnegative.');
          // A convection side with h = 0 exchanges no heat: its ambient value is inactive and not checked.
          const active = b.kind === 'temperature' || b.kind === 'convection' && Number.isFinite(h) && h > 0;
          if (s && active && Object.values(s).every(Number.isFinite)) {
            const low = s.bias - (periodic ? Math.abs(s.amplitude) : 0),
              high = s.bias + (periodic ? Math.abs(s.amplitude) : 0);
            if (low <= 0 || !Number.isFinite(high)) {
              const msg = periodic ? 'Temperature must stay above 0 K for the entire cycle: DC > |AC peak|.' : 'Absolute temperature must be strictly greater than 0 K.';
              add(p + '.value.bias', msg);
              if (periodic) add(p + '.value.amplitude', msg);
            } else if (b.kind === 'temperature' && (low < LIMITS.temperature.minimum || high > TE.resultLimits.temperature)) {
              const msg = `Prescribed temperature must stay within the application operating range ${LIMITS.temperature.minimum}–${TE.resultLimits.temperature} K${periodic ? ' for the entire cycle' : ''}.`;
              add(p + '.value.bias', msg);
              if (periodic) add(p + '.value.amplitude', msg);
            } else {
              // Convection specifies the ambient, not the solid temperature. Material laws are
              // evaluated only within the solid's operating envelope; runtime checks still apply.
              probeTemperatures.add(Math.max(LIMITS.temperature.minimum, Math.min(TE.resultLimits.temperature, low)));
              probeTemperatures.add(Math.max(LIMITS.temperature.minimum, Math.min(TE.resultLimits.temperature, high)));
            }
          }
        }
        // Compare whole prescribed waveforms at shared Dirichlet corners, not only t=0.
        const joints = TE.sides.flatMap((a, i) => TE.sides.slice(i + 1).filter(b => TE.faceNormal(a) !== TE.faceNormal(b)).map(b => [a, b]));
        for (const [a, b] of joints) {
          if (c.thermal?.[a]?.kind !== 'temperature' || c.thermal?.[b]?.kind !== 'temperature') continue;
          const x = thermalSignals[a],
            y = thermalSignals[b];
          if (!x || !y || ![...Object.values(x), ...Object.values(y)].every(Number.isFinite)) continue;
          const phasor = s => [s.bias, periodic ? s.amplitude * Math.cos(TE.phaseRadians(s.phase)) : 0, periodic ? s.amplitude * Math.sin(TE.phaseRadians(s.phase)) : 0];
          const X = phasor(x),
            Y = phasor(y);
          if (X.some((v, i) => Math.abs(v - Y[i]) > RESOLUTION.cornerTemperature)) {
            add(`thermal.${a}.value.bias`, `Temperature waveforms conflict where the ${TE.faceName(a)} and ${TE.faceName(b)} faces meet.`);
            add(`thermal.${b}.value.bias`, `Temperature waveforms conflict where the ${TE.faceName(a)} and ${TE.faceName(b)} faces meet.`);
          }
        }
        if (c.mode === 'steady' && object(c.thermal) && !TE.hasThermalAnchor(c)) add('thermal', 'A steady problem needs a thermal anchor: an imposed temperature or convection with h > 0.');
        const mats = c.materials, painted = new Set(Array.isArray(c.materialMap) ? c.materialMap : []);
        if (!Array.isArray(mats) || mats.length < 1 || mats.length > LIMITS.materials) add('materials', `Define between 1 and ${LIMITS.materials} materials.`);else mats.forEach((m, i) => {
          const p = `materials.${i}`;
          if (!object(m)) {
            add(p, 'Invalid material definition.');
            return;
          }
          if (m.name !== undefined && (typeof m.name !== 'string' || !m.name.trim())) add(p + '.name', 'Material name cannot be empty.');
          else if (m.name !== undefined && m.name.length > LIMITS.materialNameLength) add(p + '.name', `Material name must have at most ${LIMITS.materialNameLength} characters.`);
          function law(value, path, isPositive) {
            if (typeof value === 'number') {
              if (isPositive) positive(value, path);else finite(value, path);
              return;
            }
            if (typeof value === 'function') return; // Supported only through the source/API, never through JSON eval.
            if (!object(value) || !['linear', 'inverseLinear'].includes(value.type)) {
              add(path, 'Use a number or a supported temperature-dependent law.');
              return;
            }
            finite(value.value, path);
            if (value.slope !== undefined) finite(value.slope, path);
            if (value.reference !== undefined) positive(value.reference, path);
          }
          for (const k of ['rho', 'Cp', 'k', 'sigma', 'alpha']) law(m[k], p + '.' + k, k !== 'alpha');
          for (const k of ['beta', 'alphaSlope', 'hall', 'nernst', 'righiLeduc', 'magnetoresistance']) if (m[k] !== undefined) finite(m[k], p + '.' + k);
          // What follows depends on the temperatures and the field of the model, which reach painted materials only.
          if (!painted.has(i)) return;
          if (typeof m.magnetoresistance === 'number' && Number.isFinite(field) && !(1 + m.magnetoresistance * field * field > 0)) add(p + '.magnetoresistance', 'Resistivity must stay positive in the field: 1 + m·B² > 0.');
          // Catch inadmissible laws at the reference, initial and prescribed extreme temperatures.
          for (const key of ['rho', 'Cp', 'k', 'sigma', 'alpha']) {
            if (errors.some(e => e.path === p + '.' + key)) continue;
            const prop = key === 'sigma' ? TE.sigmaLaw(m) : key === 'alpha' ? TE.alphaLaw(m) : m[key];
            for (const T of probeTemperatures) {
              try {
                const v = TE.law(prop, T);
                if (!Number.isFinite(v) || key !== 'alpha' && v <= 0) throw new Error();
              } catch {
                add(p + '.' + key, `${key} must be ${key === 'alpha' ? 'finite' : 'finite and strictly positive'} at ${T.toPrecision(6)} K. Check its temperature law.`);
                break;
              }
            }
          }
          if (!errors.some(e => e.path === p + '.rho' || e.path === p + '.Cp')) for (const T of probeTemperatures) {
            try {
              const capacity = TE.law(m.rho, T) * TE.law(m.Cp, T);
              if (!Number.isFinite(capacity) || capacity <= 0) throw new Error();
            } catch {
              add(p + '.Cp', 'Density × heat capacity must be finite and strictly positive.');
              break;
            }
          }
          // Second law in the field: the Ettingshausen figure of merit must stay below 1 (TE.ettingshausenMerit).
          if (typeof m.nernst === 'number' && m.nernst !== 0 && Number.isFinite(field) && field !== 0 && !errors.some(e => e.path.startsWith(p + '.'))) for (const T of probeTemperatures) {
            let merit;
            try {
              merit = TE.ettingshausenMerit(1 / TE.law(TE.sigmaLaw(m), T), TE.law(m.k, T), m, T, field);
            } catch {
              continue;
            }
            if (!(merit < 1)) {
              add(p + '.nernst', `With ${TE.fieldText(c)}, the Ettingshausen figure of merit σN²B²T/κ is ${merit.toPrecision(3)} at ${T.toPrecision(4)} K: it must stay below 1, or entropy production is no longer positive and no stable state exists (second law). Reduce N or the field.`);
              break;
            }
          }
        });
        // With an invalid Nx, Ny or Nz (already reported), the map cannot be checked against them: no second error.
        const meshOK = gridOK && TE.nodeCount(c) <= TE.nodeLimit('steady', c),
          mapSize = `Material map must have exactly Nx × Ny${volume ? ' × Nz' : ''} cells.`;
        if (!Array.isArray(c.materialMap)) add('materialMap', mapSize);else if (!meshOK) {} else if (c.materialMap.length !== TE.cellCount(c)) add('materialMap', mapSize);else if (!Array.isArray(mats) || c.materialMap.some(id => !Number.isInteger(id) || id < 0 || id >= mats.length)) add('materialMap', 'Every cell must reference an existing material.');
        const e = c.electrical,
          contacts = {};
        if (!object(e)) add('electrical', 'Define the electrical contacts and control mode.');else {
          if (!['voltage', 'current', 'open_circuit'].includes(e.kind)) add('electrical.kind', 'Unknown electrical control mode.');
          // A larger drive would only be rejected as a result.
          const input = signal(e.value, 'electrical.value'), most = TE.resultLimits[e.kind], unit = e.kind === 'current' ? 'A' : 'V';
          if (input && most && (Math.abs(input.bias) + (periodic ? Math.abs(input.amplitude) : 0)) > most) add('electrical.value.' + (Math.abs(input.bias) > most ? 'bias' : 'amplitude'), `Use at most ${TE.powerText(most)} ${unit}, the largest ${e.kind} that a result may have.`);
          for (const name of ['source', 'sink']) {
            const {side, ranges} = TE.electrodeOf(c, name),
              paths = ['electrical.' + name + 'Range', 'electrical.' + name + 'Range2'],
              sideOK = TE.sides.includes(side),
              faceOK = !TE.isFace(side) || !nzOK || volume;
            if (!sideOK) add('electrical.' + name + 'Side', 'Select a valid face.');
            else if (!faceOK) add('electrical.' + name + 'Side', 'An electrode on the −Z or +Z face needs a resolved thickness (Nz ≥ 2).');
            const rangesOK = ranges.map((range, i) => {
              const ok = Array.isArray(range) && range.length === 2 && range.every(v => typeof v === 'number' && Number.isFinite(v)) && range[0] >= 0 && range[1] <= 1 && range[0] < range[1];
              if (!ok) add(paths[i], 'Electrode range must satisfy 0% ≤ start < end ≤ 100%.');
              return ok;
            });
            if (sideOK && faceOK && rangesOK.every(Boolean) && meshOK) {
              contacts[name] = TE.faceNodes(c, side, ...ranges);
              TE.faceAxes(side).slice(0, volume ? 2 : 1).forEach((axis, i) => {
                const extent = TE.electrodeExtent(TE.axisCells(c, axis), ranges[i]);
                if (extent && extent[1] > extent[0]) return;
                add(paths[i], volume ? `Electrode must cover at least two node positions along ${axis}. Enlarge its range or refine the mesh.` : 'Electrode must cover at least two boundary nodes. Enlarge its range or refine the mesh.');
                contacts[name] = null;
              });
            }
          }
          if (contacts.source && contacts.sink) {
            const set = new Set(contacts.source);
            if (contacts.sink.some(n => set.has(n))) {
              add('electrical.sourceRange', 'Source and sink electrodes overlap at a node.');
              add('electrical.sinkRange', 'Source and sink electrodes must not overlap.');
            }
          }
          // Each electrode must touch conducting material. Forcing current through a near-insulator next
          // to good conductors (RESOLUTION.conductivityContrast) cannot be resolved in double precision.
          if (contacts.source && contacts.sink && Array.isArray(mats) && Array.isArray(c.materialMap) && !errors.some(e => e.path.startsWith('materials') || e.path === 'materialMap')) {
            const sigma = mats.map(m => {
              try {
                const v = typeof m.sigma === 'number' ? m.sigma : TE.law(m.sigma, PHYSICS.referenceTemperature);
                return Number.isFinite(v) && v > 0 ? v : NaN;
              } catch {
                return NaN;
              }
            });
            const used = [...new Set(c.materialMap)], best = Math.max(...used.map(id => sigma[id]));
            for (const name of ['source', 'sink']) {
              let touching = 0;
              for (const node of contacts[name]) for (const cell of TE.cellsAtNode(c, node)) touching = Math.max(touching, sigma[c.materialMap[cell]]);
              if (Number.isFinite(best) && touching < RESOLUTION.conductivityContrast * best) add('electrical.' + name + 'Range', `The ${name} electrode touches only near-insulating material: σ ≤ ${TE.shortNumber(touching)} S/m, against ${TE.shortNumber(best)} S/m in ${label(c, used.find(id => sigma[id] === best))}, more than double precision can resolve. Place it on a conductor, or check the σ of both.`);
            }
            const drive = typeof e.value === 'number' ? e.value : e.value?.bias ?? 0,
              peak = periodic && typeof e.value === 'object' ? e.value?.amplitude ?? 0 : 0;
            if (e.kind === 'current' && (drive !== 0 || peak !== 0) && !errors.some(issue => issue.path.startsWith('electrical')) &&
              !TE.contactsConnected(c, contacts.source, contacts.sink, sigma)) add('electrical', TE.electricalConnectionMessage);
          }
        }
        if (c.hallProbes !== undefined) {
          const probes = c.hallProbes,
            ok = name => object(probes?.[name]) && [probes[name].x, probes[name].y, probes[name].z ?? .5].every(v => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1);
          if (!object(probes)) add('hallProbes', 'Define the Hall voltage probes P+ and P−.');
          else {
            for (const name of ['plus', 'minus']) if (!ok(name)) add('hallProbes.' + name, 'Probe coordinates must be between 0 and 100 %.');
            if (ok('plus') && ok('minus') && gridOK) {
              if (TE.probeNode(c, probes.plus) === TE.probeNode(c, probes.minus)) add('hallProbes.minus', 'P+ and P− snap to the same node. Move them apart.');
            }
          }
        }
        return errors;
      };
      // A fixed temperature, or convection with h > 0, sets the temperature level. Without one a steady
      // problem is singular, and a periodic run drifts with any net heating (Joule heat, a DC heat flux).
      TE.hasThermalAnchor = c => Object.values(c?.thermal ?? {}).some(b => b?.kind === 'temperature' || b?.kind === 'convection' && Number.isFinite(b.h) && b.h > 0);
      TE.anchorHint = 'No thermal anchor fixes the mean temperature, so any net heating makes it drift every cycle: the run is accepted only where the drift per cycle is below the temperature tolerance. Fix a temperature on one face or use convection with h > 0.';
      TE.unsteadyHint = 'No stable steady state was found under the mean heat of a cycle. A periodic state can then be unstable: the least change of the temperatures grows from cycle to cycle, and no block stays in it. Reduce the excitation or cool the block better.';
      TE.driftNote = 'No thermal anchor fixes the mean temperature: it changes with this heat storage, here by less than the temperature tolerance per cycle.';
      // Lowest and highest value of an input: a number, or DC and AC peak.
      TE.signalExtremes = s => {
        const bias = typeof s === 'number' ? s : s.bias ?? 0, swing = Math.abs(s.amplitude ?? 0);
        return [bias - swing, bias + swing];
      };
      const inputExtremes = (c, s) => TE.signalExtremes(c.mode === 'periodic' || typeof s === 'number' ? s : s.bias ?? 0);
      const setsTemperature = b => b.kind === 'temperature' || b.kind === 'convection' && b.h > 0;
      // Extreme temperatures that a model prescribes: on its fixed faces, without one those of the ambient, without both 300 K.
      // An ambient outside the operating range counts as its limit: no solid takes such a temperature.
      TE.prescribedTemperatures = c => {
        const extremes = kind => Object.values(c.thermal).filter(b => b.kind === kind && setsTemperature(b)).flatMap(b => inputExtremes(c, b.value)).map(T => Math.max(LIMITS.temperature.minimum, Math.min(LIMITS.temperature.maximum, T)));
        return [extremes('temperature'), extremes('convection'), [PHYSICS.referenceTemperature]].find(list => list.length);
      };
      // Whether the electrodes of a valid model share a conducting path; sigma: conductivity of each material at 300 K.
      TE.contactsConnected = (c, source, sink, sigma) => {
        const {from, to} = TE.cellTopology(c);
        return TE.hasResolvedElectricalPath(TE.nodeCount(c), source, sink, visit => {
          c.materialMap.forEach((id, cell) => {
            const nodes = TE.cellNodes(c, cell);
            for (let l = 0; l < from.length; l++) visit(nodes[from[l]], nodes[to[l]], sigma[id]);
          });
        });
      };

      // Warnings never stop a run: a value is unusual (limits.usual), or the result is probably not what was meant.
      // Each one is {path, message}; the page marks the field of path. All functions below take a valid model.
      // properties: key, symbol, unit, and the power of ten between the SI value and that unit: the page takes α and α′ in µV.
      const USUAL = LIMITS.usual, reference = PHYSICS.referenceTemperature, short = v => TE.shortNumber(v),
        label = (c, id) => c.materials[id].name || 'Material ' + (id + 1),
        properties = [['rho', 'ρ', 'kg/m³'], ['Cp', 'Cp', 'J/(kg·K)'], ['k', 'k', 'W/(m·K)'], ['sigma', 'σ', 'S/m'], ['beta', 'β', '1/K'], ['alpha', 'α', 'µV/K', 6], ['alphaSlope', 'α′', 'µV/K²', 6],
          ['hall', 'R_H', 'm³/C'], ['nernst', 'N', 'V/(K·T)'], ['righiLeduc', 'S', '1/T'], ['magnetoresistance', 'm', '1/T²']];
      const unusual = (path, name, values, [least, most], unit, reason = 'Check the value and its unit.') => {
        const value = values.find(v => v < least || v > most);
        return value === undefined ? [] : [{path, message: `${name} = ${short(value)} ${unit} is unusual (usual: ${short(least)} to ${short(most)} ${unit}). ${reason}`}];
      };
      const temperatureReason = 'The properties are given at 300 K, with linear laws for σ and α only; melting and other changes of the material are not modelled.';
      // Voltage control across an insulator: the current is only the leakage through it.
      const leakageWarnings = c => {
        if (c.electrical.kind !== 'voltage') return [];
        const nodes = name => { const {side, ranges} = TE.electrodeOf(c, name); return TE.faceNodes(c, side, ...ranges); };
        return TE.contactsConnected(c, nodes('source'), nodes('sink'), c.materials.map(m => TE.law(TE.sigmaLaw(m), reference))) ? [] : [{path: 'electrical', message: TE.leakageMessage}];
      };
      // The conductances of an element across its longest and its shortest edge differ by the square of the ratio of the edges.
      const sizeWarnings = c => {
        const {minimum, maximum, element, block} = USUAL.size, usual = `usual: ${short(minimum)} to ${short(maximum)} m`,
          axes = ['x', 'y', 'z'].map((axis, d) => ({axis, path: ['lx', 'ly', 'depth'][d], side: TE.axisLength(c, axis), edge: TE.axisLength(c, axis) / TE.axisCells(c, axis)})),
          edges = axes.slice(0, TE.isVolume(c) ? 3 : 2).sort((a, b) => a.edge - b.edge), ratio = edges.at(-1).edge / edges[0].edge;
        return [
          ...axes.flatMap(({axis, path, side, edge}) => edge < element ? [{path, message: `An element is only ${short(edge)} m long along ${axis} (${usual}). Below ${short(element)} m a solid is no continuum: its k, σ and α are not those of the bulk material.`}]
            : side > block ? [{path, message: `The block is ${short(side)} m long along ${axis} (${usual}). Check the value: lengths are entered in mm.`}] : []),
          ...(ratio > RESOLUTION.elementShape && ratio < Infinity ? [{
            path: edges[0].path,
            message: `The longest edge of the elements is ${TE.powerText(Number(ratio.toPrecision(2)))} times the shortest one. Their conductances then differ by the square of that, close to the limit of double precision: the potentials can be wrong in poor materials, or not be found. A thin film needs only one layer.`
          }] : [])
        ];
      };
      const inputWarnings = (c, r) => [
        ...TE.sides.filter(side => c.thermal[side]).flatMap(side => {
          const b = c.thermal[side], path = `thermal.${side}.value.bias`, face = TE.faceName(side) + ' face', values = inputExtremes(c, b.value);
          return [
            ...(b.kind === 'flux' ? unusual(path, face + ': heat flux', values, USUAL.heatFlux, 'W/m²') : []),
            ...(b.kind === 'convection' ? unusual(`thermal.${side}.h`, face + ': h', [b.h ?? 0], USUAL.h, 'W/(m²·K)') : []),
            // After the run the computed temperatures count.
            ...(!r && setsTemperature(b) ? unusual(path, `${face}: ${b.kind === 'convection' ? 'ambient temperature' : 'T'}`, values, USUAL.temperature, 'K', temperatureReason) : [])
          ];
        }),
        ...(c.mode === 'periodic' ? unusual('frequency', 'Frequency', [c.frequency], USUAL.frequency, 'Hz') : [])
      ];
      // Beside a material that conducts heat far worse, the temperatures inside the good one differ by less than their rounding.
      const contrastWarnings = (c, painted) => {
        const k = id => TE.law(c.materials[id].k, reference), [worst, ...others] = [...painted].sort((a, b) => k(a) - k(b)), best = others.at(-1) ?? worst, ratio = k(best) / k(worst);
        return ratio > USUAL.heatContrast ? [{path: `materials.${worst}.k`, message: `k of ${label(c, best)} is ${short(ratio)} times k of ${label(c, worst)}: more than ${short(USUAL.heatContrast)}. The temperatures stay right, but the heat flux and the heat through the faces are differences of nearly equal temperatures and lose digits: by ${short(1 / Number.EPSILON)} nothing is left of them.`}] : [];
      };
      // One painted material. temperatures: those that it takes in the model.
      const materialWarnings = (c, id, temperatures) => {
        const m = c.materials[id], name = label(c, id), path = `materials.${id}.`, number = v => typeof v === 'number' ? v : 0,
          sigma = T => TE.law(TE.sigmaLaw(m), T), [k, alpha, capacity] = [TE.law(m.k, reference), TE.law(TE.alphaLaw(m), reference), TE.law(m.rho, reference) * TE.law(m.Cp, reference)],
          coldest = Math.min(...temperatures), hottest = Math.max(...temperatures), out = properties.flatMap(([key, symbol, unit, exponent = 0]) => {
            const shown = v => TE.shiftDecimal(String(v), exponent);
            return typeof m[key] === 'number' ? unusual(path + key, `${name}: ${symbol}`, [shown(m[key])], USUAL.material[key].map(shown), unit) : [];
          }),
          warn = (key, message) => out.push({path: key, message: `${name}: ${message}`});
        const merit = sigma(reference) * alpha ** 2 * reference / k, electronic = PHYSICS.lorenzNumber * sigma(reference) * reference;
        if (merit > USUAL.figureOfMerit) warn(path + 'alpha', `the figure of merit ZT = σα²T/k is ${short(merit)} at ${reference} K; no known material exceeds ${USUAL.figureOfMerit}. Check σ, α and k.`);
        if (k < USUAL.electronicHeat * electronic) warn(path + 'k', `k = ${short(k)} W/(m·K) is less than the electrons alone would carry with this σ, about ${short(electronic)} W/(m·K) (Wiedemann–Franz law). Check σ and k.`);
        // The linear resistivity law near its zero, at 300 K − 1/β: the conductivity grows without bound there.
        if (typeof m.sigma === 'number' && m.beta) {
          const share = T => 1 + m.beta * (T - reference), T = share(coldest) < share(hottest) ? coldest : hottest;
          if (share(T) < LIMITS.resistivityShare) warn(path + 'beta', `at ${Number(T.toPrecision(4))} K the linear resistivity law gives ${Number((1 / share(T)).toPrecision(2))} times the conductivity at ${reference} K, and it diverges at ${Number((reference - 1 / m.beta).toPrecision(4))} K. β describes the neighbourhood of ${reference} K: compare this conductivity with measured data, or enter the conductivity at the temperature of the model and β = 0.`);
        }
        if (typeof m.alpha === 'number' && m.alpha !== 0 && m.alphaSlope) {
          const zero = reference - m.alpha / m.alphaSlope;
          if (zero > coldest && zero < hottest) warn(path + 'alphaSlope', `the linear law of the Seebeck coefficient changes its sign at ${Number(zero.toPrecision(4))} K, within the temperatures of the model. α′ describes the neighbourhood of ${reference} K: compare with measured data.`);
        }
        // Weak-field range of the constant magnetic coefficients: R_H, N and S are first-order terms in the Hall angle
        // μ_H·B = σ|R_H|·B and m·B² a second-order one, so beyond these values the neglected field dependence of the
        // coefficients (and of α and κ) is no longer small. The mesh must also resolve the angle.
        const B = TE.fieldStrength(c), symbol = c.magneticFieldX || c.magneticFieldY ? '|B|' : 'Bz', over = [],
          at = sigma(coldest) > sigma(hottest) ? coldest : hottest, angle = sigma(at) * Math.abs(number(m.hall)) * B, mr = Math.abs(number(m.magnetoresistance)) * B * B;
        if (angle > LIMITS.weakField.hallAngle) over.push(`Hall angle σ|R_H·${symbol}| = ${angle.toPrecision(2)} at ${Number(at.toPrecision(4))} K (weak-field range: up to ${LIMITS.weakField.hallAngle})`);
        if (mr > LIMITS.weakField.magnetoresistance) over.push(`magnetoresistance m·${symbol}² = ${mr.toPrecision(2)} (weak-field range: up to ${LIMITS.weakField.magnetoresistance})`);
        if (over.length) warn('magneticField', `${over.join('; ')}. The constant coefficients R_H, N, S and m describe weak fields only: at this field the real coefficients depend on ${symbol}, and so do α and κ, so expect errors of the order of these values. Reduce ${symbol} or enter coefficients measured at this field.`);
        // Elements across the current, in the directions that the field turns it.
        const across = Math.min(...['x', 'y', 'z'].filter((_, d) => TE.fieldVector(c).some((b, e) => b && e !== d)).map(axis => TE.axisCells(c, axis)));
        if (angle > USUAL.hallAnglePerElement * across) warn('magneticField', `the mesh is too coarse for a Hall angle of ${angle.toPrecision(2)}: use at least ${Math.ceil(angle / USUAL.hallAnglePerElement)} elements across the current, or the Hall voltage can be wrong.`);
        if (c.mode === 'periodic') {
          const [path, edge] = [['nx', c.lx / c.nx], ['ny', c.ly / c.ny], ['nz', c.depth / TE.layers(c)]].filter(([key]) => c[key] > 1).reduce((a, b) => b[1] > a[1] ? b : a),
            wave = Math.sqrt(k / (Math.PI * c.frequency * capacity)), skin = Math.sqrt(1 / (Math.PI * c.frequency * PHYSICS.vacuumPermeability * sigma(reference)));
          if (edge * USUAL.elementsPerWave > wave) warn(path, `at ${short(c.frequency)} Hz a temperature wave fades over √(k/(πfρCp)) = ${short(wave)} m, and the elements are ${short(edge)} m long. Use at least ${USUAL.elementsPerWave} elements over this length along the heat flow, or the AC temperatures can be wrong.`);
          const box = [0, 1, 2].map(() => [Infinity, 0]);
          c.materialMap.forEach((other, cell) => {
            if (other === id) TE.cellPosition(c, cell).forEach((at, d) => box[d] = [Math.min(box[d][0], at), Math.max(box[d][1], at + 1)]);
          });
          const [a, b] = ['x', 'y', 'z'].map((axis, d) => (box[d][1] - box[d][0]) * TE.axisLength(c, axis) / TE.axisCells(c, axis)).sort((a, b) => a - b), width = Math.sqrt(a * b);
          if (width > skin) warn('frequency', `at ${short(c.frequency)} Hz the skin depth is ${short(skin)} m, less than the width of the conductor (about ${short(width)} m). The current then flows near the surface; the model has no induction and spreads it evenly.`);
        }
        return out;
      };
      const resultWarnings = (c, r, {least, most, swing}) => {
        const {lo, hi} = TE.valueRange(least, most), states = c.mode === 'periodic' ? r.temperature.map((_, j) => j) : [null],
          J = Math.max(...states.map(j => TE.valueRange(TE.magnitude(TE.vectorKeys(c, 'J').map(key => j === null ? r[key] : r[key][j]))).hi)),
          rounding = SOLVER.periodic.temperatureRounding * hi;
        return [
          ...unusual('temperature', 'A computed temperature', [lo, hi], USUAL.temperature, 'K', temperatureReason),
          ...unusual('J', 'The largest current density', [J], USUAL.currentDensity, 'A/m²', 'Metal films fail by electromigration near this value, and thicker conductors melt unless they are cooled well.'),
          ...(swing > 0 && swing * SOLVER.periodic.signalShare < rounding ? [{path: 'electrical.value.amplitude', message: `The largest temperature swing is only ${short(swing)} K, close to the rounding of the temperatures (about ${short(rounding)} K): expect errors of up to about ${short(Math.min(100, 100 * rounding / swing))} % in the AC parts of T and q. Use a larger AC peak.`}] : [])
        ];
      };
      // r: the result of the model, once there is one. A sweep is judged at its highest frequency.
      TE.modelWarnings = (c, r) => {
        if (c.sweep?.enabled) c = {...c, frequency: c.sweep.max};
        const painted = new Set(c.materialMap), extremes = r && TE.nodeExtremes(c.mode === 'periodic' ? r.temperature : [r.temperature]), temperatures = new Map();
        if (r) c.materialMap.forEach((id, cell) => {
          const range = temperatures.get(id) ?? [Infinity, -Infinity];
          for (const node of TE.cellNodes(c, cell)) {
            range[0] = Math.min(range[0], extremes.least[node]);
            range[1] = Math.max(range[1], extremes.most[node]);
          }
          temperatures.set(id, range);
        });
        return [
          ...leakageWarnings(c),
          ...sizeWarnings(c),
          ...(c.mode === 'periodic' && !TE.hasThermalAnchor(c) ? [{path: 'thermal', message: TE.anchorHint}] : []),
          ...inputWarnings(c, r),
          ...contrastWarnings(c, painted),
          ...[...painted].sort((a, b) => a - b).flatMap(id => materialWarnings(c, id, temperatures.get(id) ?? TE.prescribedTemperatures(c))),
          ...(r ? resultWarnings(c, r, extremes) : [])
        ];
      };
      TE.assertValidConfig = c => {
        const issues = TE.validateConfig(c);
        if (issues.length) {
          const e = new Error(issues.map(v => `${v.path}: ${v.message}`).join('\n'));
          e.validationIssues = issues;
          throw e;
        }
        return c;
      };
    })(globalThis.TE);
    (function (TE) {
      // Model file format version, required when projects are imported.
      TE.modelVersion = 4;
      // Every periodic result names this method, followed by its linear solvers; import requires it.
      TE.periodicMethod = 'BDF2 / nonlinear Picard';
      const closedFace = () => ({kind: 'flux', value: {bias: 0, amplitude: 0, phase: 0}, h: 0});
      // Completes an example. It may leave out the thickness (one layer, insulated −Z and +Z faces, no in-plane field,
      // electrodes over the whole thickness, probes at mid-thickness), the magnetic coefficients (0) and the sweep (off).
      // Existing values are kept. Project files are never completed.
      TE.completeModel = c => ({
        ...c,
        version: TE.modelVersion,
        nz: c.nz ?? 1,
        magneticFieldX: c.magneticFieldX ?? 0,
        magneticFieldY: c.magneticFieldY ?? 0,
        materials: c.materials.map(m => ({...m, hall: m.hall ?? 0, nernst: m.nernst ?? 0, righiLeduc: m.righiLeduc ?? 0, magnetoresistance: m.magnetoresistance ?? 0})),
        hallProbes: Object.fromEntries(['plus', 'minus'].map(name => [name, {...MODEL.hallProbes[name], ...c.hallProbes?.[name]}])),
        sweep: c.sweep ?? {enabled: false},
        thermal: {...c.thermal, back: c.thermal?.back ?? closedFace(), front: c.thermal?.front ?? closedFace()},
        electrical: {...c.electrical, sourceRange2: c.electrical?.sourceRange2 ?? [0, 1], sinkRange2: c.electrical?.sinkRange2 ?? [0, 1]}
      });
      // The copper of lib/Copper.json, the one copper of every example: the startup leg and the Joule example use
      // it directly, and the module and RC examples fall back to it when the file cannot be read (app.libraryCopies).
      // The regression suite checks that it equals the file.
      TE.libraryCopper = defaults.fallbackMaterials[MODEL.contactMaterial];
      const copy = value => JSON.parse(JSON.stringify(value));
      // Startup example ("Cu / BiTe / Cu · thermoelectric leg"): a p-type BiTe leg between two copper
      // contacts, run as a Peltier cooler. The other examples derived from it set what they change.
      TE.defaultModel = () => TE.completeModel({
        version: TE.modelVersion,
        description: 'Thermoelectric leg Cu / BiTe / Cu: a 2 mm p-type BiTe leg between two 0.5 mm copper contacts (1 mm × 1 mm cross-section), driven by 2 A DC along +x, from the −X face to the +X face. ' +
          'Positive current enters the BiTe at the junction nearer −X, where the Seebeck coefficient rises: Peltier heat αT·I is absorbed there (cold junction) and released at the junction nearer +X (hot junction), ' +
          'from where it leaves through the +X contact, held at 300 K. The −X contact is insulated (no heat load), so the cold side falls to its no-load limit, about 230 K: ' +
          'with constant properties, α·Tc·I = I²R/2 + (300 K − Tc)/R_th, R = L/(σA) = 20 mΩ and R_th = L/(kA) = 1333 K/W. ' +
          'Try: current arrows on the Results map; the temperature profile (nearly uniform in each copper contact, curved in BiTe by Joule heat); more current (cooling improves up to about α·Tc/R ≈ 2.4 A, then Joule heat wins); ' +
          'a heat load on the cold side as a negative flux on −X (positive = outward); −1 A (the junctions swap and the insulated −X side heats, to about 444 K: beyond about −1.7 A no steady state exists, because the Peltier heat αT·I grows with T); ' +
          'open circuit with the −X face at 350 K (Seebeck generator); an AC current with zero DC bias: the 1ω Peltier heat has opposite signs at the two junctions (compare the 1ω phase map), while Joule heat appears at DC and 2ω.',
        mode: MODEL.mode,
        nx: MODEL.nx,
        ny: MODEL.ny,
        nz: MODEL.nz,
        lx: MODEL.lx,
        ly: MODEL.ly,
        depth: MODEL.depth,
        frequency: MODEL.frequency,
        samples: MODEL.samples,
        maxPeriods: MODEL.maxPeriods,
        magneticField: MODEL.magneticField,
        hallProbes: copy(MODEL.hallProbes),
        materials: [{...TE.libraryCopper}, {...MODEL.legMaterial}],
        // Every row of cells along x is the same: contact, leg, contact.
        materialMap: Array.from({length: MODEL.ny * MODEL.nz}, () => MODEL.layersAlongX.flatMap(({material, cells}) => Array(cells).fill(material))).flat(),
        thermal: copy(MODEL.thermal),
        electrical: copy(MODEL.electrical)
      });
      TE.solverFromConfig = c => {
        TE.assertValidConfig(c);
        TE.assert(['steady', 'periodic'].includes(c.mode), 'Unknown simulation mode.');
        TE.assert(Array.isArray(c.materials) && c.materials.length > 0, 'Define at least one material.');
        const mesh = new TE.VolumeMesh({
          nx: c.nx,
          ny: c.ny,
          nz: TE.layers(c),
          lx: c.lx,
          ly: c.ly,
          depth: c.depth,
          materialMap: c.materialMap
        });
        const materials = c.materials.map(m => new TE.ThermoelectricMaterial({
          ...m,
          sigma: TE.sigmaLaw(m),
          alpha: TE.alphaLaw(m)
        }));
        const thermal = JSON.parse(JSON.stringify(c.thermal)),
          electric = JSON.parse(JSON.stringify(c.electrical));
        if (c.mode === 'steady') {
          const dc = v => typeof v === 'number' ? v : v.bias ?? 0;
          for (const b of Object.values(thermal)) b.value = dc(b.value);
          electric.value = dc(electric.value);
        }
        return new TE.VolumeSolver(mesh, materials, thermal, electric, {
          magneticField: TE.fieldVector(c)
        });
      };
      TE.runModel = (c, progress, checkpoint) => {
        const s = TE.solverFromConfig(c);
        const decorate = r => ({
          ...TE.checkResult(r),
          config: c,
          mesh: {
            nx: c.nx,
            ny: c.ny,
            nz: TE.layers(c),
            lx: c.lx,
            ly: c.ly,
            depth: c.depth,
            x: s.mesh.x,
            y: s.mesh.y,
            z: s.mesh.z,
            materialMap: s.mesh.map
          },
          convention: 'Peak phasors: u(t)=U0+Re(sum(Un exp(i n omega t))). Terminal voltage U = V(source)-V(sink), V(sink) = 0; current I enters the source; absorbed power = U*I.',
          warnings: [...(s.noSteadyState ? [{path: 'electrical', message: TE.unsteadyHint}] : []), ...TE.modelWarnings(c, r)]
        });
        try {
          return decorate(c.mode === 'steady' ? s.solveSteady() : s.solvePeriodic(c.frequency, {
            samples: c.samples,
            maxPeriods: c.maxPeriods,
            onProgress: progress,
            onCheckpoint: checkpoint ? r => checkpoint(decorate(r)) : undefined
          }));
        } catch (error) {
          if (s.noSteadyState) error.message += ' ' + TE.unsteadyHint;
          throw error;
        }
      };
    })(globalThis.TE);

    /* Presentation helpers: displayed rounding never replaces an unchanged raw value. */
    (function (TE) {
      // A number inside a message, to 3 digits.
      TE.shortNumber = value => TE.formatInputNumber(Number(value.toPrecision(3)));
      TE.formatInputNumber = value => {
        if (!Number.isFinite(value)) return String(value);
        const rounded = Number(value.toPrecision(DISPLAY.number.inputDigits));
        if (rounded !== 0 && (Math.abs(rounded) >= DISPLAY.number.inputPlainMaximum || Math.abs(rounded) < DISPLAY.number.plainMinimum)) return TE.powerText(rounded);
        return String(rounded);
      };
      TE.setNumberInput = (element, value) => {
        const display = TE.formatInputNumber(value);
        element.value = display;
        element.dataset.rawNumber = String(value);
        element.dataset.displayNumber = display;
      };
      TE.readNumberInput = element => {
        TE.assert(element.value.trim() !== '', 'A numerical value is required.');
        const raw = element.dataset.rawNumber;
        return TE.finite(Number(raw !== undefined && element.value === element.dataset.displayNumber ? raw : element.value), 'Numerical value');
      };
      // Exact decimal rescaling for unit-scaled inputs (mm, %, µV/K): the decimal text is shifted by a power
      // of ten and parsed once, as JSON would: 10.14 µV/K reads as 1.014e-5 V/K, whereas 10.14 / 1e6 is 1 ulp off.
      TE.shiftDecimal = (text, exponent) => {
        const match = /^\s*([+-]?(?:\d+\.?\d*|\.\d+))(?:[eE]([+-]?\d+))?\s*$/.exec(String(text));
        return match ? Number(`${match[1]}e${Number(match[2] ?? 0) + exponent}`) : Number(text) * 10 ** exponent;
      };
      // A scaled input shows value·10^exponent and keeps the SI value itself, used while that display is unchanged.
      TE.setScaledInput = (element, value, exponent) => {
        TE.setNumberInput(element, TE.shiftDecimal(String(value), exponent));
        element.dataset.siNumber = String(value);
        element.dataset.siDisplay = element.dataset.displayNumber;
      };
      TE.readScaledInput = (element, exponent) => {
        TE.assert(element.value.trim() !== '', 'A numerical value is required.');
        const {siNumber, siDisplay, rawNumber, displayNumber} = element.dataset;
        if (siNumber !== undefined && element.value === siDisplay) return TE.finite(Number(siNumber), 'Numerical value');
        const text = rawNumber !== undefined && element.value === displayNumber ? rawNumber : element.value;
        return TE.finite(TE.shiftDecimal(text, -exponent), 'Numerical value');
      };
      TE.escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      })[c]);
      // Heat-map palette shared by the interactive maps and the exported figures; t from 0 to 1.
      TE.heatColor = t => {
        const stops = DISPLAY.heatPalette, intervals = stops.length - 1,
          x = typeof t === 'number' && !Number.isNaN(t) ? t : .5,
          u = Math.max(0, Math.min(1, x)) * intervals,
          i = Math.min(intervals - 1, Math.floor(u)),
          f = u - i;
        return `rgb(${stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * f)).join(',')})`;
      };
      // Painting colours are #rrggbb in lower case, as <input type=color> reports them; anything else
      // (missing, named or malformed) shows and saves as the default colour.
      TE.defaultMaterialColor = DISPLAY.materialColor;
      TE.materialColor = color => typeof color === 'string' && /^#[0-9a-f]{6}$/i.test(color) ? color.toLowerCase() : TE.defaultMaterialColor;
      TE.historyForPlot = (result, values) => {
        const time = result.time.map(v => v * 1000),
          y = [...values];
        // Only a converged periodic history may be closed back to its first sample.
        if (result.converged) {
          time.push(1000 / result.frequency);
          y.push(values[0]);
        }
        return {
          time,
          values: y
        };
      };
      TE.remeshConfig = (config, {
        nx,
        ny,
        nz = 1,
        lx,
        ly,
        depth
      }) => {
        // Validate before allocating or mutating the displayed model.
        TE.assert([nx, ny, nz].every(Number.isInteger) && nx >= 2 && ny >= 1 && nz >= 1, 'Element counts must be integers: Nx ≥ 2, Ny ≥ 1 and Nz ≥ 1.');
        const nodes = TE.nodeCount({nx, ny, nz}), limit = TE.nodeLimit('steady', {nz}), oldNz = TE.layers(config);
        TE.assert(nodes <= limit, `Requested mesh: ${nx * ny * nz} elements, ${nodes} nodes. The limit is ${limit} nodes; reduce Nx, Ny or Nz.`);
        TE.assert([lx, ly, depth].every(v => Number.isFinite(v) && v > 0), 'Dimensions and thickness must be positive.');
        const next = {
          ...config,
          nx,
          ny,
          nz,
          lx,
          ly,
          depth
        };
        next.materialMap = Array.from({
          length: nx * ny * nz
        }, (_, cell) => {
          const [i, j, k] = TE.cellPosition(next, cell),
            sample = (at, count, old) => Math.min(old - 1, Math.floor((at + .5) / count * old));
          return config.materialMap[(sample(k, nz, oldNz) * config.ny + sample(j, ny, config.ny)) * config.nx + sample(i, nx, config.nx)];
        });
        return next;
      };
      // Elements of the new mesh that cover more than one material of the old one: only there the regions have changed.
      TE.mixedCells = (old, next) => {
        const covered = (at, count, before) => [Math.floor(at * before / count), Math.ceil((at + 1) * before / count)], oldNz = TE.layers(old), nz = TE.layers(next);
        return next.materialMap.reduce((sum, id, cell) => {
          const [i, j, k] = TE.cellPosition(next, cell), x = covered(i, next.nx, old.nx), y = covered(j, next.ny, old.ny), z = covered(k, nz, oldNz);
          for (let c = z[0]; c < z[1]; c++) for (let b = y[0]; b < y[1]; b++) for (let a = x[0]; a < x[1]; a++) if (old.materialMap[(c * old.ny + b) * old.nx + a] !== id) return sum + 1;
          return sum;
        }, 0);
      };
    })(globalThis.TE);
    (function (TE) {
      const ac = v => typeof v === 'object' && v !== null && Number.isFinite(v.amplitude) && v.amplitude !== 0;
      // A thermal AC input that acts: with one, U₁/I₁ also contains the Seebeck voltage of that input.
      TE.thermalAcInput = c => Object.values(c.thermal).some(b => ac(b.value) && (b.kind !== 'convection' || b.h > 0));
      TE.impedanceNote = c => TE.thermalAcInput(c) ? 'Z = U/I also contains the voltage of the thermal AC input: set its amplitude to 0 for the impedance of the element.' : '';
      TE.inferSimulationMode = c => {
        if (c.electrical.kind !== 'open_circuit' && ac(c.electrical.value)) return 'periodic';
        if (TE.thermalAcInput(c)) return 'periodic';
        return 'steady';
      };
    })(globalThis.TE);
    (function (TE) {
      // Components of the vector field J or q that the model resolves.
      TE.vectorKeys = (c, letter) => TE.cellFields(c).filter(key => key.startsWith(letter));
      TE.magnitude = components => components[0].map((_, i) => Math.hypot(...components.map(v => v[i])));
      TE.cellAverages = (c, nodal) => Array.from({length: TE.cellCount(c)}, (_, cell) => {
        const nodes = TE.cellNodes(c, cell);
        return nodes.reduce((sum, node) => sum + nodal[node], 0) / nodes.length;
      });
      // A section is one layer of cells: 'xy' (seen from +Z), 'xz' (from −Y,
      // z upward) or 'yz' (from +X, z upward; the direction the 3D view starts near). It carries nx, ny, lx, ly of the drawn rectangle, the
      // names u, v of its axes, and maps drawn positions to cells and nodes of the model. Nodal readouts use the
      // node plane of the section nearer to the surface of the body.
      TE.seenFrom = Object.freeze({xy: '+Z', xz: '−Y', yz: '+X'});
      TE.sectionPlanes = Object.freeze({xy: ['x', 'y', 'z'], xz: ['x', 'z', 'y'], yz: ['y', 'z', 'x']});
      TE.section = (c, plane = 'xy', index = Infinity) => {
        if (!TE.isVolume(c)) plane = 'xy';
        TE.assert(TE.sectionPlanes[plane], 'Unknown section plane.');
        const [u, v, w] = TE.sectionPlanes[plane],
          nx = TE.axisCells(c, u), ny = TE.axisCells(c, v), layers = TE.axisCells(c, w),
          at = Math.max(0, Math.min(layers - 1, Math.floor(index))),
          flat = w === 'z' && !TE.isVolume(c),
          nodeLayer = flat ? 0 : at + .5 < layers / 2 ? at : at + 1,
          place = (i, j, k) => {
            const p = {[u]: i, [v]: j, [w]: k};
            return [p.x, p.y, p.z];
          },
          cell = (i, j) => {
            const [x, y, z] = place(i, j, at);
            return (z * c.ny + y) * c.nx + x;
          },
          node = (i, j) => TE.nodeIndex(c, ...place(i, j, nodeLayer)),
          axisOf = {x: 0, y: 1, z: 2},
          thickness = TE.axisLength(c, w);
        return {
          plane, u, v, w, nx, ny, layers, index: at, nodeLayer,
          lx: TE.axisLength(c, u), ly: TE.axisLength(c, v),
          position: (at + .5) / layers * thickness,
          nodePosition: flat ? thickness / 2 : nodeLayer / layers * thickness,
          cell,
          node,
          cells: Array.from({length: nx * ny}, (_, k) => cell(k % nx, Math.floor(k / nx))),
          // Drawn node position of a model node, and whether the node lies on the faces of this layer.
          locate: id => {
            const p = TE.nodePosition(c, id), k = p[axisOf[w]];
            return {i: p[axisOf[u]], j: p[axisOf[v]], inside: flat || k === at || k === at + 1};
          }
        };
      };
      // Position (m) of a node or of a cell centre.
      TE.nodePoint = (c, node) => {
        const [i, j, k] = TE.nodePosition(c, node);
        return {x: i * c.lx / c.nx, y: j * c.ly / c.ny, z: TE.planeHeight(c, k)};
      };
      TE.cellPoint = (c, cell) => {
        const [i, j, k] = TE.cellPosition(c, cell);
        return {x: (i + .5) * c.lx / c.nx, y: (j + .5) * c.ly / c.ny, z: (k + .5) * c.depth / TE.layers(c)};
      };
      // Rectangle that an electrode covers on its face: the face, its normal axis, the end of that axis (high: at
      // its length, else at 0) and the covered fractions along the two axes of the face. Null when it has no nodes.
      TE.electrodeRectangle = (c, name) => {
        const {side, ranges} = TE.electrodeOf(c, name);
        if (!TE.sides.includes(side)) return null;
        const extents = Object.fromEntries(TE.faceAxes(side).map((axis, i) => [axis, axis === 'z' && !TE.isVolume(c) ? [0, 1] : TE.electrodeExtent(TE.axisCells(c, axis), ranges[i])]));
        return Object.values(extents).some(v => v === null) ? null : {side, normal: TE.faceNormal(side), high: TE.isHighFace(side), extents};
      };
      // Drawn extents of the electrodes on a section: 'edge' marks a contact seen edge-on along one side of
      // the drawing (from…to are fractions of that side), 'face' one that covers part of the drawn face.
      TE.electrodeMarks = (c, view) => ['source', 'sink'].flatMap(name => {
        const contact = TE.electrodeRectangle(c, name);
        if (!contact) return [];
        const {normal, high, extents} = contact;
        if (normal === view.w) return view.index === (high ? view.layers - 1 : 0) ? [{name, kind: 'face', u: extents[view.u], v: extents[view.v]}] : [];
        // Edge-on: the contact must overlap this layer of cells.
        const [lo, hi] = extents[view.w], along = normal === view.u ? view.v : view.u;
        if (!(hi > view.index / view.layers + RESOLUTION.electrodePosition && lo < (view.index + 1) / view.layers - RESOLUTION.electrodePosition)) return [];
        return [{name, kind: 'edge', edge: normal === view.u ? high ? 'right' : 'left' : high ? 'top' : 'bottom', from: extents[along][0], to: extents[along][1]}];
      });
      TE.surfaceField = (r, key, sample = 0) => {
        const periodic = r.method !== 'steady',
          c = r.config;
        TE.assert(['temperature', 'voltage', 'J', ...TE.cellFields(c)].includes(key), 'Unknown surface field.');
        TE.assert(Number.isInteger(sample) && sample >= 0 && sample < (periodic ? r.samples : 1), 'Invalid surface sample.');
        const get = k => periodic ? r[k][sample] : r[k],
          nodal = TE.isNodal(key);
        const raw = key === 'J' ? TE.magnitude(TE.vectorKeys(c, 'J').map(get)) : get(key);
        const cells = nodal ? TE.cellAverages(c, raw) : [...raw];
        return {
          cells,
          nodal,
          range: TE.valueRange(cells, nodal ? raw : []),
          unit: TE.fieldUnit(key)
        };
      };
      // Node nearest to a point given as fractions of the dimensions (z defaults to mid-height).
      TE.probeNode = (c, q) => TE.nodeIndex(c, Math.round(q.x * c.nx), Math.round(q.y * c.ny), TE.isVolume(c) ? Math.round((q.z ?? .5) * c.nz) : 0);
      // Hall voltage V_H = V(P+) − V(P−) between the probe nodes nearest to the given fractions. With the
      // default probes (P+ at the middle of −Y, P− at the middle of +Y) a long bar with current along +x gives R_H·I·B/t.
      TE.hallProbeNodes = c => {
        const probes = c.hallProbes ?? MODEL.hallProbes;
        return {plus: TE.probeNode(c, probes.plus), minus: TE.probeNode(c, probes.minus)};
      };
      TE.hallVoltage = r => {
        const {plus, minus} = TE.hallProbeNodes(r.config);
        if (r.method === 'steady') return {value: r.voltage[plus] - r.voltage[minus]};
        return {
          history: r.voltage.map(row => row[plus] - row[minus]),
          harmonics: r.harmonics.voltage.map(row => ({re: row[plus].re - row[minus].re, im: row[plus].im - row[minus].im}))
        };
      };
      // Shared canvas/SVG label placement. Thin strips can put inward-facing labels on top of
      // each other; place those labels on opposite horizontal sides of their markers instead.
      // Probes outside the drawn section are left out.
      TE.hallProbeLayout = (c, {left, top, w, h}, {fontSize = 10, lowerOffset = -8, upperOffset = 16, view = TE.section(c)} = {}) => {
        const {plus, minus} = TE.hallProbeNodes(c);
        const markers = [[plus, 'P+'], [minus, 'P−']].flatMap(([node, label]) => {
          const {i, j, inside} = view.locate(node),
            x = left + i / view.nx * w, y = top + h - j / view.ny * h;
          return inside ? [{label, x, y, tx: x, ty: y + (j < view.ny / 2 ? lowerOffset : upperOffset), anchor: 'middle'}] : [];
        });
        const [a, b] = markers;
        if (b && Math.abs(a.ty - b.ty) < fontSize + 4 && Math.abs(a.tx - b.tx) < 3 * fontSize) {
          const ordered = a.x <= b.x ? [a, b] : [b, a];
          ordered[0].tx -= 8; ordered[0].anchor = 'end';
          ordered[1].tx += 8; ordered[1].anchor = 'start';
        }
        return markers;
      };
      // Field-induced transport in the painted materials, by the solver's own activation rule (VolumeSolver:
      // hallActive, nernstActive, righiLeducActive). Zero field or all-zero coefficients solve the model without field.
      TE.fieldEffects = c => {
        const B = TE.fieldStrength(c),
          used = new Set(c.materialMap ?? []),
          any = key => B !== 0 && (c.materials ?? []).some((m, i) => used.has(i) && Boolean(m?.[key]));
        return {
          electrical: any('hall') || any('magnetoresistance') || any('nernst'),
          thermal: any('righiLeduc') || any('nernst'),
          // A transverse (Hall-type) voltage needs a Hall, Nernst or Righi–Leduc coefficient.
          transverse: any('hall') || any('nernst') || any('righiLeduc')
        };
      };
      TE.linearSolvers = c => {
        const f = TE.fieldEffects(c),
          name = nonsymmetric => nonsymmetric ? TE.nonsymmetricSolverName(c) : 'matrix-free CG';
        return `${name(f.electrical)} (electrical), ${name(f.thermal)} (thermal)`;
      };
      // V(P+) − V(P−) is a Hall voltage only when the field acts transversely. Otherwise it is just the
      // potential difference between two points (e.g. across a floating insulator) and is not reported.
      TE.hallStatus = c => {
        if (!TE.fieldStrength(c)) return {active: false, reason: TE.isVolume(c) ? 'B = 0: no Hall voltage.' : 'Bz = 0: no Hall voltage.'};
        if (!TE.fieldEffects(c).transverse) return {active: false, reason: 'No Hall, Nernst or Righi–Leduc coefficient in the painted materials: no Hall voltage.'};
        return {active: true, reason: ''};
      };
      const complexRatio = (a, b) => {
        const d = b.re * b.re + b.im * b.im;
        return {re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d};
      };
      // Terminal peak phasors (DC to 3ω; steady: DC only), the 1ω impedance U₁/I₁ and the absorbed power
      // (U·I, or its mean over the saved cycle). Ratios need a terminal current: none in open circuit, and
      // none below currentFloor, the numerical resolution relative to the largest current phasor.
      TE.terminalQuantities = r => {
        const periodic = r.method !== 'steady',
          voltage = periodic ? r.harmonics.terminalVoltage : [{re: r.terminalVoltage, im: 0}],
          current = periodic ? r.harmonics.current : [{re: r.current, im: 0}],
          openCircuit = r.config.electrical.kind === 'open_circuit',
          size = z => Math.hypot(z.re, z.im),
          voltageFloor = Math.max(RESOLUTION.voltage, RESOLUTION.terminalRelative * Math.max(...voltage.map(size))),
          currentFloor = Math.max(RESOLUTION.current, RESOLUTION.terminalRelative * Math.max(...current.map(size)));
        let meanPower = r.electricalPower;
        if (periodic) {
          meanPower = 0;
          for (let j = 0; j < r.samples; j++) meanPower += r.terminalVoltage[j] * r.current[j];
          meanPower /= r.samples;
        }
        const impedance = periodic && !openCircuit && size(current[1]) > currentFloor ? complexRatio(voltage[1], current[1]) : null;
        return {periodic, voltage, current, impedance, meanPower, openCircuit, voltageFloor, currentFloor};
      };
      // Hall voltage (DC, or the 1ω phasor) with R_xy = V_H/I, when the field acts transversely.
      TE.hallSummary = r => {
        const status = TE.hallStatus(r.config);
        if (!status.active) return {...status, voltage: null, resistance: null};
        // A steady Hall voltage reads zero below the resolution of the electrical solve, as the probe difference does.
        const t = TE.terminalQuantities(r),
          voltage = t.periodic ? TE.hallVoltage(r).harmonics[1] : {re: TE.fourTerminal(r).voltage, im: 0},
          i = t.current[t.periodic ? 1 : 0];
        return {...status, voltage, resistance: !t.openCircuit && Math.hypot(i.re, i.im) > t.currentFloor ? complexRatio(voltage, i) : null};
      };
      // Steady probe difference ΔV = V(P+) − V(P−) and R₄ = ΔV/I, at any field. A difference below the
      // resolution of the electrical solve is rounding noise and reads as zero: conjugate gradients stop at
      // a relative tolerance of 2E-12, which leaves about 1E-12 of the potential span between two nodes
      // (floor 1E-9), and so does BiCGStab; the banded LU of the magnetic model is exact to rounding (floor 1E-12).
      TE.fourTerminal = r => {
        TE.assert(r.method === 'steady', 'The four-terminal readout applies to steady results.');
        const t = TE.terminalQuantities(r),
          raw = TE.hallVoltage(r).value,
          span = TE.valueRange(r.voltage),
          floor = (TE.fieldEffects(r.config).electrical && TE.usesDirectSolver(r.config) ? RESOLUTION.probeVoltageDirect : RESOLUTION.probeVoltageIterative) * Math.max(Math.abs(r.terminalVoltage), span.hi - span.lo, RESOLUTION.terminalVoltage),
          voltage = Math.abs(raw) > floor ? raw : 0;
        return {voltage, floor, resistance: !t.openCircuit && Math.abs(r.current) > t.currentFloor ? voltage / r.current : null};
      };
      // Arrows show the current pattern Re(Ĵₙ·exp(iθ)), the field at nωt = θ. θ is the phase at which the
      // terminal current of that harmonic peaks; without one (open circuit, or a harmonic absent from the
      // terminals), it is the phase that maximizes Σ|J|². DC uses the mean field (θ = 0).
      TE.arrowPhase = (r, n) => {
        if (r.method === 'steady' || !n) return {theta: 0, basis: 'dc'};
        const size = z => Math.hypot(z.re, z.im),
          I = r.harmonics.current[n],
          peak = Math.max(...r.harmonics.current.slice(1).map(size));
        if (r.config.electrical.kind !== 'open_circuit' && size(I) > Math.max(RESOLUTION.current, RESOLUTION.arrowPhaseRelative * peak)) return {theta: -Math.atan2(I.im, I.re), basis: 'terminal'};
        let A = 0,
          B = 0,
          C = 0;
        const components = TE.vectorKeys(r.config, 'J').map(key => r.harmonics[key][n]);
        for (let k = 0; k < components[0].length; k++) for (const z of components) {
          A += z[k].re * z[k].re;
          B += z[k].im * z[k].im;
          C += z[k].re * z[k].im;
        }
        // Σ|Re(Ĵe^{iθ})|² = A cos²θ + B sin²θ − 2C sinθ cosθ is largest at θ = ½·atan2(−2C, A − B).
        return {theta: A === B && C === 0 ? 0 : Math.atan2(-2 * C, A - B) / 2, basis: 'pattern'};
      };
      // Colour-scale range over displayed cell values and, for nodal fields, the nodal values: cell
      // averages never reach the nodal extremes (e.g. a prescribed boundary temperature).
      TE.valueRange = (...lists) => {
        let lo = Infinity,
          hi = -Infinity;
        for (const list of lists) for (const v of list) if (v !== null && Number.isFinite(v)) {
          if (v < lo) lo = v;
          if (v > hi) hi = v;
        }
        return lo <= hi ? {
          lo,
          hi
        } : {
          lo: 0,
          hi: 0
        };
      };
      TE.arrowNoiseFloor = r => {
        const keys = TE.vectorKeys(r.config, 'J');
        let reference = 0;
        if (r.method !== 'steady') {
          for (let n = 0; n < r.harmonics.Jx.length; n++) for (let i = 0; i < r.harmonics.Jx[n].length; i++)
            reference = Math.max(reference, Math.hypot(...keys.flatMap(key => [r.harmonics[key][n][i].re, r.harmonics[key][n][i].im])));
        } else for (const v of TE.magnitude(keys.map(key => r[key]))) reference = Math.max(reference, v);
        return Math.max(RESOLUTION.currentDensity, reference * RESOLUTION.currentDensityRelative);
      };
    })(globalThis.TE);

    /* Frequency sweep orchestration and complex-response analysis. No DOM dependencies. */
    (function (TE) {
      'use strict';

      TE.sweepFrequencies = s => {
        TE.assert(s && Number.isFinite(s.min) && s.min > 0 && Number.isFinite(s.max) && s.max > s.min, 'Sweep: require 0 < minimum < maximum frequency.');
        const {minimum, maximum} = LIMITS.sweepPoints;
        TE.assert(Number.isInteger(s.points) && s.points >= minimum && s.points <= maximum, `Sweep: use ${minimum}–${maximum} frequency points.`);
        TE.assert(['log', 'linear'].includes(s.spacing), 'Sweep: choose logarithmic or linear spacing.');
        const f = Array.from({
          length: s.points
        }, (_, i) => i === 0 ? s.min : i === s.points - 1 ? s.max : s.spacing === 'log' ? Math.exp(Math.log(s.min) + (Math.log(s.max) - Math.log(s.min)) * i / (s.points - 1)) : s.min + (s.max - s.min) * i / (s.points - 1));
        TE.assert(f.every((v, i) => Number.isFinite(v) && v > 0 && (!i || v > f[i - 1])), 'Sweep frequencies are too close to resolve.');
        return f;
      };
      TE.validateSweep = c => {
        const frequencies = TE.sweepFrequencies(c.sweep);
        TE.assert(TE.inferSimulationMode(c) === 'periodic', 'A frequency sweep needs a nonzero active electrical or thermal AC excitation.');
        const bytes = TE.estimateRetainedBytes(c, frequencies.length);
        TE.assert(bytes <= TE.retainedMemoryLimit, `Sweep retained data exceeds the ${TE.sizeText(TE.retainedMemoryLimit)} estimate. Reduce frequency points, mesh size or time steps.`);
        // The model is validated once: in TE.validateConfig only the frequency check and the time step
        // 1/(f·samples) depend on the frequency. Every frequency is positive (sweepFrequencies); the time
        // step is checked per point below. A new frequency-dependent check must be repeated here as well.
        TE.assertValidConfig({
          ...c,
          mode: 'periodic',
          frequency: frequencies[0]
        });
        for (const frequency of frequencies) {
          const dt = 1 / (frequency * c.samples);
          if (!(Number.isFinite(dt) && dt > 0)) throw Object.assign(new Error('frequency: The frequency and step count produce an unrepresentable time step.'), {
            validationIssues: [{path: 'frequency', message: 'The frequency and step count produce an unrepresentable time step.'}]
          });
        }
        return frequencies;
      };
      // Point `index` of a validated sweep. Every frequency starts on its own, so the points can run in any order and in
      // different workers with the same result. Returns whether the sweep can go on.
      TE.runSweepPoint = (c, frequencies, index, emit = () => {}) => {
        const frequency = frequencies[index],
          point = {
            index,
            frequency,
            total: frequencies.length
          };
        emit({
          type: 'sweepStart',
          ...point
        });
        let last = null;
        try {
          const r = TE.runModel({
            ...c,
            sweep: {
              ...c.sweep,
              enabled: false
            },
            mode: 'periodic',
            frequency
          }, p => emit({
            type: 'progress',
            progress: p,
            ...point
          }), r => {
            last = r;
            emit({
              type: 'checkpoint',
              result: r,
              ...point
            });
          });
          emit({
            type: 'sweepPoint',
            result: r,
            ...point
          });
        } catch (e) {
          // The final cycle is always checkpointed before the budget error is thrown.
          if (e?.unconverged && last && !last.converged && last.periods === last.config.maxPeriods) {
            emit({
              type: 'sweepPoint',
              result: last,
              message: e.message,
              ...point
            });
            return true;
          }
          emit({
            type: 'sweepError',
            message: String(e?.message ?? e),
            ...point
          });
          return false;
        }
        return true;
      };
      // All points one after the other.
      TE.runSweep = (c, emit = () => {}) => {
        const frequencies = TE.validateSweep(c);
        for (let index = 0; index < frequencies.length; index++) if (!TE.runSweepPoint(c, frequencies, index, emit)) return;
        emit({
          type: 'sweepDone'
        });
      };
      // Workers for the points of a sweep: one logical processor stays free for the page.
      TE.sweepWorkers = (points, processors) => Math.max(1, Math.min(points, LIMITS.sweepWorkers, (Number.isInteger(processors) ? processors : 1) - 1));
      const mag = z => Math.hypot(z.re, z.im),
        angle = z => Math.atan2(z.im, z.re) * 180 / Math.PI,
        wrap = v => ((v + 180) % 360 + 360) % 360 - 180;
      const signal = s => {
        const a = typeof s === 'number' ? 0 : s?.amplitude ?? 0,
          p = TE.phaseRadians(s?.phase ?? 0);
        return {
          re: a * Math.cos(p),
          im: a * Math.sin(p)
        };
      };
      // The threshold of the Bode input, but never below the noise level that the phase maps use for the same field.
      TE.bodePhaseFloor = (quantity, floor) => Math.max(floor, DISPLAY.phaseMap.absolute[quantity] ?? 0);
      TE.bodeRows = (results, o = {}) => {
        const {
          quantity = 'terminalVoltage',
          harmonic = 1,
          reference = 'drive',
          normalization = 'raw',
          phaseFloor = RESOLUTION.bodePhase,
          unwrap = false,
          x = .5,
          y = .5,
          z: height = .5
        } = o;
        TE.assert(['terminalVoltage', 'current', 'impedance', 'hallVoltage', 'temperature', 'voltage', 'Jx', 'Jy', 'Jz', 'qx', 'qy', 'qz'].includes(quantity), 'Unknown Bode quantity.');
        TE.assert([1, 2, 3].includes(harmonic), 'Choose harmonic 1, 2 or 3.');
        TE.assert(['raw', 'fundamental', 'power'].includes(normalization), 'Unknown Bode normalization.');
        TE.assert(['time', 'drive', 'current', 'terminalVoltage', ...TE.sides].includes(reference), 'Unknown phase reference.');
        TE.assert(Number.isFinite(phaseFloor) && phaseFloor >= 0, 'Phase threshold must be finite and nonnegative.');
        TE.assert([x, y, height].every(v => Number.isFinite(v) && v >= 0 && v <= 1), 'Probe coordinates must be between 0 and 100%.');
        TE.assert(quantity !== 'impedance' || harmonic === 1, 'Impedance uses the fundamental (1ω).');
        TE.assert(quantity === 'impedance' || reference !== 'time' || normalization === 'raw', 'Time reference has no amplitude for normalization.');
        let previous = null;
        return results.map(r => {
          const c = r.config,
            n = quantity === 'impedance' ? 1 : harmonic,
            nodal = TE.isNodal(quantity),
            cellAt = (fraction, count) => Math.min(count - 1, Math.floor(fraction * count)),
            index = nodal ? TE.probeNode(c, {x, y, z: height}) : (cellAt(height, TE.layers(c)) * c.ny + cellAt(y, c.ny)) * c.nx + cellAt(x, c.nx),
            point = nodal ? TE.nodePoint(c, index) : TE.cellPoint(c, index);
          TE.assert(!['Jz', 'qz'].includes(quantity) || TE.isVolume(c), 'Jz and qz need a resolved thickness (Nz ≥ 2).');
          const z = quantity === 'impedance' ? r.harmonics.terminalVoltage[1] : ['terminalVoltage', 'current'].includes(quantity) ? r.harmonics[quantity][n] : quantity === 'hallVoltage' ? TE.hallVoltage(r).harmonics[n] : r.harmonics[quantity][n][index];
          let unit = quantity === 'impedance' ? 'Ω' : quantity === 'current' ? 'A' : quantity === 'temperature' ? 'K' : ['terminalVoltage', 'voltage', 'hallVoltage'].includes(quantity) ? 'V' : TE.fieldUnit(quantity),
            ref = {
              re: 1,
              im: 0
            },
            refUnit = '',
            reason = '';
          if (quantity === 'impedance' || reference === 'current') {
            ref = r.harmonics.current[1];
            refUnit = 'A';
            if (c.electrical.kind === 'open_circuit') reason = 'Open circuit: zero terminal-current reference.';
          } else if (reference === 'terminalVoltage') {
            ref = r.harmonics.terminalVoltage[1];
            refUnit = 'V';
          } else if (reference === 'drive') {
            ref = signal(c.electrical.value);
            refUnit = c.electrical.kind === 'current' ? 'A' : 'V';
            if (c.electrical.kind === 'open_circuit') reason = 'Electrical drive is inactive in open circuit.';
          } else if (reference !== 'time') {
            const b = c.thermal[reference] ?? {kind: 'flux', value: 0};
            ref = signal(b.value);
            refUnit = b.kind === 'flux' ? 'W/m²' : 'K';
            if (b.kind === 'convection' && !((b.h ?? 0) > 0)) reason = 'Convection reference is inactive (h = 0).';
          }
          const a = mag(z),
            refMag = mag(ref),
            refSeries = quantity === 'impedance' || reference === 'current' ? r.harmonics.current : reference === 'terminalVoltage' ? r.harmonics.terminalVoltage : null;
          // Relative noise gate for measured terminal references; imposed references are exact inputs.
          const refFloor = reference === 'time' && quantity !== 'impedance' ? 0 : Math.max(refUnit === 'K' || refUnit === 'W/m²' ? RESOLUTION.bodeReferenceThermal : RESOLUTION.bodeReferenceElectrical, refSeries ? Math.max(...refSeries.map(mag)) * RESOLUTION.bodeReferenceRelative : 0);
          if (!Number.isFinite(refMag) || refMag <= refFloor) reason = reason || 'Reference amplitude is zero or below numerical resolution.';
          const exponent = normalization === 'power' ? n : 1,
            divisor = quantity === 'impedance' ? refMag : normalization === 'raw' ? 1 : refMag ** exponent;
          let magnitude = reason && (quantity === 'impedance' || normalization !== 'raw') ? null : a / divisor;
          if (magnitude !== null && !Number.isFinite(magnitude)) {
            magnitude = null;
            reason = reason || 'Normalization exceeds the finite numerical range.';
          }
          if (quantity !== 'impedance' && normalization !== 'raw') unit += '/(' + refUnit + (exponent === 1 ? '' : '^' + exponent) + ')';
          // Impedance U/I needs no sign flip: U = V(source) − V(sink) and I enters the source.
          let phase = !reason && a > TE.bodePhaseFloor(quantity, phaseFloor) ? wrap(angle(z) - n * angle(ref)) : null;
          if (magnitude !== null && magnitude > RESOLUTION.bodeMaximumMagnitude) {
            magnitude = null;
            phase = null;
            reason = `Normalized magnitude exceeds the display limit (${TE.powerText(RESOLUTION.bodeMaximumMagnitude)}). Check reference amplitude and units.`;
          }
          if (!r.converged) {
            magnitude = null;
            phase = null;
            reason = 'Unconverged point: excluded from Bode.';
          }
          if (phase !== null && unwrap && previous !== null) phase += 360 * Math.round((previous - phase) / 360);
          // Points without a phase (below threshold or unconverged) keep the last valid phase as reference.
          if (phase !== null) previous = phase;
          // Cartesian components exist even at zero amplitude. Rotate the original phasor without
          // passing through the thresholded/wrapped phase; an invalid reference still excludes them.
          const theta = n * Math.atan2(ref.im, ref.re), cos = Math.cos(theta), sin = Math.sin(theta),
            complex = magnitude !== null && !reason,
            re = complex ? z.re / divisor : 0, im = complex ? z.im / divisor : 0;
          return {
            frequency: r.frequency,
            outputFrequency: n * r.frequency,
            magnitude,
            phase,
            real: complex ? re * cos + im * sin : null,
            imag: complex ? im * cos - re * sin : null,
            unit,
            rawMagnitude: a,
            referenceMagnitude: refMag,
            converged: r.converged,
            reason: reason || (phase === null ? 'Output below phase threshold.' : ''),
            nodeOrCell: ['terminalVoltage', 'current', 'impedance', 'hallVoltage'].includes(quantity) ? null : index,
            x_m: point.x,
            y_m: point.y,
            z_m: point.z
          };
        });
      };
      // Cartesian columns retain valid tiny/zero outputs even when the phase column is blank.
      TE.bodeCsv = rows => ['frequency_Hz,output_frequency_Hz,magnitude,unit,phase_deg,raw_magnitude,reference_magnitude,converged,node_or_cell,x_m,y_m,status,real_part,imag_part,z_m', ...rows.map(r => {
        return [r.frequency, r.outputFrequency, r.magnitude, r.unit, r.phase, r.rawMagnitude, r.referenceMagnitude, r.converged, r.nodeOrCell, r.x_m, r.y_m, r.reason, r.real, r.imag, r.z_m].map(v => v == null ? '' : '"' + String(v).replace(/"/g, '""') + '"').join(',');
      })].join('\n');
    })(globalThis.TE);

    /* Shared text for the interface and printed report. */
    (function (TE) {
      TE.equationGuide = [{
        "title": "Governing equations and boundaries",
        "html": "<h3>Unknown fields and constitutive laws</h3><p>T(x,y,z,t) is absolute temperature (K), V(x,y,z,t) electric potential (V); with one layer (Nz = 1) nothing depends on z. The local material defines σ(T) and α(T); its thermal conductivity k, density ρ and heat capacity Cp are constant. J is electric current density; q is total heat flux. The two constitutive laws below hold without a magnetic field; in a field they are replaced by the tensor laws of the Magnetic field section, while ∇·J = 0, the energy equation and the boundary conditions are unchanged.</p><p>J = −σ(T)[∇V + α(T)∇T]<br>∇·J = 0<br>q = α(T)TJ − k∇T<br>ρCp ∂T/∂t = −∇·q − J·∇V</p><h3>Thermoelectric coupling</h3><p>Within a smooth homogeneous material without a magnetic field, these equations give:<br>ρCp ∂T/∂t = ∇·(k∇T) + |J|²/σ − T(dα/dT)J·∇T.<br>The last two terms are Joule and Thomson heating. Π = αT is the Peltier coefficient; discontinuities in α produce interface Peltier transport through q. These effects are already included in total flux and must not be added a second time.</p><h3>Boundary and interface conditions</h3><p>Electrical contacts are equipotential; the sink is grounded, V(sink) = 0. The terminal voltage is U = V(source) − V(sink) and the terminal current I enters at the source (passive sign convention: a resistor gives U = RI and absorbs UI). Voltage mode prescribes U; current mode prescribes I; open circuit imposes I = 0. The external leads are ideal conductors with zero Seebeck coefficient: U is measured against an α = 0 reference, and an electrode on thermoelectric material exchanges the contact Peltier heat αTI (absorbed where positive current enters a material with α &gt; 0). All other surfaces satisfy J·n = 0. Thermal faces prescribe T, q·n = qout, or q·n = h(T − Tambient), where n is the outward normal. Zero total flux includes Peltier transport and, in a field, Ettingshausen transport and the Righi–Leduc part of conduction. Ideal interfaces have continuous T, V, normal J and total normal q; contact resistance is absent. Peltier coupling changes the conductive-flux balance: qcond(+) − qcond(−) = −Jn T(α(+) − α(−)), where (+) is the side of the interface that its normal n points to. Temperature itself remains continuous; its slope generally changes at an interface. Opposite interfaces in Cu/Bi₂Te₃/Cu have opposite Peltier signs for the same current direction. Strong Joule heating can mask cooling. With zero-bias sinusoidal current, inspect the signed 1ω temperature response (real part or phase), not only its DC mean or unsigned amplitude.</p>"
      }, {
        "title": "Excitation and numerical method",
        "html": "<h3>DC and harmonic excitation</h3><p>DC solves the stationary system with ∂T/∂t = 0, using only DC biases. Periodic inputs use b + A cos(2πft + φ); φ is in degrees in the editor. The nonlinear time-domain solution generates harmonics:<br>u(t) = U₀ + Re[Σ Uₙ exp(inωt)], n = 1,2,3.<br>Coefficients are peak phasors, not RMS. Instantaneous spatial profiles use stored time samples, including all resolved harmonics; they are not reconstructed from only 1ω–3ω.</p><h3>Discretization and iteration</h3><p>With one layer, each rectangular cell has four nodes and contributes four links, two per direction, each with half of the cell cross-section. With Nz ≥ 2, each box-shaped cell has eight nodes and contributes twelve links, four per direction, each with a quarter of the cross-section. For a link a→b of length L and area share A:<br>g = A/[L mean(ρₑ(Ta),ρₑ(Tb))]<br>Iab = g[Va − Vb − αmean(Tb − Ta)]<br>Qab = αmean(Ta + Tb)Iab/2 − kmean A(Tb − Ta)/L.<br>Electrical work Iab(Va − Vb) is shared between the two nodes. Cell heat capacity is split equally among its nodes. The coupled equations are iterated with Picard, and each new state is mixed from the last iterations (Anderson mixing); Peltier cooling at a node, a source proportional to −T, is treated implicitly on the matrix diagonal. A steady run returns only stable states: where warming adds more heat than it takes away, the least change of the temperature grows, and no block stays there. If the iteration finds no state, the block is followed in time. The terminal current is I = Σ Iab(ua − ub) over all links, where u is the unit solution (u = 1 on the source, 0 on the sink); this weighting is exact for any link currents that satisfy Kirchhoff's law. Symmetric linear systems use warm-started conjugate gradients with a Jacobi or, when that converges slowly, a multigrid preconditioner; the non-symmetric systems of the magnetic field use banded LU, or BiCGStab preconditioned by multigrid on large meshes. Periodic runs start from the steady state under the mean heat of a cycle, or at 300 K where there is none; BDF2 advances them after one backward-Euler startup step. Cycle convergence checks successive temperature histories and terminal DC/1ω–3ω phasors; the voltage tolerance follows the temperature tolerance through the largest Seebeck coefficient. After a cycle, one steady solve with the heat stored over the cycle estimates the distance to the periodic state; the next cycle starts from there, and convergence is always checked on two plain cycles. A cycle may change the temperature of a node by at most a thousandth of the largest swing, and the estimated distance may be at most a thousandth of the temperature span. Nonlinear acceptance also requires a normalized heat-balance residual ≤ 1.</p><p>Ly × Lz gives the cross-section of a 1D reduction. Ny = Nz = 1, full contacts on the −X and +X faces and zero flux on the others produce the transverse-uniform limit. With Nz = 1, flux and convection on the −Z and +Z faces act on the single layer as a whole; when all conditions are uniform along z, any Nz gives the result of one layer. Grid/time refinement remains necessary, especially for weak 3ω: BDF2 shifts the effective frequency of harmonic n by about (2πn/N)²/3 with N steps per period, about 3 % at 3ω with 64 steps and 0.2 % with 256. The model assumes isotropic material properties (apart from the field-induced terms of the Magnetic field section) and perfect interfaces.</p>"
      }, {
        "title": "Magnetic field",
        "html": "<h3>Galvanomagnetic and thermomagnetic transport</h3><p>A uniform field B = (Bx, By, Bz), in T, acts on the volume. With one layer only Bz acts. With B = |B|:<br>E = ρ[J + m(B²J − (B·J)B)] + R_H·B × J + α∇T + N·B × ∇T<br>q = T(αJ + N·B × J) − κ(∇T − S·B × ∇T)</p><p>These replace J = −σ(∇V + α∇T) and q = αTJ − k∇T; ∇·J = 0 and ρCp ∂T/∂t = −∇·q − J·∇V hold unchanged. The magnetoresistance acts on the current across the field, not along it. Solved for the current, with E = −∇V, b = B/|B|, ρ′ = ρₑ(T)(1 + mB²) and h = R_H·|B|:<br>J = σ̂(E − α∇T − N·B × ∇T)<br>σ̂·v = σL[v − (b·v)b] + (b·v)b/ρₑ − σH·b × v, σL = ρ′/(ρ′² + h²), σH = h/(ρ′² + h²)<br>Within a smooth homogeneous material, with J⊥ the current density across the field:<br>ρCp ∂T/∂t = ∇·(κ∇T) + ρₑ(|J|² + mB²|J⊥|²) − T(dα/dT)J·∇T + 2N·B·(∇T × J) + N·T·B·(∇ × J)<br>The Hall term does no work, and the Righi–Leduc term only redistributes heat. Entropy production stays positive only while the Ettingshausen figure of merit N²B²T/(ρ′κ) is below 1. The constant coefficients describe weak fields (Hall angle σ|R_H·B| up to about 0.3) and do not follow σ(T).</p><p>R_H is the Hall coefficient (m³/C), m the magnetoresistance (1/T²), N the Nernst coefficient (V/(K·T)) and S the Righi–Leduc coefficient (1/T), all constant. The Peltier heat T(αJ + N·B × J) follows from Onsager reciprocity, so the Ettingshausen coefficient is P = TN/κ (Bridgman relation). In a long bar with current along x and the field along z: E_y = R_H·B·J_x (Hall) and ∂T/∂y = (TN/κ)·B·J_x (Ettingshausen). Without current and with ∇T along x: E_y = N·B·∂T/∂x (Nernst) and ∂T/∂y = S·B·∂T/∂x (Righi–Leduc).</p><h3>Hall voltage and numerics</h3><p>The Hall voltage is V_H = V(P+) − V(P−) between two point probes. The default probes, P+ at the middle of the −Y face and P− at the middle of the +Y face, give V_H = R_H·I·B/t for current along +x and the field along z (t = thickness). In the discretization, each link keeps its own longitudinal field and takes the transverse fields from the cell averages of the links of the other directions. For a link a→b of length L and area share A along direction d, with e = [Va − Vb − αmean(Tb − Ta)]/L, ē the cell average of e over the links of each direction, G the cell-average temperature gradient and F = −N·B × G:<br>Iab = A[σ̂dd(e + Fd) + Σ σ̂dk(ēk + Fk)], summed over the other directions k<br>Qab = αmean(Ta + Tb)Iab/2 − κmean A[(Tb − Ta)/L − S(B × G)d] + A·Tmid·N(B × J̄)d<br>J̄ is the cell-average current density, Tmid = (Ta + Tb)/2, and σ̂ uses the link-mean ρₑ. Electrical work Iab(Va − Vb) is shared between the two nodes, as without a field. The non-symmetric systems are solved by banded LU, or iteratively in large volumes, with one factorization per resistivity state. With B = 0 the equations and numerics are exactly those without magnetic coefficients.</p>"
      }];
    })(globalThis.TE);

    /* Shared phase masking for interactive maps and exported figures. */
    (function (TE) {
      TE.phaseMapSettings = DISPLAY.phaseMap;
      TE.cellPhasors = (r, key, n) => {
        const raw = r.method === 'steady' ? r[key].map(re => ({re, im: 0})) : r.harmonics[key][n];
        if (!TE.isNodal(key)) return raw;
        return Array.from({length: TE.cellCount(r.config)}, (_, cell) => {
          const ids = TE.cellNodes(r.config, cell);
          return {re: ids.reduce((sum, i) => sum + raw[i].re, 0) / ids.length,
            im: ids.reduce((sum, i) => sum + raw[i].im, 0) / ids.length};
        });
      };
      TE.harmonicMap = (r, key, n = 0, representation = 'amplitude') => {
        TE.assert(['amplitude', 'phase', 'real', 'imaginary'].includes(representation), 'Unknown harmonic representation.');
        if (key === 'J') {
          const components = TE.vectorKeys(r.config, 'J').map(name => TE.cellPhasors(r, name, n));
          const values = components[0].map((_, i) => Math.hypot(...components.flatMap(z => [z[i].re, z[i].im])));
          return {values, range: TE.valueRange(values)};
        }
        if (n > 0 && representation === 'phase') return TE.phaseMap(r, key, n);
        const pick = z => !n || representation === 'real' ? z.re : representation === 'imaginary' ? z.im : Math.hypot(z.re, z.im);
        const values = TE.cellPhasors(r, key, n).map(pick);
        const nodes = TE.isNodal(key) ? (r.method === 'steady' ? r[key].map(re => ({re, im: 0})) : r.harmonics[key][n]).map(pick) : [];
        return {values, range: TE.valueRange(values, nodes)};
      };
      // A harmonic far below the largest one of its field can be noise, by the rule of the terminal harmonics. For the temperature
      // the largest one is the mean of about 300 K, so a true harmonic below 0.3 µK is marked too. An exact zero is not noise.
      TE.mapNoise = (r, key, n) => {
        if (r.method === 'steady') return '';
        const keys = key === 'J' ? TE.vectorKeys(r.config, 'J') : [key],
          peaks = r.harmonics[keys[0]].map((_, m) => Math.max(...keys.map(k => r.harmonics[k][m].reduce((s, z) => Math.max(s, Math.hypot(z.re, z.im)), 0))));
        return !peaks[n] || peaks[n] > RESOLUTION.harmonicRelative * Math.max(...peaks) ? '' : `may be numerical noise: below ${RESOLUTION.harmonicRelative} of the largest harmonic of this field`;
      };
      // Complex value of a field at a probe node (steady results are real). Nodal fields use the node
      // itself; cell fields use the mean of the cells that share the node (up to 4, or 8 in a volume).
      TE.probePhasor = (r, key, n, probe) => {
        const c = r.config, values = r.method === 'steady' ? r[key].map(re => ({re, im: 0})) : r.harmonics[key][n];
        if (TE.isNodal(key)) return values[probe];
        const cells = TE.cellsAtNode(c, probe).map(cell => values[cell]);
        return {
          re: cells.reduce((s, z) => s + z.re, 0) / cells.length,
          im: cells.reduce((s, z) => s + z.im, 0) / cells.length
        };
      };
      TE.phaseMap = (r, key, n, {
        relative = TE.phaseMapSettings.relative,
        absolute = TE.phaseMapSettings.absolute[key]
      } = {}) => {
        TE.assert(n >= 1 && n <= 3 && r.harmonics?.[key], 'Phase maps require a field harmonic.');
        TE.assert(Number.isFinite(relative) && relative >= 0 && Number.isFinite(absolute) && absolute >= 0, 'Invalid phase-map threshold.');
        const raw = r.harmonics[key][n];
        let peak = 0;
        for (const z of raw) peak = Math.max(peak, Math.hypot(z.re, z.im));
        const threshold = Math.max(absolute, relative * peak);
        const phasors = TE.cellPhasors(r, key, n);
        const values = phasors.map(z => Math.hypot(z.re, z.im) > threshold ? Math.atan2(z.im, z.re) * 180 / Math.PI : null);
        return {
          values,
          range: {lo: -180, hi: 180},
          threshold
        };
      };
    })(globalThis.TE);
    return globalThis.TE;
  }
  if (!host.TE_DEFAULTS) throw new Error('The constants are missing: load assets/defaults.js before assets/core.js.');
  const api = createCore(host.TE_DEFAULTS, host.TE_KERNEL);
  api.createCore = createCore;
  api.compiledKernel = host.TE_KERNEL ?? null;
  host.TE = api;
})(globalThis);
