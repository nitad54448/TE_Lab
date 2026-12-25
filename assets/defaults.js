// Generated from assets/defaults.json by build_defaults.py; do not edit directly.
globalThis.TE_DEFAULTS = {
  "notes": {
    "": "Every adjustable constant of TE_Lab, in SI units. After an edit run: python assets/build_defaults.py (it writes assets/defaults.js, the copy the page and the solver load). Not listed here: mathematical and unit factors (2\u03c0, 180/\u03c0, mm), the coefficients of the numerical scheme (BDF2), file-format signatures, the inputs of the examples and drawing coordinates.",
    "physics.referenceTemperature": "K. Temperature at which \u03c3 and \u03b1 are given; their temperature laws are centred on it. The files of lib/ use it too.",
    "physics.initialTemperature": "K. Away from fixed-temperature faces, the calculation of a steady state starts here. A periodic run starts from the steady state under the mean heat of a cycle; without one it starts here too.",
    "physics.lorenzNumber": "W\u00b7\u03a9/K\u00b2, (\u03c0\u00b2/3)(k_B/e)\u00b2. The electrons that carry the current also carry about L\u2080\u03c3T of heat: a warning compares k with it.",
    "physics.vacuumPermeability": "H/m. Only for the skin depth of a warning: the model has no induction.",
    "limits.nodes": "Largest meshes, in nodes. A practical choice, not a physical or numerical limit: it keeps a usual steady run below one minute and its memory below 4 GB. Measured in Chrome at 493 000 to 499 000 nodes: 10 to 45 s and 1.8 to 3.7 GB, the most memory with a magnetic field. Strong fields take longer: about 75 s at a Hall angle of 5 and 4 minutes at 10. A periodic run computes and stores every time step, so its limit is lower.",
    "limits.retainedBytes": "Estimated size of the stored time steps of a periodic run or a whole sweep.",
    "limits.retainedBytesPerValue": "Memory allowed for each stored number, including the copies made while a result is packed and displayed.",
    "limits.temperature": "K. Operating range of a result and of prescribed temperatures.",
    "limits.results": "Largest accepted magnitude of each result: V, A, A/m\u00b2, W/m\u00b2, W. A larger value is reported as an error, never clipped.",
    "limits.magneticField": "T. Largest |B|, and so the largest value of each component.",
    "limits.usual": "Usual ranges. They stop nothing: a value outside them runs, its field is marked, and a warning goes into the results and the saved project. They hold for every material; no material has limits of its own. The README gives the reasons.",
    "limits.usual.size": "m. minimum and maximum: the usual edge of an element and side of the block. The warnings start at an element edge below element and a block side above block. Between them, below minimum, a bulk value of k or \u03c3 can already be too large: electrons and phonons travel 40 to 300 nm between collisions in good crystals.",
    "limits.usual.temperature": "K. The properties are given at 300 K, with linear laws for \u03c3 and \u03b1 only. Prescribed temperatures before a run, computed ones after it.",
    "limits.usual.h": "W/(m\u00b2\u00b7K). Still air 5 to 25, forced water up to about 2e4, boiling water up to about 1e5.",
    "limits.usual.heatFlux": "W/m\u00b2. 1e7 is 10 W/mm\u00b2.",
    "limits.usual.frequency": "Hz. The other limits of an AC run, the thermal wave and the skin depth, depend on the material and the mesh and have their own warnings.",
    "limits.usual.currentDensity": "A/m\u00b2. Metal films fail by electromigration from about 1e10.",
    "limits.usual.material": "SI units. Somewhat wider than what solids and gases reach near 300 K: \u03c1 from gases to osmium, Cp up to hydrogen, k from gases to diamond, \u03c3 from the best insulators to silver, |\u03b1| up to lightly doped semiconductors.",
    "limits.usual.figureOfMerit": "ZT = \u03c3\u03b1\u00b2T/k at 300 K; the best materials reach about 1 there and 2 to 3 at higher temperatures.",
    "limits.usual.electronicHeat": "k as a share of L\u2080\u03c3T at 300 K. No metal conducts less than about 0.8 of it.",
    "limits.usual.heatContrast": "Largest ratio of two values of k. Up to it the rounding of the temperatures changes a heat flux by less than about 1e-5; at 1e12 by about 1 %, at 1e15 it hides it.",
    "limits.usual.hallAnglePerElement": "Hall angle divided by the number of elements across the current. Measured on a bar: Hall voltage right to 0.04 % at 1, 0.6 % at 1.5, 3 % at 2.",
    "limits.usual.elementsPerWave": "Elements per thermal penetration depth \u221a(k/(\u03c0f\u03c1Cp)).",
    "limits.samplesPerPeriod": "options: the choices of the editor. solverMinimum and solverMaximum: the wider range the solver itself accepts.",
    "limits.sweepWorkers": "Most frequencies of a sweep that run at the same time, each in its own worker. The page also leaves one logical processor free.",
    "limits.weakField": "Above these values a warning says that constant Hall, Nernst and Righi\u2013Leduc coefficients no longer describe the material: \u03c3|R_H\u00b7B| and m\u00b7B\u00b2.",
    "limits.resistivityShare": "Share of the resistivity at 300 K. Where the linear law 1 + \u03b2(T \u2212 300 K) leaves less at a temperature that the model prescribes, a warning gives the conductivity that is used.",
    "solver.linear.relativeTolerance": "Of the Jacobi-weighted residual, for conjugate gradients and BiCGStab.",
    "solver.linear.tightestTolerance": "When the heat balance needs it, the tolerance is divided by tighteningFactor, down to this value; closer to rounding the solvers would stall.",
    "solver.linear.changeTolerance": "As relativeTolerance, for a solve for a change (all thermal solves of the nonlinear iteration, corrections of the electrical solution): relative to the balance that is still open. Also for the first electrical solution with BiCGStab, which the corrections complete; and the largest residual, relative to the right-hand side, at which a BiCGStab solve that no longer improves is accepted.",
    "solver.linear.correction": "An electrical solution is corrected by solving again for the currents that it leaves open at the nodes. This ends when they are below openCurrents times the link currents, both as root of the sum of squares (relativeTolerance in a steady state, whose temperatures would otherwise follow the noise of the potentials, and for the banded LU), and the error of the potentials is below potentials times the largest one. The error is the potential that the open currents mean at a single node or conductor, times the largest ratio of what a correction changed to what it started from. A correction that leaves more than leftOpen of the open currents that it was to remove shows no such ratio; working ones leave at most about 0.2, more only with elements more than about 2e4 times wider than thick, and then mostly in a field. After it, and for the first solution, that ratio is reachMargin times the largest one of the earlier solves, or times the largest conductance inside a group of nodes over the sum of those around it, for the groups that do not count as conductors; and the error is at least what the conductors moved with the changes known from the last conductances, or what the next correction changed. After idlePasses corrections in a row that lower neither value below progress times its lowest one so far, the best solution is kept. It is refused if the potentials, or the open currents, are then still off by more than refusal. maximumIterations: of one correction. conductorSpread and conductorContrast: nodes without an electrode form an enclosed conductor when a conductance between them exceeds the sum of those around them, and a conductivity between them all of those around them, by these factors. For a group around such a conductor the second is enough. The solvers do not find its potential: they hold a node of it, and one more solve gives the change of all potentials when the conductor moves by 1 V. After a change of the conductances that result is used again, as long as each correction lowers the error below shiftReduction times the last one; then it is computed anew, and the ratio counts as for a first solution. When a conductivity has changed by the factor conductorDrift, the conductors are searched again.",
    "solver.linear.directWork": "Nodes \u00d7 bandwidth\u00b2 up to which a model in a magnetic field uses the banded LU; larger ones use BiCGStab with multigrid.",
    "solver.linear.bicgstab": "potentials takes the place of that in correction: in a field the temperatures follow the smallest changes of the heating, and at strong heating the noise of less exact potentials would double the number of nonlinear iterations, or keep them from ending. conductorSpread and conductorContrast take the place of those in correction from the first solve on that fails: many small parts that conduct 10\u00b3 to 10\u2078 times better than what is around them can be too much for BiCGStab. Held as conductors they are no difficulty, but each costs one more solve.",
    "solver.linear.multigrid": "strongCoupling: a direction is coarsened when its coupling (1/spacing\u00b2) exceeds this fraction of the strongest one. immediateSpread: a system starts with multigrid when the couplings of a node exceed the smallest conductance, and the ties of the node to fixed values or stored heat, by this factor. The weighted residual of the Jacobi iterations does not see the potential of a conductor enclosed by far poorer ones, and many small ones need hundreds of multigrid iterations: such a system may take doubtfulIterations. directUnknowns: size of the coarsest system. immediateUnknowns: a larger system starts with multigrid when it has no starting value. jacobiIterations: conjugate-gradient iterations tried with the cheaper Jacobi preconditioner first; easyIterations: a multigrid solve that needs no more returns the next one to Jacobi. maximumIterations and maximumBicgstab: multigrid iterations before the Jacobi or the ILU preconditioner takes over; maximumBicgstab also ends a correction. An electrical solve that BiCGStab does not finish within them is repeated with more parts held as conductors first (see bicgstab). cycleTolerance: a solve ends only when its last cycle or iteration, about the error of each value, changes none by more than this fraction of the largest one, or than its own tolerance where that is larger; the residual does not see an error inside poor material. passReduction: a further pass from the true residual must have reduced it at least to this fraction, otherwise the rounding level is reached. coefficientDrift: a stored hierarchy is reused while the matrix has changed by less than this factor.",
    "solver.nonlinear.tolerance": "K. Largest temperature change of the last iteration. A periodic run with a small signal lowers it, see solver.periodic.stepShare.",
    "solver.nonlinear.heatResidualRounding": "Of the temperature \u00d7 (the sum of the thermal conductances of a node + heat capacity / time step). Rounding of T alone leaves this heat flow in the balance of a node; it is added to the accepted residual.",
    "solver.nonlinear.idleIterations": "The iteration ends after this many iterations without a change smaller than the smallest one before: it does not settle.",
    "solver.nonlinear.unevenStart": "Of the starting temperature, from one corner of the block to the opposite one. A block that starts exactly even or symmetric stays so in the calculation, even in a state where the least unevenness grows. Far below 1, so it costs no iterations; far above the rounding, so it can grow within them.",
    "solver.mixing": "Anderson mixing, in the nonlinear iteration and between the cycles of a periodic run. states: how many of the last iterations or cycles it combines. independence: a difference between two of them is left out when the others leave less than this fraction of it.",
    "solver.following": "Following the block in time, for a steady state that the iteration does not find from the start. longestChange: the change of a temperature that a time step aims at, relative; a step with more than twice as much is repeated. growth: a step is at most this many times as long as the last one. reduction: a step that the iteration does not solve is divided by it. idleSteps: the search ends after this many steps in which the fastest change has not slowed down to half its rate. tolerance: K, of a time step; the steady state itself is solved to solver.nonlinear.tolerance.",
    "solver.periodic.temperatureAbsolute": "K. Cycle-to-cycle change accepted as periodic, unless signalShare asks for less.",
    "solver.periodic.signalShare": "The change from cycle to cycle stays below this share of the largest temperature swing at a node, and the estimated distance to the periodic state below this share of the span of the temperatures. A fixed tolerance alone accepts a run whose swing is as small as the tolerance.",
    "solver.periodic.stepShare": "The time steps are solved to this share of the change that signalShare allows, and the electrical solutions to the same accuracy relative to the span of the temperatures. Otherwise the errors of the solvers would hide whether a small signal has settled.",
    "solver.periodic.temperatureRounding": "Of the temperature. Rounding of a solution, with what a new start of a cycle adds: no tolerance of the periodic state goes below it. A swing whose signalShare lies below it gives a warning.",
    "solver.periodic.predictorDegree": "Highest degree of the polynomial that predicts the next time step from the last ones.",
    "solver.extrapolation": "Jumps between the cycles of a periodic run. With a thermal anchor: steadyTolerance: relative, of the steady solve that estimates the distance to the periodic state. Changes and distances are in units of the tolerance of the periodic state. slowModes: jump only while the distance exceeds this fraction of the change over the cycle. stopBelow: no jump for a smaller change, and the reduction per cycle that counts as progress. stalledCycles: this many cycles without progress, at a change below noiseLevel, end the jumps for a while. Without a thermal anchor: maximumRatio and minimumCosine: ratio and direction of successive drifts that allow a jump along the slowest thermal mode.",
    "resolution": "Below these values a number is rounding noise, or cannot be resolved in double precision.",
    "resolution.conductivityContrast": "Smallest conductivity ratio through which a current can be resolved.",
    "resolution.elementShape": "Longest edge of the elements divided by the shortest one, above which the page warns.",
    "resolution.fieldRounding": "Relative. |B| may exceed the largest field by this share: components typed with three decimals miss it by up to 0.9e-4, such as 5.774 T on each axis for 10 T.",
    "resolution.electrodeRounding": "An electrode also covers a node that lies outside its range by up to this share of the last digit of the typed percentage, of which at least so many decimals count: a value such as 33.33 % can fall just short of the node it means. The share is less than half, so of two ranges typed next to each other with the same number of decimals only one takes a node between them; a zero at the end is not stored and does not count. It is so close to half that a node is reached by its rounded position on sides of up to 5000 elements.",
    "display.number": "digits: significant digits on the page. Plain notation from plainMinimum to plainMaximum, E notation outside.",
    "interface.busyPaintMs": "Pause between the Run click and the check of the model: long enough for the browser to draw the locked page and the busy cursor.",
    "interface.view3d": "azimuth and elevation: first direction, in degrees. thinnestSide: a dimension smaller than this fraction of the longest is drawn at that fraction. edgeOn: a face or a corner turned by less than this counts as seen edge-on. probeOffset: a probe is hidden when this small step toward the viewer enters the block (fraction of the dimensions).",
    "display.phaseMap": "A phase is drawn only where the amplitude exceeds these values (SI units).",
    "model": "The startup example. layersAlongX: material index and number of cells, from \u2212X to +X.",
    "fallbackMaterials": "Copies of files of lib/. The startup, Joule-heating, narrow-contact, constriction and Hall, p-Ge examples always use them, the others only when a file is missing or unsuitable. The regression suite compares them with lib/."
  },
  "physics": {
    "referenceTemperature": 300,
    "initialTemperature": 300,
    "lorenzNumber": 2.443e-08,
    "vacuumPermeability": 1.25663706e-06
  },
  "limits": {
    "nodes": {
      "steady": 25000,
      "volume": 500000,
      "periodic": 6400
    },
    "retainedBytes": 268435456,
    "retainedBytesPerValue": 32,
    "temperature": {
      "minimum": 1,
      "maximum": 2000
    },
    "results": {
      "voltage": 1000000.0,
      "current": 1000000.0,
      "Jx": 1000000000000.0,
      "Jy": 1000000000000.0,
      "Jz": 1000000000000.0,
      "qx": 1000000000000.0,
      "qy": 1000000000000.0,
      "qz": 1000000000000.0,
      "power": 1000000000000.0
    },
    "magneticField": 10,
    "usual": {
      "size": {
        "minimum": 1e-07,
        "maximum": 0.1,
        "element": 1e-09,
        "block": 1
      },
      "temperature": [
        200,
        500
      ],
      "h": [
        0,
        100000.0
      ],
      "heatFlux": [
        -10000000.0,
        10000000.0
      ],
      "frequency": [
        0,
        1000000.0
      ],
      "currentDensity": [
        0,
        10000000000.0
      ],
      "material": {
        "rho": [
          0.05,
          23000
        ],
        "Cp": [
          1,
          15000
        ],
        "k": [
          0.01,
          3000
        ],
        "sigma": [
          1e-20,
          100000000.0
        ],
        "beta": [
          -0.02,
          0.02
        ],
        "alpha": [
          -0.003,
          0.003
        ],
        "alphaSlope": [
          -1e-05,
          1e-05
        ],
        "hall": [
          -1,
          1
        ],
        "nernst": [
          -0.0001,
          0.0001
        ],
        "righiLeduc": [
          -1,
          1
        ],
        "magnetoresistance": [
          -0.1,
          10
        ]
      },
      "figureOfMerit": 3,
      "electronicHeat": 0.5,
      "heatContrast": 1000000000.0,
      "hallAnglePerElement": 1,
      "elementsPerWave": 2
    },
    "weakField": {
      "hallAngle": 0.3,
      "magnetoresistance": 0.1
    },
    "resistivityShare": 0.1,
    "materials": 12,
    "materialNameLength": 200,
    "descriptionLength": 10000,
    "samplesPerPeriod": {
      "options": [
        64,
        128,
        256,
        512,
        1024
      ],
      "solverMinimum": 32,
      "solverMaximum": 2048
    },
    "cycles": {
      "minimum": 3,
      "maximum": 1000
    },
    "sweepPoints": {
      "minimum": 2,
      "maximum": 100
    },
    "sweepWorkers": 8,
    "materialFileBytes": 65536,
    "projectArchiveBytes": 2147483648,
    "projectJsonBytes": 268435456,
    "projectDirectoryBytes": 16777216
  },
  "solver": {
    "linear": {
      "relativeTolerance": 2e-12,
      "tightestTolerance": 2e-14,
      "tighteningFactor": 100,
      "cachedLayouts": 8,
      "conjugateGradients": {
        "minimumIterations": 4000,
        "iterationsPerUnknown": 4,
        "smallestNorm": 1e-300
      },
      "multigrid": {
        "strongCoupling": 0.5,
        "directUnknowns": 200,
        "immediateUnknowns": 5000,
        "jacobiIterations": 100,
        "easyIterations": 3,
        "maximumIterations": 200,
        "maximumBicgstab": 40,
        "passReduction": 0.1,
        "cycleTolerance": 1e-09,
        "immediateSpread": 1000000,
        "doubtfulIterations": 2000,
        "coefficientDrift": 1.3,
        "storedHierarchies": 2
      },
      "changeTolerance": 1e-06,
      "correction": {
        "openCurrents": 1e-09,
        "potentials": 1e-08,
        "refusal": 0.0001,
        "progress": 0.8,
        "idlePasses": 2,
        "maximumIterations": 2000,
        "conductorSpread": 100000000.0,
        "conductorContrast": 10000.0,
        "conductorDrift": 10,
        "shiftReduction": 0.1,
        "reachMargin": 10,
        "leftOpen": 0.3
      },
      "directWork": 20000000.0,
      "bicgstab": {
        "minimumIterations": 2000,
        "restarts": 30,
        "innerTargetFraction": 0.5,
        "roundingOfRightHandSide": 2e-14,
        "roundingOfSolution": 4e-16,
        "breakdown": 1e-30,
        "smallestPivot": 1e-12,
        "potentials": 1e-10,
        "conductorSpread": 1000,
        "conductorContrast": 1000
      }
    },
    "nonlinear": {
      "tolerance": 2e-09,
      "maximumIterations": 100,
      "heatResidualAbsolute": 1e-09,
      "heatResidualRelative": 1e-07,
      "heatResidualRounding": 1e-15,
      "idleIterations": 6,
      "unevenStart": 1e-07
    },
    "mixing": {
      "states": 6,
      "independence": 0.0001
    },
    "following": {
      "longestChange": 0.25,
      "growth": 4,
      "reduction": 8,
      "idleSteps": 12,
      "tolerance": 0.001
    },
    "periodic": {
      "predictorDegree": 4,
      "minimumCycles": 3,
      "temperatureAbsolute": 2e-07,
      "temperatureRelative": 1e-10,
      "signalShare": 0.001,
      "stepShare": 0.2,
      "temperatureRounding": 2e-14,
      "harmonicVoltageMinimum": 1e-12,
      "harmonicCurrentAbsolute": 1e-10,
      "harmonicRelative": 1e-06,
      "checkpointEveryCycles": 5,
      "checkpointIntervalMs": 1000,
      "checkpointCostRatio": 9,
      "progressPerCycle": 20
    },
    "extrapolation": {
      "steadyTolerance": 1e-06,
      "slowModes": 0.2,
      "stopBelow": 0.5,
      "stalledCycles": 2,
      "noiseLevel": 10,
      "maximumRatio": 0.995,
      "minimumCosine": 0.999
    }
  },
  "resolution": {
    "conductivityContrast": 1e-14,
    "elementShape": 100000.0,
    "electrodePosition": 1e-12,
    "electrodeRounding": {
      "decimals": 2,
      "share": 0.4999
    },
    "fieldRounding": 0.0001,
    "cornerTemperature": 1e-08,
    "meshDimension": 1e-14,
    "voltage": 1e-16,
    "current": 1e-15,
    "terminalRelative": 1e-10,
    "terminalVoltage": 1e-15,
    "probeVoltageDirect": 1e-12,
    "probeVoltageIterative": 1e-09,
    "hallRelative": 1e-12,
    "harmonicRelative": 1e-09,
    "arrowPhaseRelative": 1e-06,
    "currentDensity": 1e-12,
    "currentDensityRelative": 1e-08,
    "bodePhase": 1e-12,
    "bodeReferenceThermal": 1e-09,
    "bodeReferenceElectrical": 1e-12,
    "bodeReferenceRelative": 1e-10,
    "bodeMaximumMagnitude": 1000000000000000.0,
    "importedCoordinate": 1e-12,
    "importedTime": 1e-10,
    "importedFrequency": 1e-12
  },
  "display": {
    "number": {
      "digits": 4,
      "reportDigits": 6,
      "inputDigits": 10,
      "plainMinimum": 0.001,
      "plainMaximum": 100000.0,
      "inputPlainMaximum": 10000.0,
      "rangeSteps": 1000,
      "tickSteps": 40,
      "relativePrecision": 1e-09
    },
    "phaseMap": {
      "relative": 1e-06,
      "absolute": {
        "temperature": 1e-07,
        "voltage": 1e-12,
        "Jx": 1e-09,
        "Jy": 1e-09,
        "Jz": 1e-09,
        "qx": 1e-09,
        "qy": 1e-09,
        "qz": 1e-09
      }
    },
    "chart": {
      "flatRelative": 1e-09,
      "flatMinimum": 1e-12,
      "timePad": {
        "flatRelative": 1e-05,
        "flatMinimum": 1e-08,
        "range": 0.12
      },
      "bodePad": {
        "flatRelative": 0.05,
        "flatMinimum": 1e-12,
        "range": 0.1
      },
      "reportPad": {
        "flatRelative": 1e-06,
        "flatMinimum": 1e-12
      }
    },
    "arrows": {
      "perSide": 18,
      "shortest": 0.005,
      "length": 0.72
    },
    "heatPalette": [
      [
        24,
        44,
        89
      ],
      [
        36,
        107,
        153
      ],
      [
        87,
        182,
        173
      ],
      [
        227,
        193,
        110
      ],
      [
        244,
        141,
        75
      ]
    ],
    "materialColor": "#73d8d0"
  },
  "interface": {
    "logLines": 500,
    "logDelayMs": 450,
    "listedIssues": 10,
    "loggedIssues": 3,
    "resizeDelayMs": 120,
    "busyPaintMs": 50,
    "clockIntervalMs": 100,
    "statusIntervalMs": 1000,
    "downloadLifetimeMs": 60000,
    "csvBatchRows": 4096,
    "probeFastStep": 5,
    "view3d": {
      "azimuth": 28,
      "elevation": 24,
      "thinnestSide": 0.14,
      "keyStep": 10,
      "dragDegreesPerPixel": 0.5,
      "edgeOn": 1e-09,
      "probeOffset": 1e-06
    }
  },
  "sweep": {
    "min": 0.1,
    "max": 100,
    "points": 10,
    "spacing": "log"
  },
  "newMaterial": {
    "material": {
      "name": "New material",
      "rho": 2000,
      "Cp": 500,
      "k": 2,
      "sigma": 100000.0,
      "beta": 0,
      "alpha": 0,
      "alphaSlope": 0,
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0
    },
    "colors": [
      "#96a8f2",
      "#dd88b8",
      "#b1c47c"
    ]
  },
  "model": {
    "mode": "steady",
    "nx": 24,
    "ny": 8,
    "nz": 1,
    "lx": 0.003,
    "ly": 0.001,
    "depth": 0.001,
    "frequency": 2,
    "samples": 128,
    "maxPeriods": 100,
    "magneticField": 0,
    "hallProbes": {
      "plus": {
        "x": 0.5,
        "y": 0,
        "z": 0.5
      },
      "minus": {
        "x": 0.5,
        "y": 1,
        "z": 0.5
      }
    },
    "contactMaterial": "Copper.json",
    "legMaterial": {
      "name": "BiTe",
      "rho": 7700,
      "Cp": 150,
      "k": 1.5,
      "sigma": 100000.0,
      "beta": 0.002,
      "alpha": 0.0002,
      "alphaSlope": 2e-07,
      "color": "#73d8d0"
    },
    "layersAlongX": [
      {
        "material": 0,
        "cells": 4
      },
      {
        "material": 1,
        "cells": 16
      },
      {
        "material": 0,
        "cells": 4
      }
    ],
    "thermal": {
      "left": {
        "kind": "flux",
        "value": {
          "bias": 0,
          "amplitude": 0,
          "phase": 0
        },
        "h": 0
      },
      "right": {
        "kind": "temperature",
        "value": {
          "bias": 300,
          "amplitude": 0,
          "phase": 0
        },
        "h": 0
      },
      "bottom": {
        "kind": "flux",
        "value": {
          "bias": 0,
          "amplitude": 0,
          "phase": 0
        },
        "h": 0
      },
      "top": {
        "kind": "flux",
        "value": {
          "bias": 0,
          "amplitude": 0,
          "phase": 0
        },
        "h": 0
      }
    },
    "electrical": {
      "kind": "current",
      "value": {
        "bias": 2,
        "amplitude": 0,
        "phase": 0
      },
      "sourceSide": "left",
      "sinkSide": "right",
      "sourceRange": [
        0,
        1
      ],
      "sinkRange": [
        0,
        1
      ]
    }
  },
  "materialRoles": {
    "conductorMinimum": 1000000.0,
    "insulatorMaximum": 1e-06
  },
  "fallbackMaterials": {
    "Ge_p_reference.json": {
      "name": "Ge-p, reference",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 8340.3,
      "alpha": 0.00044,
      "beta": 0.00271,
      "alphaSlope": 1e-07,
      "hall": 7.43e-06,
      "nernst": 3.08e-06,
      "righiLeduc": 4.73e-05,
      "magnetoresistance": 0.00134,
      "color": "#b07a96"
    },
    "Ge_n_1e15.json": {
      "name": "Ge n-type, 1e15 cm-3",
      "rho": 5323,
      "Cp": 310,
      "k": 58,
      "sigma": 62.175,
      "beta": 0.00553,
      "alpha": -0.00102,
      "alphaSlope": 2e-07,
      "hall": -0.006242,
      "nernst": 1.97e-05,
      "righiLeduc": -2.18e-06,
      "magnetoresistance": 0.0571,
      "color": "#9fc18e"
    },
    "Bi2Te3.json": {
      "name": "Bi2Te3 (p-type)",
      "rho": 7740,
      "Cp": 154.4,
      "k": 1.6,
      "sigma": 110000.0,
      "beta": 0,
      "alpha": 0.0002,
      "alphaSlope": 0,
      "hall": 3.121e-07,
      "nernst": 1.59e-06,
      "righiLeduc": 0.013,
      "magnetoresistance": 0.000307,
      "color": "#73d8d0"
    },
    "Bi2Te3_n_type.json": {
      "name": "Bi2Te3 n-type",
      "rho": 7740,
      "Cp": 154.4,
      "k": 1.6,
      "sigma": 110000.0,
      "beta": 0,
      "alpha": -0.0002,
      "alphaSlope": 0,
      "hall": -3.121e-07,
      "nernst": 1.59e-06,
      "righiLeduc": -0.013,
      "magnetoresistance": 0.000307,
      "color": "#ae92d9"
    },
    "Copper.json": {
      "name": "Copper",
      "rho": 8960,
      "Cp": 385,
      "k": 401,
      "sigma": 57609096.762832925,
      "beta": 0.003854929154470597,
      "alpha": 1.83e-06,
      "alphaSlope": 0,
      "hall": -5.17e-11,
      "nernst": 0,
      "righiLeduc": -0.002978,
      "magnetoresistance": 8.87e-06,
      "color": "#edaf6e"
    },
    "Alumina.json": {
      "name": "Alumina (Al2O3)",
      "rho": 3750,
      "Cp": 750,
      "k": 24,
      "sigma": 1e-12,
      "beta": 0,
      "alpha": 0,
      "alphaSlope": 0,
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0,
      "color": "#d9d4c7"
    },
    "Air.json": {
      "name": "Air (1 atm, still)",
      "rho": 1.1614,
      "Cp": 1007,
      "k": 0.0263,
      "sigma": 1e-14,
      "beta": 0,
      "alpha": 0,
      "alphaSlope": 0,
      "hall": 0,
      "nernst": 0,
      "righiLeduc": 0,
      "magnetoresistance": 0,
      "color": "#46535f"
    }
  }
};
