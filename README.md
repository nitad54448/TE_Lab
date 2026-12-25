# TE_Lab

TE_Lab solves coupled heat and charge transport in a rectangular block. You paint materials on a grid of Nx × Ny × Nz cells, place two electrodes, set the thermal condition of each face, and compute temperature T(x,y,z,t) and electric potential V(x,y,z,t) under DC, single-frequency AC or swept-frequency excitation. A static magnetic field of any direction adds the Hall, magnetoresistance, Nernst, Ettingshausen and Righi–Leduc effects (see *Magnetic field*). All computation runs locally in the browser, in a background worker.

TE_Lab extends TE_3D, which solves a planar model. The number of layers across the thickness, Nz, selects the calculation:

- **Nz = 1, one layer**: nothing varies across the thickness, and the results are those of TE_3D (see *One layer or a volume*).
- **Nz ≥ 2, a volume**: the fields are resolved across the thickness, and each layer has its own materials, contacts and boundary conditions.

## Running the application

The application folder contains:

- `index.html`: the application
- `assets/`: scripts, styles and `defaults.json`, the constants (see *Constants*)
- `lib/`: the material library (`index.json` and one JSON file per material)
- `kernel/`: the Rust source of the compiled solver kernel and its build script (see *Compiled kernel*); the page does not read this folder
- `tests/`: the Node regression suite, the browser suite and the frozen TE_3D results they compare with (see *Tests*)

Serve the folder with any static web server and open `index.html`, for example `python3 -m http.server 8000` in the folder, then `http://localhost:8000/`. No internet connection is needed.

Opening `index.html` directly from disk also works. Browsers do not let a page opened from disk read `lib/*.json`, so the material library is then read from `lib/catalog.js`, the offline copy that `python lib/build_catalog.py` writes next to `lib/index.json`: rebuild it after editing material files.

`index.html` loads its scripts and stylesheet with a version tag (`assets/core.js?v=5.1.1`), so a browser never combines a new page with cached old scripts. Raise the tag in `index.html` whenever you replace files in `assets/` or `lib/catalog.js`.

The interface has a dark and a light theme. It follows the system setting until you choose one with the header toggle, and remembers that choice.

The workflow rail on the left lists the five steps with their current settings, and keeps **Run simulation** in reach; a *Changes not applied* flag appears there while a mesh edit is pending. The status bar at the bottom stays visible on every tab and shows the run state, the last message, progress and elapsed time. The **Log** button in the status bar (or L) opens the session log and the project history. The log records what the application reported and decided, with level and time; the history records your parameter edits, example loads, mesh changes and run outcomes. Both are append-only, capped at 500 lines, and can be copied or exported as text. A **?** next to a label explains it in one sentence. Shortcuts: Alt+1…5 switch step, Ctrl+Enter runs, L toggles the log, T toggles the theme, ? lists them. The single-key shortcuts (L, T, ?) can be switched off in that list. The material grid and the result map also work from the keyboard: focus the grid and use the arrow keys to move the cell cursor, Space or Enter to paint, Shift with an arrow to paint while moving; on the result map the arrow keys move the probe. In a volume, Page Up and Page Down move the displayed section by one layer on both.

## Workflow

1. **Geometry** has two tabs. **Dimensions & mesh**: set the widths, the thickness and the element counts, then **Apply mesh**. **Material domain**: choose a material under **Paint material** and paint cells with it (see *Choosing the paint material*). The bars on the domain edges are the electrodes, labelled *source* and *sink*. The 3D view beside the tabs shows the whole block (see *Axes, faces and the 3D view*). In a volume, choose the section to paint above the grid (see *Working with a volume*).
2. **Boundaries** has three tabs. **Electrodes**: the excitation, the electrical control mode and the electrode positions. **Magnetic field**: the field and the voltage probes. **Thermal boundaries**: the thermal condition of each face. The 3D view stays beside them.
3. **Materials**: edit the properties of the model's materials (up to 12; the rail shows how many are painted in the block), add materials from the library or by hand, or import a material JSON file.
4. **Solver**: at the top, the method of the next run; periodic runs set the frequency, time steps per period and maximum cycles here. Below the line, the numerical model: its equations, assumptions and numerical methods.
5. **Run simulation**, then inspect **Results**.

### Axes, faces and the 3D view

Positions and directions are given along x, y and z, and the six faces of the block are named after their outward normals: **−X**, **+X**, **−Y**, **+Y**, **−Z** and **+Z**. In the 3D view +X points toward the user, +Y to the right and +Z up; the axes are right-handed. x and y run along the widths X and Y, and z across the thickness, so the sample lies flat.

| Face | Position | Face | Position |
|---|---|---|---|
| −X | x = 0 | +X | x = Lx |
| −Y | y = 0 | +Y | y = Ly |
| −Z | z = 0 | +Z | z = Lz |

The grid and the maps are flat drawings of the *xy* plane seen from +Z, with x to the right and y up. A volume adds the sections *xz* and *yz* (see *Working with a volume*).

The 3D view is on three tabs, which share one viewing direction:

- **Geometry**: the materials, the mesh, the electrodes and the voltage probes.
- **Boundaries**: also the name and the thermal condition of each face, following the inputs as you type.
- **Results**: the displayed field, on the colour scale of the map. Without a result, for example after a run that failed, there is no 3D view. The map and the 3D view stand side by side with the same size, or one above the other on a page up to 1180 px wide.

Drag the block to turn it, or focus it and use the arrow keys. **3D** or Home restores the first direction; **+X**, **+Y** and **+Z** look at the block from that side. In a volume the turquoise outline marks the displayed section, and **Cut at the section** removes the part of the block in front of it. Electrodes hidden by the block are dashed, and hidden probes are faint. The arrow B gives the direction of the magnetic field. A dimension smaller than 14 % of the longest is drawn at 14 %, with a note under the view. The view is not included in reports.

### Choosing the paint material

**Paint material** on the Geometry tab lists the materials of the model first, then every material of the library, grouped by kind.

- Choosing a library material does not change the model. It is added, with its own card on the Materials tab, when you first paint or fill with it. If the model already holds the same material unchanged, that one is used.
- A model holds at most 12 materials. When it is full, the library entries are greyed out until you remove a material on the Materials tab.
- The list below the grid shows the colour of each material of the model.

**Run simulation** and **Save project** also apply pending mesh changes. Remeshing resamples the material map: a new element takes the material at its centre. Where it covers more than one material of the old mesh, a layer can become thicker, thinner or disappear. The page counts these elements, before and after the mesh is applied; inspect the material regions then. Going from one layer to several repeats the layer; going back to one layer keeps the middle one. Invalid inputs are highlighted and listed above the tabs; Run and Save project stay disabled until they are corrected. Warnings that do not block a run, such as a periodic model without a thermal anchor, are listed in a separate box.

From the click on **Run simulation** until the results are drawn, the cursor shows Busy and the interface is locked, with **Stop** available by mouse or keyboard. Finishing, stopping or failing a run restores the normal cursor and controls. Leaving or closing the page terminates its calculation; returning to a restored page leaves it idle. Fixed-temperature inputs, including the extremes of an AC waveform, must stay within the application's 1–2000 K operating range.

The **Ge thin film · four-point resistivity** example uses the library's `Ge_p_reference.json` in a 4 mm square, 1 µm thick film at zero magnetic field. A 10 µA DC current flows between small contacts at the two ends of the −Y face; ideal voltage probes sample the two ends of the +Y face. Results and the PDF report show the probe voltage difference and four-terminal resistance R₄ = ΔV/I. For this symmetric square van der Pauw arrangement with small corner contacts, sheet resistance R□ ≈ (π/ln 2)|R₄| and resistivity ρ ≈ R□ × thickness. The library values predict approximately 119.9 Ω/sq and 1.199 × 10⁻⁴ Ω m. Contact size and mesh resolution introduce a small error; changing the shape or probe positions requires the appropriate geometry correction. The four lateral faces (±X, ±Y) are fixed at 300 K to minimize thermal offsets. See [NIST's van der Pauw measurement guide](https://www.nist.gov/pml/nanoscale-device-characterization-division/popular-links/hall-effect/hall-effect).

### Working with a volume

Set **Elements Z** (Nz) to 2 or more on the Geometry tab and apply the mesh. The controls that act only in a volume appear then; they are hidden with one layer, and keep their values.

- **Sections.** The grid and the maps show one layer of cells at a time. Choose the plane and move through the layers with the slider, or with Page Up and Page Down. The number above the slider handle is the layer shown, counted from 1:
  - *xy · seen from +Z*: x right, y up, the layers along z;
  - *xz · seen from −Y*: x right, z up, the layers along y;
  - *yz · seen from +X*: y right, z up, the layers along x.
- **Painting** acts on the displayed layer. With **Paint all layers** it paints the whole line of cells behind the one you click, which extrudes a drawing through the block. **Fill with paint material** fills the whole volume.
- **Electrodes** are rectangles on one face, given by two ranges in %, counted in the positive direction of the axis: along y and z on ±X, along x and z on ±Y, along x and y on ±Z. The labels name the axis of each range. On a section, an electrode seen from the side is drawn as a bar and one on the displayed face as an outline.
- **Thermal boundaries** apply to six faces. −Z and +Z accept a fixed temperature from Nz = 2 on.
- **Magnetic field and probes** have three components and three coordinates.
- **Results** show the section through the probe. Moving the section carries the probe with it, and choosing another plane keeps the probe. The colour scale spans the whole volume, so sections can be compared. Jz and qz join the field lists.

Start from the examples marked *3D*. To turn a planar model into a volume, raise Nz: with the same conditions on every layer the results do not change, and then differ as soon as a contact, a material or a face condition varies along z.

## Physical model

### Governing equations

T is absolute temperature (K), V electric potential (V), J current density and q total heat flux. Each material defines σ(T) and α(T), and a constant thermal conductivity k, density ρ and heat capacity Cp. The two constitutive laws below hold without a magnetic field. In a field they are replaced by the tensor laws of *Magnetic field*; ∇·J = 0, the energy equation and the boundary conditions are unchanged.

```
J = −σ(T) [∇V + α(T) ∇T]
∇·J = 0
q = α(T) T J − k ∇T
ρ Cp ∂T/∂t = −∇·q − J·∇V
```

Within a smooth homogeneous material without a field these equations give

```
ρ Cp ∂T/∂t = ∇·(k ∇T) + |J|²/σ − T (dα/dT) J·∇T
```

where the last two terms are Joule and Thomson heating. Π = αT is the Peltier coefficient; discontinuities in α at material interfaces produce Peltier transport through q. Joule, Peltier and Thomson effects are all contained in the total flux and must not be added a second time.

### Material laws

Properties are referenced to 300 K:

```
ρe(T) = [1 + β (T − 300)] / σ300      electrical resistivity
α(T)  = α300 + α′ (T − 300)          Seebeck coefficient
```

Density, heat capacity and thermal conductivity are constant. Materials are isotropic; a magnetic field adds the field-induced terms described in *Magnetic field*. σ, k, ρ and Cp must be strictly positive. In painted materials, this includes the values of a temperature law at 300 K and at the extreme prescribed temperatures of the model.

### Boundary and interface conditions

Electrical:

- The two electrodes are equipotential contacts on the surface of the block; the sink is grounded at 0 V. The rest of the surface is insulated (J·n = 0).
- The terminal voltage is U = V(source) − V(sink), and the terminal current I enters at the source and leaves at the sink. This is the passive sign convention: a resistor gives U = R·I, and the absorbed electrical power is U·I.
- **Total current**: I is prescribed (A). The terminal voltage adjusts to deliver it. Current density may vary across an electrode.
- **Terminal voltage**: U is prescribed (V).
- **Open circuit**: zero net terminal current.
- The external leads are ideal conductors with zero Seebeck coefficient. U is therefore measured against an α = 0 reference, and an electrode on thermoelectric material exchanges the contact Peltier heat α·T·I with its lead: heat is absorbed where positive current enters a material with α > 0 and released where it leaves. On a face with a flux or convection condition this heat stays in the domain.
- Electrode ranges are given in %, along +y on the −X and +X faces and along +x on the −Y and +Y faces. With one layer an electrode covers the whole thickness; in a volume a second range limits it (see *Working with a volume*), and it can also lie on the −Z or +Z face. A contact consists of the nodes inside its range. A node that lies outside by less than half the last typed digit still counts (0.005 % of the side with up to two decimals, 0.0005 % with three), so that a rounded value such as 33.33 % reaches the node it means. Of two ranges typed next to each other with two decimals (0 to 33.33 % and 33.34 to 100 %) only one takes a node between them. A zero at the end does not count: 33.330 % is read as 33.33 %. Type the position of a node halfway between two such values in full, for example 9.375 %. Each node also feeds half an element on either side, so the size of the contact changes with the mesh, by up to one element at each end. For a mesh study use element counts that keep both ends on nodes, and extrapolate. The report names the covered nodes where they differ from the range. Each electrode needs at least two boundary nodes, and the electrodes must not share a node. Each electrode must also touch conducting material: validation rejects an electrode whose neighbouring cells are all at least 10¹⁴ times less conductive than the best conductor in the model (for example an electrode placed on alumina or air next to copper), because such a current path cannot be resolved in double precision. Resistive contacts, such as a semiconductor next to copper, are fine.

Thermal, for each of the six faces (n is the outward normal):

- **Temperature**: T is prescribed (K).
- **Outward total flux**: q·n is prescribed (W/m², positive outward, including Peltier transport). Zero flux is adiabatic.
- **Convection**: q·n = h (T − Tambient); the entered value is the ambient temperature (K). A face with h = 0 is inactive.
- With one layer, flux and convection on the −Z and +Z faces act on the layer as a whole: each cell receives the flux over its area Δx × Δy. A fixed temperature there would fix the whole plate, so it needs Nz ≥ 2. Leave both faces at zero flux, the default, to reproduce TE_3D, which has no such faces.

Fixed-temperature faces that meet along an edge of the block must have identical waveforms. A steady problem needs a thermal anchor: a face at a fixed temperature, or convection with h > 0. A periodic run without one is allowed, but nothing then fixes the mean temperature: any net heating (Joule heat, a DC heat flux) makes it drift every cycle, so no periodic state is reached. A run is still accepted where the drift per cycle is below the temperature tolerance, which is at most a thousandth of the temperature swing: for example when Peltier heat makes the swing and the Joule heat of a cycle is far smaller. Its harmonics are right, but its mean temperature is only the one reached so far, and the page says so. A model that only Joule heat drives never gets there without an anchor, however small the current: the drift of a cycle is as large as the swing. The application warns before every run without an anchor, and an unconverged result names the missing anchor instead of suggesting more cycles.

Interfaces are ideal: T, V, normal J and normal total q are continuous, with no contact resistance. Peltier coupling changes the conductive-flux balance at an interface, qcond(+) − qcond(−) = −Jn T (α(+) − α(−)), where (+) is the side of the interface that its normal n points to; T stays continuous while its slope changes.

### Excitation and harmonics

Every electrical and thermal input has the form `b + A cos(2πft + φ)`: DC bias b, AC peak A and phase φ in degrees. One frequency f applies to all inputs.

- **DC · constant electrical drive** solves the stationary problem (∂T/∂t = 0) using only the DC biases. It disables the electrical AC peak and phase but keeps their values for when AC is selected again. The model also keeps the frequency, time steps per period and maximum cycles; these inactive fields never block a DC run.
- **AC · single frequency** integrates in time until the solution is periodic.
- **AC · multifrequency sweep** repeats the periodic solution over a list of frequencies (see *Frequency sweeps and Bode analysis*).
- A nonzero thermal AC peak selects the periodic solver even with DC electrical drive.
- In periodic runs, prescribed and ambient temperatures must stay above 0 K for the whole cycle (DC > |AC peak|).

The nonlinear time-domain solution is described by peak phasors (not RMS) of the last complete cycle:

```
u(t) = U0 + Re[ Σ Un exp(i n ω t) ],   n = 1, 2, 3
```

U0 is the signed DC mean. Re and Im are the signed components of Un; Im multiplies −sin(nωt). Instantaneous fields use the stored time samples, which contain all resolved harmonics, not only DC to 3ω.

### One layer or a volume

| | Nz = 1 | Nz ≥ 2 |
|---|---|---|
| Nodes | (Nx + 1)(Ny + 1), one plane at mid-thickness | (Nx + 1)(Ny + 1)(Nz + 1) |
| Fields | T, V, Jx, Jy, qx, qy; uniform along z | also Jz, qz |
| Materials | one map | one map per layer |
| Electrodes | on the −X, +X, −Y and +Y faces, over the whole thickness | rectangles on any of the six faces |
| −Z and +Z faces | flux or convection on the layer as a whole | flux, convection or temperature |
| Magnetic field | Bz | Bx, By and Bz |

With one layer the thickness only converts current density to amperes and heat flux to watts. The model and its discretization are those of TE_3D v3.11.6. The solvers and the starting values differ, so the results agree within the tolerances of the iterations of TE_3D: 5·10⁻⁹ relative for steady temperatures, voltages and J, 10⁻⁸ for harmonics and 5·10⁻⁷ for q. The regression suite checks nine frozen TE_3D results.

A volume whose materials, contacts and conditions are uniform along z gives the planar result for any Nz, to the tolerance of the linear solvers. Results differ from the planar model only where something varies along z: a contact that does not cover the thickness, layers of different materials, heat exchange through the −Z or +Z face, or an in-plane magnetic field.

Ly × Lz is the cross-section of a 1D reduction. For the transverse-uniform 1D limit along x, set Ny = Nz = 1, use full electrodes on the −X and +X faces and zero flux on the others.

Not modelled: contact resistance, electrical capacitance or inductance, radiation, convection inside the domain, and anisotropic properties other than those created by the magnetic field; *Assumptions* under *Limits* has the complete list. The domain is a rectangular block with a uniform mesh; other shapes are built by painting air or another insulator.

## Magnetic field

A static, uniform magnetic field B = (Bx, By, Bz) acts on the block. With one layer only Bz, across the thickness, can act; a volume accepts any direction. With B = 0 the equations and the numerics are exactly those without magnetic coefficients.

### Field and sign conventions

- The components are given in tesla on the Boundaries tab, and |B| may be at most 10 T. Rounded components may exceed this by 0.01 %: 7.0711 T along both x and z is accepted. Positive components point along +X, +Y and +Z. On the *xy* map, seen from +Z, positive Bz points out of the screen.
- In-plane components push carriers across the thickness, which one layer cannot represent: Bx and By need Nz ≥ 2. For a thin sample tilted by θ in a field |B|, either enter Bz = |B|·cos θ with one layer, or resolve the thickness and enter the components.
- The field is uniform and static; induction (∂B/∂t) is not modelled. The drive can still be AC, as in lock-in Hall measurements.

### Constitutive laws

Below, B in a vector or scalar product is the field vector, B² = |B|², and b = B/|B| is its direction:

    E = ρ[J + m(B²·J − (B·J)B)] + R_H·B × J + α·∇T + N·B × ∇T
    q = T·(α·J + N·B × J) − κ·(∇T − S·B × ∇T)

These laws replace J = −σ(∇V + α∇T) and q = αTJ − k∇T. Charge conservation ∇·J = 0 and the energy equation ρCp ∂T/∂t = −∇·q − J·∇V hold unchanged. The magnetoresistance acts on the current across the field, not on the current along it. Solved for the current, with E = −∇V, ρ′ = ρₑ(T)(1 + m·B²) and h = R_H·|B|:

    J = σ̂ (E − α∇T − N·B × ∇T)
    σ̂·v = σ_L·[v − (b·v)b] + (b·v)b/ρₑ − σ_H·b × v,   σ_L = ρ′/(ρ′² + h²),   σ_H = h/(ρ′² + h²)

Within a smooth homogeneous material the energy equation becomes, with J⊥ the current density across the field,

    ρCp ∂T/∂t = ∇·(κ∇T) + ρₑ(|J|² + m·B²|J⊥|²) − T(dα/dT) J·∇T + 2N·B·(∇T × J) + N·T·B·(∇ × J)

The Hall term does no work (J·(B × J) = 0), and the Righi–Leduc term only redistributes heat. The last two terms are the reversible bulk heat of the Nernst–Ettingshausen pair, the field's counterpart of Thomson heat. With one layer and B along z, B × v is Bz times the rotation of v by +90° in the plane, and these laws are those of TE_3D.

Each material has four magnetic coefficients, constant and 0 by default:

| Coefficient | Unit | Defined by |
|---|---|---|
| Hall R_H | m³/C | E_y = R_H·Bz·J_x in a long bar; R_H = 1/(nq), negative for electrons |
| Magnetoresistance m | 1/T² | ρ_xx = ρ·(1 + m·B²) for current across the field; 1 + m·B² must stay positive |
| Nernst N | V/(K·T) | E_y = N·B·∂T/∂x without current |
| Righi–Leduc S | 1/T | ∂T/∂y = S·B·∂T/∂x without current or transverse heat flow |

The Peltier heat T·(α·J + N·B × J) follows from Onsager reciprocity, so the Ettingshausen effect needs no coefficient of its own: ∂T/∂y = P·B·J_x with P = T·N/κ (Bridgman relation). The Hall term does no work, and the energy balance closes exactly as without a field. Material files may carry the optional keys `hall`, `nernst`, `righiLeduc` and `magnetoresistance` in SI units.

**Second-law limit.** With this Peltier tensor, the entropy production is

    T·ṡ = ρₑ(|J|² + m·B²|J⊥|²) + 2·N·J·(B × ∇T) + κ|∇T|²/T

The Seebeck terms cancel and the Hall term does no work; the Nernst–Ettingshausen pair leaves a cross term, because the Nernst-driven current carries heat up the gradient. The production stays nonnegative for every J and ∇T only while the Ettingshausen figure of merit stays below 1:

    Z_E·T = N²B²T/(ρ′κ) = σ′N²B²T/κ < 1,   σ′ = 1/ρ′

This is the exact condition for any Seebeck and Hall coefficient; the magnetoresistance enters through ρ′. At or above 1 no stable state exists. Validation rejects a painted material that reaches the limit at 300 K or at a prescribed extreme temperature. A run whose heating takes a material past it is rejected, converged or not, with a message that names the material, the temperature and Z_E·T. No library material comes near it: at 10 T and 300 K the largest value is 0.009, for bismuth. The magnetoresistance in ρ′ makes Z_E·T level off at N²T/(ρₑκm) as the field grows; with m = 0 it would reach 0.1 in bismuth at 10 T, and the limit at 1/(N√(σT/κ)) = 32 T.

### What drives each effect

Each effect needs a driver with a part across the field, and appears only if the material's coefficient is not zero:

| Effect | Driver | Response |
|---|---|---|
| Hall (R_H) | current | electric field across the current |
| Magnetoresistance (m) | current | higher resistance along the current |
| Ettingshausen (from N) | current | temperature gradient across the current |
| Nernst (N) | temperature gradient | electric field across the gradient |
| Righi–Leduc (S) | temperature gradient | temperature gradient across the gradient |

- **No pre-existing gradient is needed** for Hall, magnetoresistance or Ettingshausen: a current is enough. The Ettingshausen gradient builds up by itself where heat cannot leave sideways, for example at insulated long edges.
- **The driver can point in any direction.** The materials are isotropic, so the response always lies along B × (driver), with its sign set by the coefficient. With B along z, a current or gradient along x gives a response along y, and one along y gives a response along x. With B along y, a current along x gives a Hall field along z, across the thickness. A driver parallel to the field gives no response. Rotating a setup together with its field rotates the solution. In a real sample the orientation matters only through the contacts and surfaces you place.
- **The effects feed each other.** An Ettingshausen gradient drives Nernst and Righi–Leduc responses, and a Joule-heating gradient in a current-carrying bar drives a Nernst field. All of these couplings are solved together.
- **Weak fields only.** R_H, N and S are the first-order terms of an expansion in the Hall angle μ_H·B = σ|R_H|·B, and m·B² is a second-order term. Other terms of second order, such as the field dependence of α, κ and of the coefficients themselves, are not modelled, and m·B² grows without the saturation of a real material. The application warns, without blocking the run, when a painted material has σ|R_H·B| above 0.3 or m·B² above 0.1. It takes σ(T) at the temperatures of the fixed faces; without a fixed face at the ambient temperatures of the convection, and without both at 300 K. The warning stored with a result uses the computed temperatures of the material instead. At 1 T and 300 K that is the case for bismuth and for lightly doped n-type Ge, at 200 K also for lightly doped p-type Ge and n-type Si; replace the constant coefficients with values measured at the field you use. The magnetic coefficients also do not follow σ(T): constant R_H is right for an extrinsic semiconductor, whose carrier density is fixed, but N, S and m scale with the mobility. In the lightly doped Si and Ge presets (β = 0.0055 to 0.008 K⁻¹) a 50 K rise lowers the mobility by 22 to 29 %, and m by 39 to 49 %. The lightly doped Ge presets are extrinsic only up to about 320 K (p-type) and 340 K (n-type); above that R_H falls too, see *Material library*.
- **To observe them:**
  - a voltage across the driver: place the Hall probes P+ and P− on either side of the current or gradient;
  - a temperature difference across it: use insulated edges and read the temperature map or the probe;
  - Nernst and Righi–Leduc alone: run in open circuit with a temperature difference between two faces.

### Hall voltage

- Two point probes, P+ and P−, are placed on the Boundaries tab in % of the block along x, y and, in a volume, z, and drawn on the maps (in a volume, on the sections that contain them). They must snap to different nodes. The Hall voltage is V_H = V(P+) − V(P−).
- The default probes, P+ at the middle of the −Y face and P− at the middle of the +Y face, give V_H = R_H·I·B/t for current along +x in a long bar, t being the thickness, with the field along z. For a field along y in a volume, put P+ on the +Z face and P− on the −Z face: V_H = R_H·I·By/Ly. Holes (R_H > 0) give a positive V_H.
- V_H is reported only when the field acts: B ≠ 0 and a painted material has a Hall, Nernst or Righi–Leduc coefficient. Otherwise V(P+) − V(P−) is just the potential difference between two points (for example across a floating insulator), and the results show — with the reason.
- The results show V_H (the DC value, or the 1ω amplitude and phase) with R_xy = V_H/I (DC, or the complex 1ω ratio as magnitude and phase); R_xy needs a terminal current, so it is absent in open circuit. Reports list the field, the probes and the magnetic coefficients, mark the probes on every map, and give V_H and R_xy (DC, or the DC–3ω harmonics and waveform of V_H). `terminal.csv` has a `hall_voltage_V` column with V(P+) − V(P−) in every case, and the Bode plots offer the Hall voltage as a quantity when the field acts.

### Numerics

Each link keeps its own longitudinal field and takes the transverse fields from the cell averages of the links of the other directions. For a link a→b of length L and area share A along direction d, with e = [V_a − V_b − α_mean(T_b − T_a)]/L, ē the cell average of e over the links of each direction, G the cell-average temperature gradient and F = −N·B × G:

    I_ab = A [σ̂_dd (e + F_d) + Σ_k≠d σ̂_dk (ē_k + F_k)]
    Q_ab = α_mean (T_a + T_b) I_ab / 2 − κ_mean A [(T_b − T_a)/L − S·(B × G)_d] + A·T_mid·N·(B × J̄)_d

J̄ is the cell-average current density, T_mid = (T_a + T_b)/2, and σ̂ uses the link-mean ρₑ. Electrical work I_ab(V_a − V_b) is shared between the two nodes, as without a field, so the energy balance closes exactly. The terminal current keeps the reciprocity formula I = Σ I_k·Δu_k, which holds for any current field that satisfies Kirchhoff's law.

**Linear solvers in a field.** The electrical system becomes non-symmetric (and the thermal one with Righi–Leduc or Nernst), so conjugate gradients no longer apply.

- *Banded LU*: Gaussian elimination with partial pivoting of the system scaled to a unit diagonal, for small meshes. Nodes are numbered along the shortest mesh directions first, which keeps the bandwidth small, and each solve is exact at any Hall angle.
- *Multigrid-BiCGStab*: BiCGStab preconditioned by one multigrid cycle (see *Linear systems*), for meshes where the banded factorization would cost more than 2·10⁷ units (nodes × bandwidth²), in practice above roughly 1000 nodes for a cube and 4500 nodes for a square with one layer. A strong field lowers the conductivity across it, and the coarse levels follow this anisotropy. At Hall angles of about 10 and more multigrid still converges slowly or stalls. An electrical solve that needs more than 40 iterations is then repeated once with more parts held as conductors (see *Correction of the potential*); after that, and for the temperature, an incomplete LU factorization takes over as the preconditioner for the rest of the run. Both preconditioners agree with the banded LU within 10⁻⁶ relative in the regression suite, at Hall angles up to 30.

The report names the solver used. A factorization is reused while the resistivities are unchanged, which for β = 0 means the whole run.

**Ettingshausen transport** enters the heat balance like Peltier transport. Each Ettingshausen link flow carries heat from node to node like a convection term: its exact linearization at the current J goes into the thermal matrix, and the converged state is unchanged. A Nernst coefficient also closes a loop between the two solves: the Nernst field redistributes the current, which changes the Ettingshausen heat. Picard iteration alone reduces that mode only by a factor of about Z_E·T per iteration (0.8 for an Ettingshausen coupling as strong as the Peltier coupling of Bi₂Te₃). Mixing over the last iterations removes it (see *Nonlinear coupling*): a cooler of that strength takes 20 iterations instead of 107 at 0.5 A, and 51 instead of 396 at 1.6 A, where its hot side, at 372.5 K, is close to the second-law limit (375 K).

Periodic runs with one layer take about as long in a field as without one when only the Hall effect acts and β = 0, and two to three times longer with every magnetic effect and a temperature-dependent resistivity. Volumes take longer in a field: steady ones about three times, periodic ones about seven times (see *Limits*).

### Validation

| Check | Result |
|---|---|
| Long Hall bar, V_H = R_H·I·B/t | exact |
| van der Pauw, ΔV = R_H·I·B/t for any sample shape, with 5 % corner contacts | 0.4 % (the theorem assumes point contacts) |
| Nernst, Ettingshausen (Bridgman) and Righi–Leduc transverse responses | ≤ 0.001 % |
| AC Hall voltage, amplitude and phase | exact |
| Hall voltage at a Hall angle μB = 7 (a test of the solver; constant coefficients do not describe a real material at this angle) | 10⁻⁵ relative |
| Two-terminal resistance R(+B) = R(−B) (Onsager) | 8·10⁻¹⁵ relative |
| Energy balance with every effect at once | 5·10⁻¹³ W of 10⁻⁴ W |
| One layer against TE_3D v3.11.6: steady T, V and J | 5·10⁻⁹ relative |
| One layer against TE_3D v3.11.6: harmonics, q | 10⁻⁸, 5·10⁻⁷ relative |
| Volume, B = (2, 0.8, 1.5) T: Hall fields E_y = R_H·Bz·J_x and E_z = −R_H·By·J_x | 3·10⁻⁵ relative |
| Volume, magnetoresistance: none for B along the current, 1 + m·B² across it | exact |
| Volume and field rotated together by 90° about x | 2·10⁻⁹ K, 2·10⁻¹⁰ of the voltage |

## Numerical method

Current-driven electrodes must share a conducting path at the application's double-precision contrast limit (about 1E14). Connectivity follows the solver's nodal links, including shared corner nodes and equipotential contacts. Current and open-circuit solves also check the temperature-dependent link conductivities before solving. If only numerically unresolved leakage connects the contacts, the calculation stops with an explanation; it never substitutes zero for an unresolved terminal voltage. Uniform low conductivity is allowed. Voltage control does not infer voltage from leakage and keeps its prescribed voltage; the application then warns that the computed current is only the leakage through the insulating material.

Very large ratios of conductivity limit the current-density map where Seebeck voltages act. In a good conductor in series with a poor one, the Seebeck voltage of the good conductor drives link currents that cancel except for the far smaller total current, and their rounding remains. The map and the probe reading of J then have a relative error that depends on the mesh, of up to about 3·10⁻¹³ times the ratio of the conductivities, times the ratio of that Seebeck voltage to the terminal voltage: about 10 % in Bi₂Te₃ with a difference of 20 K, at 10 mV and a ratio of 10¹². Without a temperature difference in the good conductor the map is right at any ratio. The terminal values and the potentials stay right, with and without a magnetic field. This includes the potentials inside the poor material and in a conductor that is insulated from both contacts, such as a copper pad on alumina (ratio 6·10¹⁹). BiCGStab, which larger models in a field use, does not converge for some irregular arrangements of good and poor conductors with ratios above about 10⁴; the calculation then stops with a message.

**Discretization.** Conservative, grid-aligned nodal control volumes on a uniform mesh.

- *One layer*: Nx × Ny rectangular cells with (Nx + 1)(Ny + 1) nodes. Each cell has four nodes and contributes four links, two per direction, each with half of the cell's cross-section.
- *Volume*: Nx × Ny × Nz box-shaped cells with (Nx + 1)(Ny + 1)(Nz + 1) nodes. Each cell has eight nodes and contributes twelve links, four per direction, each with a quarter of the cross-section.

For a link a→b of length L and area share A:

```
g   = A / [L · mean(ρe(Ta), ρe(Tb))]
Iab = g [Va − Vb − αmean (Tb − Ta)]
Qab = αmean (Ta + Tb) Iab / 2 − kmean A (Tb − Ta) / L
```

Electrical work Iab(Va − Vb) is shared equally between the two nodes. Each cell's heat capacity is split equally among its nodes.

Check in three dimensions: a cube of side a with all six faces at one temperature and uniform Joule heat q has ΔT = 0.05621·q·a²/k at its center. The computed value is 1.0 % low with 12 cells per side and 0.26 % low with 24, and extrapolates to the exact value within 4·10⁻⁵: the scheme is second-order accurate.

**Electrical problem.** The potential is the superposition of a solution with both electrodes at 0 V (Seebeck sources only) and a unit solution with the source at 1 V and the sink at 0 V. Terminal currents follow from reciprocity over the whole domain, I = Σ I_ab·(u_a − u_b) over all links with u the unit solution. This is exact for any link currents that satisfy Kirchhoff's law, including the non-symmetric ones in a field, and stays accurate where highly conductive contacts meet resistive regions.

**Linear systems.** The symmetric systems use matrix-free conjugate gradients, with a tolerance relative in the Jacobi-weighted residual norm. The potential is solved to 2·10⁻¹², warm-started from the previous solution. The heat equation is solved for the change of the temperature, to 10⁻⁶ of the heat balance that is still open: solved for the temperature itself, about 300 K, a large heat capacity against the time step, or the conductance across a layer below about 1 µm, would hide the heat flows. The iteration limit grows with the mesh (four iterations per unknown, at least 4000), because a strip of N cells between its electrodes needs at least N iterations. In a field, the non-symmetric systems use banded LU or multigrid-BiCGStab (see *Magnetic field*).

The preconditioner is Jacobi's (the matrix diagonal) for the first 100 iterations, which is enough for small meshes and for the time steps of periodic runs. If the solve has not converged by then, one *multigrid* cycle per iteration replaces it. The first solve of a mesh with more than 5000 unknowns uses multigrid at once. So does every system in which the couplings of a node exceed the smallest conductance, and the ties of that node to fixed values and stored heat, by more than 10⁶: the potential of a conductor enclosed by far poorer ones hardly shows in the weighted residual, and Jacobi alone stopped at a wrong one.

The multigrid cycle:

- The mesh is coarsened by a factor of two, repeatedly, along the directions of strong coupling only. A thin film is thus first coarsened through its thickness.
- Interpolation weights come from the matrix, so that the flow stays continuous across a jump of conductivity. A node whose couplings are only the rounding of far larger numbers takes the value of one neighbour, the one that conducts worst. The coarse matrices are Galerkin products, smoothing is one Gauss–Seidel sweep in each direction, and the coarsest system (at most 200 unknowns) is solved directly; an unknown whose pivot there is only rounding gets no correction.
- The number of iterations hardly depends on the mesh: typically 10 to 20, against 250 to more than 8000 with Jacobi on the systems it was developed on. Isolated cells of very different conductivity, and metal layers between insulating ones, need more. If multigrid does not converge in 200 iterations (2000 where the couplings differ by more than 10⁶, as above), Jacobi finishes the solve.
- A solve ends only when its last cycle, which is about the error that remains, changes no value by more than 10⁻⁹ of the largest one (10⁻⁶ where it computes only a change, as in a time step or a correction). The residual does not show an error inside poor material, for example one that the starting values keep after a change of temperature.
- A hierarchy is reused while the conductances have changed by less than 30 % relative to each other.
- Flows are computed from differences, g·(x_a − x_b), and each pass starts from the true residual. In a 1 µm film resolved through its thickness, the cancellation in the usual product D·x − Σ g·x leaves noise of 10⁻⁶ K, and the nonlinear iteration then failed.

**Correction of the potential.** Every solver leaves some current open at the nodes, and a small open current can hide a large error. Across a thin layer, the rounding of the potential alone gives currents that are not small against those along the layer. And a conductor enclosed by poorly conducting material can be far from its true potential with hardly any current left open. The potential and the link currents are therefore corrected by further solves for the open currents, until two conditions hold: the open currents are below 2·10⁻¹² of the link currents (10⁻⁹ in the cycles of a periodic run, except with the banded LU), and the estimated error of the potential is below 10⁻⁸ of its largest value (10⁻¹⁰ with BiCGStab, whose noise would otherwise hold up the nonlinear iteration at strong heating). The estimate starts from the potential that the open currents mean at a single node. Whole regions can be off by more, and a correction shows by how much: the estimate is multiplied by the largest ratio of what a correction has changed to the value from which it started. A correction that leaves more than 30 % of the open currents that it was to remove shows nothing about the error. After such a one, before the first one, and when the extra solves below have been repeated, a solution is judged with ten times the largest such ratio of the earlier solves, or with ten times the ratio by which a part of the model conducts better inside than to its surroundings, if that is larger. When further solves bring no gain, the best solution found counts; one that the next correction has changed is off by at least that change. If its estimate or its open currents are still above 10⁻⁴, the calculation stops with a message.

An *enclosed conductor* is a group of nodes without a contact in which one link conducts more than 10⁸ times better than all links around the group together, in material that conducts more than 10⁴ times better than the material around it. It can contain others; for a group around an enclosed conductor the second condition is enough. In a film much thinner than its elements are wide, the insulator above and below a pad belongs to the conductor of the pad. The solvers do not find the potential of such a conductor. One of its nodes is therefore held in every solve, and one more solve for each conductor gives the change of all potentials when the conductor moves by 1 V as a whole. A small system of equations then gives the potentials at which no net current enters any of the conductors. When the conductances change with the temperature, these extra solves are repeated only if a correction that uses the old ones lowers the error by less than ten times, and the conductors are searched again when a conductivity has changed by a factor of ten since the last search. Many small parts that conduct well can be too much for BiCGStab. When one of its solves fails, a ratio of 10³ is enough in both conditions for the rest of the run.

The time grows with the number of enclosed conductors: 213 copper grains in an oxide take about 0.9 s on 3721 nodes, and 182 grains 2.6 s on 11 439 nodes (8 s in a magnetic field). With an insulator that has 10⁻⁷ of the conductivity of the grains no conductor needs these solves (0.1 s and 0.2 s); in this example its leakage changed the current by 0.01 to 0.02 %.

**Compiled kernel.** The conjugate gradients with multigrid and the banded LU exist twice: in JavaScript (`assets/core.js`) and as WebAssembly compiled from `kernel/kernel.rs`, which does the same operations two to four times faster. The browser loads the compiled form as a script, `assets/kernel.js`, so it also works when `index.html` is opened from disk, and nothing needs to be installed. Where it cannot run (a browser without WebAssembly SIMD, or not enough memory), the JavaScript form does the work. Both stop at the same tolerances; their results agree within 10⁻⁹ relative in the regression suite.

Only an edit of `kernel/kernel.rs` needs a rebuild, with Rust and its WebAssembly target (`rustup target add wasm32-unknown-unknown`): run `python kernel/build.py`, then raise the version tag in `index.html`. The regression suite fails if `assets/kernel.js` does not belong to the present source.

**Nonlinear coupling.** The electrical and thermal problems are coupled by Picard iteration: the electrical solution at the present temperatures gives the heat sources, and these give the next temperatures. The Peltier and Thomson heat of each node has the exact form −T·c, with c computed from the link currents. Where c > 0 (Peltier cooling) this term is treated implicitly on the matrix diagonal: the matrix stays symmetric positive definite, the converged solution is unchanged, and the iteration does not oscillate at high current as it would with a lagged cooling term.

Some couplings would still settle slowly or not at all: a current that the Seebeck voltage drives (prescribed voltage, short circuit, a current circulating between p- and n-type parts), which follows the temperature with a lag, where ZT exceeds about 1; the Peltier heat of a block that only weak convection cools; and in a field the Ettingshausen heat. The next temperatures are therefore a mixture of the last six iterations, the one that leaves the smallest change (Anderson mixing). Where it would leave the operating range or that of a material law, the plain step replaces it. The thermoelectric module example converges in at most 7 iterations up to 30 A, and the contact pad in 8 instead of 34.

A step is accepted when the temperature update is ≤ 2·10⁻⁹ K (less in a periodic run with a small signal, see *Periodic convergence*) and the normalized heat-balance residual is ≤ 1. If the update has converged but the heat balance has not, the next thermal solve uses a 100× tighter tolerance, down to 2·10⁻¹⁴, which stays above the rounding level. The test also allows for the rounding of the temperature, which leaves a heat flow in the balance of a node: 10⁻¹⁵ × temperature × (the sum of its thermal conductances and, in a time step, heat capacity / time step). In layers of 0.1 µm and less this flow can exceed the others.

**Stable steady states.** Where warming adds more heat than it takes away, a steady state is unstable: its heat balance is exact, but the least change of a temperature grows, and no block stays in it. This happens in thermal runaway (a resistivity that falls with temperature under a fixed voltage, or rises with it under a fixed current), in a wide plate where a hot channel takes over the current, and where the Peltier heat outweighs conduction and cooling. A steady run returns only states that it finds stable:

- The mixing uses only differences between iterations that shrink by themselves. The heat that each node gains in a state shows this: along such a difference it falls where the temperature rises.
- The start, 300 K, is uneven by 10⁻⁷. A perfectly even or symmetric block would stay so in the calculation even where the least unevenness grows.
- When the iteration finds no state, the block is followed in time, in steps that change no temperature by much more than a quarter, and the iteration starts again whenever the changes have slowed down to half their rate. On its way the iteration can leave the range of a material law although the state lies inside.

If that finds no state either, the run stops with a message that names the temperatures reached in time. *No steady state found*: they still change, and the message gives the rate. *No stable steady state found*: the block comes to rest, but the calculation does not settle there, in most cases because the state is unstable.

Check against exact solutions: a bar with constant properties at ZT 1 and 3, cooled only by convection at its two ends with h from 1 to 100 W/(m²·K), under a given current or voltage, with one and two layers. All 96 states up to 75 % of the largest current that has a steady state are found, within 2·10⁻⁸ K; beyond that current the run stops with the message. Of 1891 random models with strong heating, which were also followed in time for comparison, 1666 have a stable state. The run found all but one of them, 0.05 K below the temperature at which a linear resistivity law reaches zero, and returned no unstable state.

**Time integration.** BDF2 after one backward-Euler startup step, with 64 to 1024 steps per period. With N steps per period, BDF2 shifts the effective frequency of harmonic n by about (2πn/N)²/3: 0.3 % at 1ω and 3 % at 3ω with 64 steps, 0.02 % and 0.2 % with 256. Use at least 256 steps for 3ω results. The mesh must resolve the thermal wave as well: heat of frequency f reaches a depth d = √(k/(πfρCp)), 0.65 mm in Bi₂Te₃ and 6.1 mm in copper at 1 Hz, ten times less at 100 Hz. At a face with an AC heat flow, 4 cells per d give the temperature within 0.1 % and 1° in phase, 2 cells within 0.5 % and 4°, 1 cell is 5 % low and 13° late; for harmonic n, d is √n times smaller. The nonlinear iteration of a step starts from a prediction: the temperature at the same instant of the previous cycle, plus the change since then, extrapolated from the last steps. The prediction saves iterations; the acceptance tests do not depend on it.

**Periodic convergence.** A run converges, at the earliest in its third cycle, when the combined error is ≤ 1. The combined error is the largest of:

- the change of the temperature history between successive cycles, relative to 2·10⁻⁷ K + 10⁻¹⁰·|T| or to 10⁻³ of the largest temperature swing at a node, whichever is smaller;
- with a thermal anchor, the estimated distance to the periodic state (see *Cycle extrapolation*), relative to 10⁻³ of the span of all temperatures, those of the convection included;
- the change of the terminal DC to 3ω phasors, relative to an absolute tolerance plus 10⁻⁶·|U|. For the current the absolute tolerance is 10⁻¹⁰ A. For the voltage it is αmax·2·10⁻⁷ K, at least 10⁻¹² V, where αmax is the largest Seebeck coefficient of the model (4·10⁻¹¹ V for Bi₂Te₃): a temperature change at the temperature tolerance moves the terminal voltage by about that much. The value used is reported with the diagnostics;
- the normalized heat-balance residual.

No temperature tolerance goes below 2·10⁻¹⁴ of the temperature, about 6·10⁻¹² K at 300 K, which is the rounding of a solution. When the swing is small, the time steps and the electrical solutions are solved more exactly as well: a step to 2·10⁻⁴ of the swing instead of 2·10⁻⁹ K. The two shares of 10⁻³ matter at high frequencies and small currents: there a cycle changes the mean temperature by less than any fixed tolerance, and a run that is judged by such a tolerance alone stops long before the mean temperature is reached. In 52 runs of a Joule-heated bar from 1 Hz to 10¹² Hz and from 10 µA to 10 mA, the mean temperature rise was within 3·10⁻⁶ of the exact one, after 3 to 5 cycles. In 160 runs with a small AC signal on a DC bias, of one layer and of volumes, with and without a field, the 1ω temperature was within 10⁻⁴ of the scaled response to a large signal for every swing above 6·10⁻⁹ K, after at most 6 cycles. When the swing itself is below that, its rounding is no longer small, and a warning gives the size of the error.

**Cycle energy balance.** In a periodic state the stored heat returns to its starting value, so over one cycle the mean heat leaving through the boundaries equals the mean absorbed power U·I. The diagnostics and the report give their difference, the mean rate of heat storage over the saved cycle, with the mean power for scale. It is an independent check, not an acceptance test: it is small for a converged run (below 10⁻⁸ of the mean power for the thermoelectric leg at 1 A AC, 2 Hz) and equals minus the mean power when no thermal anchor removes the Joule heat.

Otherwise the run ends at the maximum cycle count (3 to 1000) as unconverged: its last cycle is shown, labelled UNCONVERGED and provisional, and can be inspected and exported like any result. The status line suggests more cycles or finer time steps; for a model without a thermal anchor, or without a stable steady state under its mean heat, it names that instead, since more cycles cannot help there.

**Start of a periodic run.** With a thermal anchor a run starts from the steady state under the mean heat of a cycle: the DC parts of all inputs, and the mean Joule heat of the AC current. The periodic state lies near it, so most of the slow way there need not be computed. Where no stable steady state is found, the run starts at 300 K and its result carries a warning: the periodic state can then be one in which no block stays, because the least change of the temperatures grows from cycle to cycle. Without a thermal anchor there is no steady state, and the run starts at 300 K.

**Cycle extrapolation.** The slowest thermal modes can need hundreds of cycles to settle. Two methods shorten this, by moving the state at the start of the next cycle:

- *With a thermal anchor* (a fixed temperature, or convection): the heat stored over a cycle is exactly the imbalance of the cycle-averaged heat equation. One steady solve with this heat as the source therefore estimates the distance to the periodic state, for all slow modes at once. What the estimate leaves (temperature-dependent properties, modes of intermediate speed) is removed by mixing over the last six cycles, as in *Nonlinear coupling* and only along changes that shrink by themselves. No jump is made where the transient is fast anyway, or where only the noise of the solvers is left.
- *Without a thermal anchor*: when three successive cycle starts show drifts d(k) ≈ λ·d(k−1) with 0 < λ < 0.995 and nearly the same direction (cosine > 0.999), the cycle start moves to the limit, by d·λ/(1 − λ). With a net heat input there is no periodic state: the drift does not decay, and no jump is made.

A jump changes only a starting state. Convergence is still tested on two unextrapolated cycles with unchanged tolerances, the last two cycles of the budget are never extrapolated, and a jump that would leave the operating range or the validity of a material law is skipped. In the RC example, 30 Hz converges in 5 cycles and 300 Hz in 6; from 300 K and without extrapolation they need 75 and 586 cycles. In 96 random periodic models (0.01 to 300 Hz, DC bias, convection, temperature-dependent properties) every run converged within 9 cycles, and the terminal voltages were within 3·10⁻¹⁰ relative of runs with 50 times tighter tolerances. The number of extrapolations is reported with the diagnostics.

**Checkpoints.** The first and last cycles of a periodic run are always saved. Intermediate cycles are saved every 5 cycles or after one second, less often when saving would exceed about 10 % of the run time. **Stop** keeps the latest saved complete cycle, labelled unconverged and provisional. Saving a checkpoint does not change the run: its result is identical, to the last digit, with or without checkpoints. The page keeps that cycle as the solver sent it and decodes it only when it is shown, so long runs on large meshes stay responsive.

**Result checks.** Results outside the operating range are rejected, never clipped, and a drive above it is refused before the run: temperature 1 to 2000 K, |V| ≤ 10⁶ V, |I| ≤ 10⁶ A, |J| and |q| ≤ 10¹² SI units, power ≤ 10¹² W.

## Frequency sweeps and Bode analysis

- The points are computed at the same time, one per worker: at most 8, and one fewer than the processor has threads. A point gives the same result, to the last digit, alone or in a sweep. The status line lists the frequencies that are running.
- Frequencies run from a minimum to a maximum over 2 to 100 points, with logarithmic or linear spacing. Bias, amplitude and phase stay fixed, and every frequency starts independently with no shared transient history.
- A frequency that reaches the maximum cycle count is kept as an unconverged point and the sweep continues. Unconverged points are excluded from the Bode plots. A frequency whose run fails is left out: the log names it at once, the others are still computed, and the message at the end, or after **Stop**, names it again. **Stop** keeps the completed points and the latest saved cycle of every point that was running, so a stopped sweep can have gaps.
- **Quantity**: terminal voltage (source − sink), terminal current, impedance, Hall voltage V(P+) − V(P−) (when the field acts), or the temperature, potential, or a component of J or q at a probe given in % of the block along x, y and, in a volume, z. Temperature and potential snap to the nearest node; J and q use the containing cell.
- **Impedance** is U/I = (V(source) − V(sink)) / I at 1ω. With a thermal AC input U also contains the voltage of that input, so set the thermal amplitudes to 0 for the impedance of the element.
- **Harmonic**: 1ω, 2ω or 3ω.
- **Reference** for phase and normalization: the electrical excitation, the measured terminal current or voltage at 1ω, the thermal excitation of a face (any of the six), or the time origin cos(nωt). References that are inactive in the model are disabled.
- **Phase** = φ(output, n) − n·φ(reference, 1), wrapped to ±180° or unwrapped. It is shown only when the raw output amplitude exceeds the phase threshold and, for a field at the probe, the absolute threshold of the phase maps (10⁻⁷ K, 10⁻¹² V, 10⁻⁹ for J and q); unwrapping continues across points without a phase.
- **Normalization**: raw, divided by the reference amplitude, or divided by the reference amplitude to the power n.
- **Representation**: Magnitude / Phase, or the Real / Imaginary parts of the original referenced, normalized phasor. Cartesian components retain zero and tiny outputs below the phase threshold; an invalid reference or unconverged point still excludes them. Phase threshold and unwrapping controls are inactive in Real / Imaginary mode.
- **Magnitude scale**: physical units, or dB as 20·log₁₀(module / reference). dB applies to the magnitude only and is unavailable for Real / Imaginary.
- Clicking a point, or choosing **Map / report frequency**, shows the spatial results for that frequency.
- **Export Bode CSV** writes magnitudes in physical units (never dB), phases, and Cartesian phasor components (`real_part`, `imag_part`). Valid components remain present when only the phase is blank because of its threshold.

## Results

- **Warnings**: unusual values and doubtful conditions of the displayed result, at the top of the step (see *Unusual values* under *Limits*). They belong to the result, and saved projects bring them back.
- **Metrics**: terminal voltage U = V(source) − V(sink) and terminal current I entering the source (1ω peak amplitude and phase for periodic runs, the signed value for DC), the absorbed electrical power (U·I for DC, its mean over the saved cycle for periodic runs), temperature range, convergence, heat-balance and cycle energy-balance diagnostics. The note below the cards gives the heat that leaves through each face, positive outward, as its mean over the saved cycle for periodic runs: the heat taken up at the cold side and given off at the hot side of a cooler or generator. A node on the edge of two fixed faces shares its heat between them by area, except the Peltier heat at an electrode, which crosses the face of the electrode. In voltage control the current is the response. Under current drive a resistor shows a phase near 0°; a thermoelectric element shows a small negative (capacitive) phase.
- **Hall voltage**: V(P+) − V(P−) with R_xy = V_H/I and the field, when the field acts; otherwise — and the reason (see *Magnetic field*). The probes are drawn on the maps.
- **Spatial response**: maps of temperature, voltage, |J|, Jx, Jy, qx and qy (and Jz, qz in a volume) at DC, 1ω, 2ω or 3ω, as Amplitude, Phase, Re or Im.
  - In a volume the map shows one section, chosen above it. Its colour scale spans the whole volume.
  - DC is the signed mean.
  - Temperature and voltage average the complex nodal phasors of each cell (four, or eight in a volume) before the representation is taken. Their colour scale spans the nodal values as well as the cell values, so its ends show the true extremes, such as a prescribed boundary temperature, which cell averages never reach.
  - |J| is the vector norm √(|Jx|² + |Jy|² + |Jz|²), not a harmonic of instantaneous |J|.
  - Phase maps grey out cells whose amplitude is at or below max(absolute threshold, 10⁻⁶ × field peak). The absolute thresholds are 10⁻⁷ K, 10⁻¹² V, and 10⁻⁹ SI units for J and q.
- **Current arrows** show the current pattern at one instant, Re(Jₙ·exp(iθ)). Their length grows with the square root of the current density, relative to the largest one on the map, so that weak currents stay visible. In a volume they show the part of the current in the plane of the section, relative to the largest one in that section. DC shows the mean current. For a harmonic, θ is the phase nωt at which the terminal current of that harmonic peaks; without one (open circuit, or a harmonic absent from the terminals) it is the phase at which the current pattern is largest. The note under the map gives θ. Vectors below 0.5 % of the largest one on the map, or below 10⁻⁸ of the strongest current harmonic (or 10⁻¹² A/m²), are hidden. When the displayed component carries no current above that floor (for example the mean of an AC run without DC bias, or 2ω and 3ω under a linear current drive), the checkbox is greyed out, as it is before any result; its setting is kept for the next component that carries current.
- **Probe**: click the map to move it. In a volume it lies on the node plane of the displayed section nearer to the surface of the block. The readout under the map gives the displayed field at the probe, in the selected harmonic and representation: the nodal value for temperature and voltage, the mean of the adjacent cells for cell fields. DC runs also list the probe temperature and potential; periodic runs plot its temperature, and the terminal voltage or current, over the saved cycle. Reports use the same probe.
- **Spatial field · selected time**: the instantaneous field at any stored sample of the cycle. A DC result has a single state, which **Spatial response** already maps, so this panel is hidden.
- **Terminal harmonics**: DC to 3ω peak phasors of the terminal voltage U = V(source) − V(sink) and current I, referenced to cos(ωt), and the impedance Z = U₁/I₁ at 1ω (periodic runs with a terminal current).
- **Displayed precision.** The page shows the digits a result resolves; projects and CSV files keep full precision, and report tables show 6 significant digits. The scales, chart ticks and probe temperature of a report show as many as their range needs.
  - Values of one field share one unit prefix and one last digit, set to three significant digits of the field's span: the colour-scale ends, the probe readout and the temperature range (229.61–300.13 K for a 70.5 K span; 300.000000–300.001333 K for a 1.3 mK span). A uniform field shows 4 significant digits.
  - Terminal voltage, current, power, Hall voltage and R_xy: 4 significant digits with an SI prefix (51.43 mV, 102.9 mW, −42.19 µV). The discretization error is usually of order 0.1 %. The terminal voltage is less accurate when a small contact lies directly on a poor conductor: it is 11 % low in the contact pad example, 8 % in the Ge thin film and 5 % in Hall, p-Ge. The probe voltage of the film and the Hall voltage of the p-Ge plate are right to about 0.1 %. In the contact pad example the probe P+ lies on the pad, so ΔV and R₄ are 15 % low as well. Refine the mesh before you use such a value.
  - The DC probe difference ΔV = V(P+) − V(P−) and R₄ read 0 below the resolution of the electrical solve: 10⁻⁹ of the potential span with conjugate gradients, 10⁻¹² with the banded LU of a magnetic field. Reports apply the same rule. Both include the Seebeck voltage between probes at different temperatures: set α to 0 to see the resistive part alone. Averaging runs at +I and −I removes only an imposed temperature difference, not one that the Peltier effect of the same current makes.
  - Terminal harmonics: peak, Re and Im to 4 significant digits of the peak; a harmonic below 10⁻⁹ of the largest harmonic of its quantity is rounding noise and shows as 0, without a phase. Reports leave the phase of such a harmonic blank, as they do for Hall-voltage harmonics below 10⁻¹² of the 1ω terminal voltage.
  - Phases: 0.01°; axis ticks: two significant digits of the axis span; diagnostics: 3 significant digits.

## Examples

| Example | What it shows |
|---|---|
| DC · Joule heating / contacts & substrate | 2 mm resistive strip (Ny = 1, 0.1 mm thick) carrying 0.4 A DC between two copper contacts at 300 K, on a 300 K substrate through a contact conductance h = 1000 W/(m² K): the fin profile θ∞[1 − cosh(x/L_H)/cosh(L/(2L_H))], L_H = √(k·t/h) = 0.45 mm, 12.6 K maximum; with h = 0, the parabola q·L²/(8k) = 40 K. 44 % of the heat leaves through the contacts. |
| Cu / BiTe / Cu · thermoelectric leg | Startup example. A 2 mm p-type BiTe leg between two 0.5 mm copper contacts, 2 A DC: Peltier cooling at the junction on the −X side, heating at the junction on the +X side, whose face is held at 300 K. The insulated cold side falls to about 230 K; the optimum current is about 2.4 A. |
| Narrow contact · current spreading | 0.1 A DC entering through the middle half of the −X face of a copper and BiTe sample. Expected: 1.11 mV, with the +X face at 300.53 K and the junction at 299.99 K (below). |
| Homogeneous · Joule 2ω | Resistive block driven by 1 A at 2 Hz: Joule heating at DC and 2ω. Expected at the middle: 0.3125 K at DC and 0.192 K at 2ω (below). |
| Nonlinear resistance · 3ω | β = 0.01 K⁻¹ with 0.2 A at 256 steps per period: the temperature-dependent resistance produces a 3ω voltage. Expected: 51.6 nV (below). |
| Open circuit · Seebeck DC | α = 200 µV/K between 300 K and 350 K in open circuit: the Seebeck voltage. |
| Thermoelectric module · Bi₂Te₃ n/p couple | A single thermoelectric couple as in a Peltier module (below). |
| RC circuit · thermoelectric impedance spectrum | A thermoelectric element with the impedance of an RC circuit, swept from 0.003 to 30 Hz (below). |
| Hall bar · Hall voltage | 1 mA DC along an 8 mm × 1 mm n-type semiconductor bar, 0.5 mm thick, in Bz = 1 T: V_H = R_H·I·B/t = −1.248 mV between the probes at mid-length. |
| Hall, p-Ge | 1 mA DC between 0.4 mm contacts at the middle of the +Y and −Y faces of a 4 mm × 10 mm plate of p-type Ge (Ge-p, reference: 8.4·10¹⁷ cm⁻³), 0.175 mm thick, in Bz = 1 T, with the −X and +X faces at 300 K: V_H = −R_H·I·B/t = −42.5 µV between probes at mid-length, P+ on +X and P− on −X (−42.2 µV computed; the narrow contacts barely short the Hall field). |
| Ge thin film · four-point resistivity | 10 µA DC between small contacts at the ends of the −Y face of a 4 mm × 4 mm square p-type Ge film, 1 µm thick, at Bz = 0 with its lateral faces at 300 K: square van der Pauw measurement reading ΔV = V(P+) − V(P−) at the ends of the +Y face, R₄ = ΔV/I, R□ ≈ (π/ln 2)\|R₄\| and ρ ≈ R□ × thickness. |
| 3D · thermoelectric couple, square legs | The couple of the module example with its real square legs, 25 × 34 × 11 cells (below). |
| 3D · contact pad on a block, current spreading | 0.5 A DC enters a 2 mm × 2 mm × 1 mm block of p-type BiTe through a 0.5 mm × 0.5 mm pad in the middle of its +Z face and leaves through the −Z face, held at 300 K (below). |
| 3D · Peltier leg, COMSOL benchmark | *Benchmark.* 0.7 A DC through a 1 mm × 1 mm × 5.8 mm Bi₂Te₃ leg with copper contacts, base at 0 °C: the published 212.26 K and 49.1 mV (see *Benchmarks*). |
| 3D · electrical constriction, Kohlrausch temperature | *Benchmark.* 0.1 V DC across two metal blocks joined by a narrow neck: ΔT = σU²/(8k) = 62.5 K in the neck, whatever its shape (see *Benchmarks*). |
| 3D · Joule-heated cube, exact series | *Benchmark.* 10 A DC through a 1 mm cube with six faces at 300 K: ΔT = 0.05621·q·a²/k = 28.11 K at the center (see *Benchmarks*). |
| 3D · planar Hall effect, field in the plane | *Benchmark.* 1 mA DC along a bar of n-type germanium with 0.5 T in its plane, at 45° to the current: −114.8 µV across the bar (see *Benchmarks*). |

Every example that contains copper uses one copper, the values of `lib/Copper.json`. The Cu / BiTe / Cu leg, the current-spreading example and the Joule-heating example carry a built-in copy of them (`fallbackMaterials` in `assets/defaults.json`); the module, RC, 3D couple and Peltier-leg examples read the file and fall back to the same copy.

The **Example** selector names the loaded example until the model changes. Any edit, or opening a project, switches it to **Custom**; choosing an example, even the same one, loads it fresh: its inputs replace the current ones, the computed results are removed and the display choices of the Results tab return to their starting values. Save the project first to keep them.

### Benchmarks

The last four examples have a result that is known without TE_Lab, from an exact solution or from a published calculation. All four are volumes. Run them to check an installation, or to compare TE_Lab with another program; the regression suite repeats the comparison.

| Benchmark | Quantity | Reference | TE_Lab, mesh of the example | Source |
|---|---|---|---|---|
| Peltier leg | temperature of the cold end | 212.26 K | 212.26 K | published [1] |
| | terminal voltage | 49.1 mV | 49.09 mV | published [1, 2] |
| Electrical constriction | largest temperature rise | 62.50 K | 62.47 K | exact [3] |
| Joule-heated cube | temperature rise at the center | 28.11 K | 28.00 K | exact [5] |
| Planar Hall effect | V(P+) − V(P−) | −114.8 µV | −114.8 µV | exact; effect found in [6] |

**Peltier leg.** Example 1 of Jaegle [1], which COMSOL distributes as the verification model *Thermoelectric Leg* [2]. A p-type Bi₂Te₃ leg, 1 mm × 1 mm × 5.8 mm, between two copper contacts 0.1 mm thick carries 0.7 A from the +Z face to the −Z face, which is at 0 °C and 0 V. The other faces are insulated. The properties are constant (α = 200 µV/K, σ = 1.1·10⁵ S/m, k = 1.6 W/(m K), those of `lib/Bi2Te3.json`). The geometry is 3D but the fields vary along z only, so this example tests the thermoelectric coupling, not the third dimension. The balance of a leg without contacts gives the same values:

```
α Tc I = I² R / 2 + (Th − Tc) / R_th,   R = L/(σA),   R_th = L/(kA)
Tc = 212.26 K,   U = I R + α (Th − Tc) = 49.09 mV
```

The copper is that of the library, not that of the paper, whose table prints a conductivity of 5.9·10⁸ S/m, ten times the value of copper. The choice moves the cold end by less than 0.01 K. The paper also shows results with temperature-dependent properties; TE_Lab cannot repeat them, because its thermal conductivity is constant.

**Electrical constriction.** Two blocks of one metal touch only through a small neck, like two rough surfaces in an electric contact. Kohlrausch [3] showed that potential and temperature are then tied together: if both ends have the temperature T0 and no heat leaves elsewhere, every point at the potential V has

```
∫ k ρe dT (from T0 to T) = V (U − V) / 2
ΔT + β ΔT² / 2 = σ U² / (8 k)        largest rise, at V = U/2 (k constant, σ at T0 = 300 K)
```

The shape of the conductor does not appear. Greenwood and Williamson [4] treat conductors whose properties change with temperature, and the largest current they can carry. The example has σ = 10⁶ S/m, k = 20 W/(m K) and U = 0.1 V:

| Model | Current | Largest rise | Rule |
|---|---|---|---|
| Neck 0.4 mm × 0.4 mm (the example) | 29.8 A | 62.47 K | 62.50 K |
| Neck 0.8 mm × 0.8 mm | 66.9 A | 62.49 K | 62.50 K |
| No wall, a plain bar | 133 A | 62.50 K | 62.50 K |
| Neck 0.4 mm × 0.4 mm, β = 0.01 K⁻¹ | 22.5 A | 49.98 K | 50.00 K |

The missing 0.03 K is heat that the air conducts past the neck; with a wall of k = 10⁻⁶ W/(m K) the rise is 62.500 K. The rise hardly depends on the mesh, but the current does, because its density is singular at the edges of the neck: 28.5 A with cells half as large.

**Joule-heated cube.** A uniform current heats a cube of side a, whose faces are all at 300 K, with q = J²/σ in every point. Separation of variables [5] gives the rise at the center:

```
ΔT = C q a² / k,   C = (64/π⁵) Σ (−1)^((l+m+n−3)/2) / [l m n (l² + m² + n²)],   l, m, n = 1, 3, 5, …
C = 0.05621
```

The solution is smooth and varies in all three directions, which makes it the example for a mesh study:

| Cells | ΔT at the center | Error |
|---|---|---|
| 10 × 10 × 10 | 27.69 K | −1.49 % |
| 20 × 20 × 20 (the example) | 28.00 K | −0.38 % |
| 40 × 40 × 40 | 28.08 K | −0.10 % |
| Extrapolated from the last two | 28.11 K | below 0.001 % |

The error falls four times when the cells are halved, as it must with a second-order scheme.

**Planar Hall effect.** A field in the plane of the bar cannot be represented by one layer. In the constitutive law the magnetoresistance acts on the current across the field only, so with J along x and B = (Bx, By, 0) an electric field appears along y, in the plane of B and J, and next to it the ordinary Hall field along z:

```
E_y = −ρ m Bx By J        planar voltage V(P+) − V(P−) = −ρ m Bx By I / Lz = −114.8 µV
E_z = −R_H By J           Hall voltage V(+Z) − V(−Z) = R_H By I / Ly = −2.207 mV
```

The planar voltage keeps its sign when the field is reversed, and it vanishes when the field lies along the bar or across it. The computed value is within 0.02 % of the formula. Goldberg and Davis [6] found the effect in germanium. In a real crystal it depends on the direction of the current; the model is isotropic, so it gives the size of the effect only.

**References**

1. M. Jaegle, *Multiphysics Simulation of Thermoelectric Systems – Modeling of Peltier-Cooling and Thermoelectric Generation*, Proc. COMSOL Conference, Hannover (2008). [PDF](https://ws-bos.comsol.com/paper/download/37149/Jaegle.pdf)
2. COMSOL, *Thermoelectric Leg*, Application Library, Heat Transfer Module, Verification Examples. [Documentation](https://doc.comsol.com/6.2/doc/com.comsol.help.models.heat.thermoelectric_leg/thermoelectric_leg.html)
3. F. Kohlrausch, *Ueber den stationären Temperaturzustand eines elektrisch geheizten Leiters*, Annalen der Physik 306, 132–158 (1900). [doi:10.1002/andp.19003060107](https://doi.org/10.1002/andp.19003060107)
4. J. A. Greenwood and J. B. P. Williamson, *Electrical conduction in solids II. Theory of temperature-dependent conductors*, Proc. R. Soc. Lond. A 246, 13–31 (1958). [doi:10.1098/rspa.1958.0103](https://doi.org/10.1098/rspa.1958.0103)
5. H. S. Carslaw and J. C. Jaeger, *Conduction of Heat in Solids*, 2nd ed., Clarendon Press, Oxford (1959), for the method; the series above was summed for this example.
6. C. Goldberg and R. E. Davis, *New Galvanomagnetic Effect*, Phys. Rev. 94, 1121–1125 (1954). [doi:10.1103/PhysRev.94.1121](https://doi.org/10.1103/PhysRev.94.1121)
7. L. Lu, W. Yi and D. L. Zhang, *3ω method for specific heat and thermal conductivity measurements*, Rev. Sci. Instrum. 72, 2996–3003 (2001). [doi:10.1063/1.1378340](https://doi.org/10.1063/1.1378340)

### Expected values of the simple examples

**Homogeneous · Joule 2ω.** The current I cos ωt heats the block with q(1 + cos 2ωt), where q = J²/(2σ) = 5·10⁶ W/m³. Between two ends at 300 K a distance L apart, the heat equation along x gives at the middle

```
DC:   q L² / (8 k) = 0.3125 K
2ω:   q / (i 2ω ρCp) · [1 − 1/cosh(κL/2)],   κ² = i 2ω ρCp / k        0.192 K at −54°
```

The mesh of the example gives 0.3125 K, 0.191 K and −54°. At low frequency the 2ω amplitude would equal the DC rise; at 2 Hz the heat capacity already holds it back.

**Nonlinear resistance · 3ω.** The resistance follows the 2ω temperature averaged over the length, θ, and mixes with the current: half of the product appears at 3ω and half at 1ω.

```
θ = | q / (i 2ω ρCp) · [1 − tanh(z)/z] | = 5.16 mK,   z = κL/2
V3ω = I R β θ / 2 = 51.6 nV,   next to I R = 2 mV at 1ω
```

The mesh of the example gives 51.0 nV, and 48 elements along x give 51.5 nV. This is the signal of the 3ω method for wires and rods [7], which obtains k and Cp from it.

**Narrow contact · current spreading.** A 1D balance of the copper and BiTe halves, with constant properties, gives 1.109 mV, 299.99 K at the junction and 300.53 K on the +X face; the example gives 1.110 mV and the same temperatures. Of this voltage 1.00 mV is the resistance of the BiTe and 0.11 mV its Seebeck voltage, which appears because the Peltier heat released at +X warms this face. The narrow contact adds little. Conformal mapping gives, for a contact of width w in the middle of the end of a long strip of width W, thickness t and conductivity σ,

```
ΔU = I / (π σ t) · ln[1 / sin(π w / 2W)] = 0.19 µV        copper, w/W = 1/2
```

Compare the voltage with that of a full contact (source range 0 to 100 %) to see it: the difference is 0.11 µV on the 12 × 8 mesh of the example, 0.15 µV on 24 × 16 and 0.17 µV on 48 × 32 cells. It converges slowly, because the current density is singular at the ends of the contact.

### Thermoelectric module example

A planar cut through the middle of one Bi₂Te₃ couple (one layer), 1.4 mm thick, with 25 × 34 cells of 0.2 mm × 0.1 mm:

- alumina plates 0.6 mm thick, copper leads and strap 0.3 mm thick, n and p legs 1.4 mm wide and 1.6 mm high, separated by a 1 mm air gap;
- current enters the copper lead at −X, runs along +y through the n leg, crosses the strap and returns along −y through the p leg to the lead at +X, so the legs are electrically in series and thermally in parallel;
- default setup: a Peltier cooler at 4 A DC, with the −Y plate on a 300 K heat sink and the +Y plate insulated;
- as a generator: −Y at 350 K, +Y at 300 K, open circuit.

The materials are loaded from `lib/Bi2Te3.json`, `lib/Bi2Te3_n_type.json`, `lib/Copper.json`, `lib/Alumina.json` and `lib/Air.json`. If a file is missing or unsuitable for its role (legs need the right Seebeck sign, copper must conduct, plates and gap must insulate), a built-in copy with the same values is used. Opened from disk, the files are read from `lib/catalog.js`. The model description states which source was used. A real module repeats this couple; voltage and heat pumping scale with the number of couples.

### 3D examples

The values below are results of TE_Lab, given to recognize a correct run. For volumes with an independent reference see *Benchmarks*.

**Thermoelectric couple, square legs.** The module example, resolved across its thickness: 25 × 34 × 11 cells (10 920 nodes), 2.2 mm deep. The seven middle layers hold the 1.4 mm × 1.4 mm legs, the leads and the strap; the two outer layers on each side hold only the ceramic plates and still air. The source and sink cover the ends of the copper leads.

| 4 A DC, no load | Couple in 3D | Planar module example |
|---|---|---|
| +Y plate | 236.7 K | 236.3 K |

The +Y plate is 0.4 K warmer: the air beside the legs conducts a little heat past them (+0.65 K), and the wider −Y plate, a better way to the heat sink, takes back 0.25 K. The couple takes 86 mV and 0.34 W. Things to try: the section xz, which cuts both legs; convection on the −Z and +Z faces; a heat load as a negative flux on +Y; the air gap filled with alumina.

**Contact pad on a block.** The current spreads in all three directions from a pad smaller than the block, which a planar model cannot show. Positive current entering a p-type material absorbs Peltier heat, so the pad is a spot cooler:

| Pad | Temperature under the pad | Corners of the +Z face |
|---|---|---|
| Square, 0.5 mm × 0.5 mm (24 × 24 × 12 cells) | 286.8 K | 297.7 K |
| Strip across the whole block (second source range 0 to 100 %), a planar problem | 292.6 K | |

Without the Seebeck effect (set α₃₀₀ and α′ to 0) the terminal voltage gives a spreading resistance. A square pad of side s on a half-space has R = 0.434/(σs) = 8.7 mΩ. This block gives 7.2 mΩ on the example mesh and tends to about 8.1 mΩ on fine meshes: the current density is singular at the pad edge, so the convergence is only first order, and the contact on −Z, 1 mm below the pad lowers the limit. Refine the mesh before you use such a value.

### RC circuit example: thermoelectric impedance spectrum

The application has no electrical capacitance: charge transport is resistive (∇·J = 0). A thermoelectric element nevertheless has the impedance of an RC circuit, because heat storage acts as a capacitor. This example builds such an element from two library materials, `lib/Bi2Te3.json` and `lib/Copper.json` (with built-in copies as for the module example), and computes its impedance spectrum.

**Structure.** A 1D stack along x (Ny = 1) with a 1 mm × 1 mm cross-section (Ly × thickness), meshed with 0.05 mm cells:

| Part | Length | Role |
|---|---|---|
| −X end, source electrode | — | Heat sink at 300 K |
| Bi₂Te₃ layer | L = 0.2 mm (4 cells) | Electrical resistance and thermal resistance |
| Copper block | Lc = 1 mm (20 cells) | Heat capacity |
| +X end, sink electrode | — | Insulated (zero total flux) |

The drive is an AC current of 0.1 A peak with no DC bias, swept over 13 logarithmic points from 0.003 to 30 Hz, with 64 steps per period and at most 400 cycles. Loading the example sets the Bode quantity to **Impedance** and the representation to **Real / Imaginary**.

**How the RC arises.** The current I passes through the Bi₂Te₃ layer into the copper.

1. Peltier transport delivers heat α·T0·I to the copper block, where α is the Seebeck coefficient of Bi₂Te₃ and T0 = 300 K.
2. The copper conducts so well that it stays isothermal, at T0 + θ. It stores heat with capacity C_th and loses it back through the layer to the heat sink, through the thermal resistance R_th = L/(kA).
3. The temperature difference θ across the layer adds a Seebeck voltage α·θ to the ohmic drop.

The copper's own Seebeck coefficient drops out, for two reasons:

- At the Bi₂Te₃/copper junction the Peltier heat is (α − α_Cu)·T0·I. The insulated end has zero total heat flux, so the heat α_Cu·T0·I carried by the copper's current is deposited there. Together they give α·T0·I.
- The isothermal copper contributes no Seebeck voltage.

The element therefore behaves as Bi₂Te₃ measured against an α = 0 reference, which is how the application defines terminal voltages.

With θ the temperature rise of the copper, the energy balance and the terminal voltage are

```
C_th dθ/dt = α T0 I − θ / R_th
V(source) − V(sink) = R0 I + α θ
```

For a sinusoidal current, with phasors,

```
θ = α T0 R_th I / (1 + iωτ)

Z(ω) = R0 + R_TE / (1 + iωτ)

R0   = L/(σA) + Lc/(σ_Cu A)        ohmic resistance
R_th = L/(kA)                      thermal resistance of the layer
C_th = ρCp_Cu·Lc·A + ρCp·L·A/3     heat capacity (copper + one third of the layer)
R_TE = α² T0 R_th                  thermoelectric resistance
C_TE = C_th / (α² T0)              thermoelectric capacitance
τ    = R_th C_th = R_TE C_TE       time constant, corner frequency fc = 1/(2πτ)
```

This is the impedance of a resistor R0 in series with a parallel R_TE ∥ C_TE: the simple RC element of impedance spectroscopy, with the same form as an electrochemical cell without diffusion (series resistance plus charge-transfer resistance in parallel with the double-layer capacitance). The one third of the layer's heat capacity is the first-order correction for heat stored in the layer, whose temperature rises linearly from the heat sink to the junction.

Two limits have a physical meaning:

- **Z(0) = R0 + R_TE**: at low frequency the Seebeck voltage follows the Peltier heating fully.
- **Z(∞) = R0**: at high frequency the heat capacity holds the temperature constant, so only the ohmic resistance remains.

For the layer alone, R_TE / (L/σA) = α²σT0/k = ZT. Measuring the two limits therefore gives the figure of merit; this is the principle of ZT measurement by impedance spectroscopy and by the Harman method.

**Expected values** with the library properties (Bi₂Te₃: σ = 1.1·10⁵ S/m, k = 1.6 W/(m K), α = 200 µV/K, ρCp = 1.195·10⁶ J/(m³ K); copper: σ = 5.76·10⁷ S/m, ρCp = 3.45·10⁶ J/(m³ K)):

| Quantity | Value |
|---|---|
| R0 | 1.836 mΩ (1.818 mΩ layer + 0.017 mΩ copper) |
| R_th | 125 K/W |
| R_TE | 1.500 mΩ |
| ZT of the layer | 0.825 |
| C_th | 3.53·10⁻³ J/K |
| C_TE | 294 F |
| τ | 0.441 s |
| fc | 0.361 Hz |

The thermoelectric capacitance is huge because it is a thermal capacity divided by the small factor α²T0 = 1.2·10⁻⁵ V²/K.

**Reading the result.**

- **Real / Imaginary** (default):
  - Re(Z) falls from R0 + R_TE = 3.336 mΩ to R0 = 1.836 mΩ, crossing the midpoint at fc.
  - −Im(Z) peaks at R_TE/2 = 0.75 mΩ at fc.
  - Im(Z) is negative: the element is capacitive.
- **Magnitude / Phase**: |Z| steps down from 3.336 to 1.836 mΩ. The phase has its minimum of about −17° at fc·√(1 + R_TE/R0) ≈ 0.49 Hz.
- **Export Bode CSV** gives magnitude, phase and the real and imaginary parts at every frequency, for fitting or for plotting −Im against Re (a semicircle of diameter R_TE starting at R0).

**Simulation versus the formula.** The computed spectrum agrees with Z(ω) within 0.06 % up to 0.1 Hz and within 0.6 % at every frequency:

| f (Hz) | Simulated Z (mΩ) | Formula (mΩ) |
|---|---|---|
| 0.003 | 3.3354 − 0.0125i | 3.3354 − 0.0125i |
| 0.030 | 3.3251 − 0.1244i | 3.3252 − 0.1239i |
| 0.300 | 2.7187 − 0.7340i | 2.7223 − 0.7374i |
| 3.0 | 1.8658 − 0.1750i | 1.8569 − 0.1778i |
| 30 | 1.8449 − 0.0188i | 1.8358 − 0.0180i |

The remaining difference at high frequency is physical, not numerical: refining the mesh or the time steps leaves it unchanged. Above a few hertz, heat no longer spreads uniformly: the layer's diffusion time L²/a ≈ 0.03 s and the copper's heat penetration depth approach the frequency scale. A single RC cannot represent this distributed response, which adds a small, slowly decaying tail (the thermal analogue of a Warburg element).

The lumped model is accurate here because the example satisfies its assumptions:

- the copper's diffusion time Lc²/a_Cu ≈ 9 ms is much shorter than τ, so the copper is isothermal;
- the layer stores only about 7 % as much heat as the copper.

**Linearity.** At 0.1 A the copper temperature swings by at most α·T0·R_th·I = 0.75 K. Joule heating, I²R0 ≈ 18 µW at the current peak, raises the mean temperature by about 1 mK and appears only at DC and 2ω. The 1ω impedance is therefore independent of the amplitude as long as the temperature swing stays small compared with T0.

**Changing the circuit.** Edit the geometry or the Bi₂Te₃ properties; the uniform grid requires lengths that are whole numbers of cells.

| Change | Effect |
|---|---|
| Thicker Bi₂Te₃ (L) | R0, R_TE and τ increase in proportion. R_TE/R0 stays near ZT. |
| Longer copper block (Lc) | C_th, C_TE and τ increase; fc decreases. R0 barely changes. |
| Larger cross-section (A = Ly × thickness) | Every resistance divides by A and C_TE multiplies by A; τ and fc do not change. |
| Different layer material | R_TE/R0 follows α²σT0/k; τ follows L·Lc·ρCp_Cu/k. |

**Run time and convergence.** Each frequency starts from the steady state under the mean heat of a cycle and must reach a periodic state. Transients decay with τ, so low frequencies converge in the minimum of 3 cycles. At higher frequencies what is left of the slow transient spans many cycles (52 at 30 Hz), and cycle extrapolation removes it: every point of the sweep converges within 3 to 6 cycles (also 6 at 300 Hz), and the full sweep takes less than a second in a browser.

## Material library

The library holds 42 materials, listed in `lib/index.json`. They are offered under **Paint material** on the Geometry tab and under **Add from library…** on the Materials tab, in five groups:

- **Metals:** Aluminum, Copper, Gold, Iron, Lead, Molybdenum, Nickel, Palladium, Platinum, Silver, Tin, Tungsten and Zinc.
- **Alloys:** Brass (70Cu-30Zn), Stainless steel 304, Solder (Sn63Pb37), the resistance alloys Constantan, Manganin and Nichrome (80Ni-20Cr), and the thermocouple alloys Chromel and Alumel (with Constantan, the legs of type K and type E thermocouples).
- **Thermoelectrics and semimetals:** Bi₂Te₃ (p-type benchmark), an illustrative n-type Bi₂Te₃ (the benchmark with the Seebeck sign reversed), PbTe, and polycrystalline Bismuth, which has the largest Hall, Nernst and Righi–Leduc responses in the library and is valid for weak fields only (|B| up to about 0.2 T).
- **Insulators:** Air, Alumina, Aluminum nitride, Borosilicate glass, FR-4, Fused silica, Polyimide (Kapton HN) and PTFE.
- **Semiconductors:** silicon and germanium, described next.

- **Silicon and germanium,** p- and n-type, lightly doped (10¹⁵ cm⁻³) and heavily doped (10¹⁹ cm⁻³): `Si_n_1e15`, `Si_n_1e19`, `Si_p_1e15`, `Si_p_1e19`, `Ge_n_1e15`, `Ge_n_1e19`, `Ge_p_1e15`, `Ge_p_1e19`.
- **Germanium reference:** `Ge_p_reference` (Ge-p, reference: p-type, 8.4·10¹⁷ cm⁻³ acceptors), the material of the *Hall, p-Ge* example.

Each file documents its values in `notes` and `sources`. These are starting points, not specimen-specific calibrations. Points to know before using the common metals and alloys:

- **Seebeck coefficients** are absolute values: tables against platinum or copper are converted with −5.28 µV/K for platinum and +1.83 µV/K for copper. They are constant (α′ = 0). Values of 1–2 µV/K are uncertain by a similar amount.
- **Stainless steel 304** has α = 0 as a placeholder, because no numerical value was found. Measurements on 304-type steel show that its coefficient is negative.
- **Chromel and Alumel** use the values at 280 K, the end of the reference table: the pair gives 39.8 µV/K, against about 40.5 µV/K for type K at 300 K.
- **Magnetic field:** the alloys have no Hall data (see below), and the anomalous Hall effect of iron and nickel is not modelled.
- **Insulators** use a small upper bound for σ. FR-4 carries its through-plane thermal conductivity; along the board it conducts about three times better.

The Si and Ge presets are model presets built from standard data:
- density, heat capacity, thermal conductivity and effective densities of states from the Ioffe semiconductor archive;
- mobility versus doping from the Caughey–Thomas fit (Si) or the Ioffe/Hilsum formulas (Ge); for p-type Ge at 10¹⁹ cm⁻³, for which the source gives no formula, from its measured curves (270 cm²/Vs);
- σ = n·e·μ;
- the Seebeck coefficient and its slope from measurements, see below;
- the resistivity slope β of the lightly doped crystals from the lattice mobility law linearized at 300 K (Si: T^−2.4 electrons, T^−2.2 holes; Ge: T^−1.66, T^−2.33). The heavily doped crystals keep β = 0, because their impurity-limited mobility changes little near 300 K; for p-type Ge this is a simplification: the measured resistivity rises by about 0.2 % per kelvin (Ohishi et al., 2016).

The linear resistivity law describes the neighbourhood of 300 K. It reaches zero at 300 K − 1/β, for example at 175 K for lightly doped n-type Si and at 41 K for copper, and the conductivity is far too high as that temperature comes near: at 180 K it gives 25 times the conductivity at 300 K for this silicon, where the T^−2.4 law gives 3.4 times. The application warns when the law leaves less than 10 % of the resistivity at 300 K at a temperature that the model prescribes. For a model near one temperature, enter the conductivity at that temperature and β = 0.

**Seebeck coefficient of silicon.** The values are measured and include phonon drag. They come from single crystals of Geballe and Hull (1955), read from the plots of later papers (named in each file) and brought to the doping of the preset. For `Si_p_1e19`, two wafers of Guralnik et al. (2022) count as well.

| Preset | α at 300 K (µV/K) | α′ (µV/K²) | Crystals used, net doping (cm⁻³) | Other measurements |
|---|---|---|---|---|
| `Si_n_1e15` | −1430 | +2.0 | four, 1.7·10¹⁴ to 2·10¹⁶ | −1.3 mV/K at 4.1 Ω cm |
| `Si_p_1e15` | +1520 | −2.7 | 8.1·10¹⁴ | +1.3 mV/K at 9.9 Ω cm |
| `Si_n_1e19` | −470 | −0.1 | 2.2·10¹⁸ and 2.7·10¹⁹ | −0.33 to −0.63 mV/K |
| `Si_p_1e19` | +580 | −0.6 | 1.0·10¹⁸ and 1.5·10¹⁹ | +0.37 to +0.62 mV/K |

α′ is the slope of the measured curves at 300 K. In lightly doped silicon the magnitude of α falls as the temperature rises, because phonon drag does, but ever more slowly, so the linear law gives too little on both sides: up to 5 % from 250 to 350 K, about 15 % at 200 K and an estimated 4 to 9 % at 400 K. It reaches zero at 1015 K (n) and 863 K (p), and α changes sign there. For a model near another temperature, enter the α of that temperature and α′ = 0.

The newer measurements of lightly doped wafers, in the last column, are 10 to 15 % lower, and α of these two presets is uncertain by about as much. At 10¹⁹ cm⁻³ the published values differ more, and the sign of α′ is uncertain for n-type. When you know the α of your own crystal, enter it.

**Seebeck coefficient of germanium.** These values are measured too and include phonon drag. More than half of the crystals are those of Geballe and Hull (1954); the others come from several authors, named in each file. Only for `Ge_p_1e19` does a crystal have exactly the doping of the preset. The other values are interpolated between two crystals or brought from one crystal to the doping of the preset.

| Preset | α at 300 K (µV/K) | α′ (µV/K²) | Crystals used, net doping (cm⁻³) | Range they give | Linear law for α within 5 % |
|---|---|---|---|---|---|
| `Ge_n_1e15` | −1020 | +0.2 | four, 7.8·10¹⁴ to 6.4·10¹⁵ | −0.99 to −1.04 mV/K | 175 to 340 K |
| `Ge_p_1e15` | +950 | 0 | 1.6·10¹⁴, 1.9·10¹⁴ and 1.5·10¹⁵ | +0.87 to +0.98 mV/K | 160 to 320 K |
| `Ge_n_1e19` | −315 | −0.25 | 2.3·10¹⁸ and 1.1·10¹⁹ | −0.31 to −0.33 mV/K | 150 to 300 K |
| `Ge_p_1e19` | +280 | +0.2 | 7.1·10¹⁸ and 1.0·10¹⁹ | +0.26 to +0.28 mV/K | 180 to 680 K |
| `Ge_p_reference` | +440 | +0.1 | four, 5.7·10¹⁶ to 7.1·10¹⁸ | +0.43 to +0.45 mV/K | 220 to 425 K |

Near 300 K α changes little with temperature, because the phonon-drag part falls while the diffusion part grows. The slopes are uncertain by 0.2 to 0.3 µV/K², α by about 4 % at 10¹⁵ cm⁻³ and by 5 to 9 % in the other presets. Two newer p-type wafers, named in the notes of `Ge_p_reference`, have an α 5 to 14 % smaller than the crystals used for it. Polycrystalline films with 10¹⁹ cm⁻³ have an α about a quarter to a third smaller than these crystals: for a film, enter its own value.

The last column gives the temperatures between which the linear law for α stays within 5 % of the measured curves, interpolated or scaled to the preset:
- **It is about α only.** The law for ρ of `Ge_p_1e15` reaches zero at 171 K. `Ge_p_1e19` keeps ρ and k constant, while in its crystal ρ doubles and k falls by more than half from 300 to 680 K (Ohishi et al., 2016).
- **Upper ends.** The curves of the crystals with 7.8·10¹⁴ to 6.4·10¹⁵ cm⁻³ end below 310 K; the upper temperatures of the two presets with 10¹⁵ cm⁻³ come from the intrinsic conduction calculated below. For `Ge_p_reference` the comparison stops at 425 K, because above it intrinsic conduction lowers α of the crystal with 5.7·10¹⁶ cm⁻³.
- **`Ge_n_1e19`.** No curve of a crystal with this doping was found, and none of heavily doped n-type germanium above 304 K. α′ and the range come from an interpolation between the crystal with 2.3·10¹⁸ cm⁻³ and the nearest epitaxial film, with 2·10¹⁹ cm⁻³. Scaled to α of the preset, the curves of this crystal and of this film differ from the law by 8 % at 200 K and by 10 to 13 % at 150 K.

In lightly doped germanium intrinsic conduction sets in soon above room temperature; the linear laws for α and ρ do not contain it. The electrons are more mobile than the holes, so p-type suffers first: its α is about 6 % lower than the linear law at 330 K and 30 % lower at 350 K, changes sign near 380 K, and its conductivity is about 20 % higher at 350 K. For n-type, |α| is 5 to 6 % lower and the conductivity about 9 % higher at 350 K. The Hall coefficient, which the program keeps constant, changes even more: at 350 K it is about half as large for p-type, with a change of sign near 370 K, and about 11 % lower for n-type. These numbers are calculated; purer crystals measured by Geballe and Hull show a similar fall of α. Use `Ge_p_1e15` below about 320 K and `Ge_n_1e15` below about 340 K.

The lower thermal conductivity of heavily doped crystals is not included.

### Magnetic coefficients

Every file carries the four magnetic coefficients (see *Magnetic field*). A coefficient is 0 where the effect is negligible (the Nernst coefficient of the metals), impossible (the insulators) or not known: for the alloys no checked Hall coefficient was found, so their four coefficients are 0. That switches the effects off; it is not a measured zero.

| Material | R_H (m³/C) | N (V/(K·T)) | S (1/T) | m (1/T²) | Basis |
|---|---|---|---|---|---|
| Air (1 atm, still) | 0 | 0 | 0 | 0 | insulator: no current, no effect |
| Alloys: Alumel, Brass, Chromel, Constantan, Manganin, Nichrome, Solder, Stainless steel | 0 | 0 | 0 | 0 | no checked value: effects switched off |
| Alumina (96% Al2O3) | 0 | 0 | 0 | 0 | insulator: no current, no effect |
| Aluminum | −3.43·10⁻¹¹ | 0 | −0.00126 | 1.58·10⁻⁶ | R_H measured; S = σ·R_H; m Kohler bound |
| Aluminum nitride, Borosilicate glass, FR-4, Fused silica, Polyimide, PTFE | 0 | 0 | 0 | 0 | insulator: no current, no effect |
| Bi2Te3 (p-type benchmark) | 3.12·10⁻⁷ | 1.59·10⁻⁶ | 0.013 | 0.000307 | R_H = ±1/(ne); N, S, m model estimates |
| Bi2Te3 n-type (illustrative) | −3.12·10⁻⁷ | 1.59·10⁻⁶ | −0.013 | 0.000307 | R_H = ±1/(ne); N, S, m model estimates |
| Bismuth (polycrystalline) | −4.91·10⁻⁷ | −6.4·10⁻⁶ | −0.307 | 0.094 | R_H, N measured (polycrystal); S = σ·R_H; m estimate; weak fields (B ≲ 0.2 T) |
| Copper | −5.17·10⁻¹¹ | 0 | −0.00298 | 8.87·10⁻⁶ | R_H measured; S = σ·R_H; m Kohler bound |
| Ge n-type, 1e15 cm-3 (lightly doped) | −0.00624 | 1.97·10⁻⁵ | −2.18·10⁻⁶ | 0.0571 | R_H = ±1/(ne); N, S, m model estimates |
| Ge n-type, 1e19 cm-3 (heavily doped) | −6.24·10⁻⁷ | 1.76·10⁻⁶ | −0.000231 | 0.000363 | R_H = ±1/(ne); N, S, m model estimates |
| Ge p-type, 1e15 cm-3 (lightly doped) | 0.00624 | 9.01·10⁻⁶ | 4.57·10⁻⁷ | 0.012 | R_H = ±1/(ne); N, S, m model estimates |
| Ge p-type, 1e19 cm-3 (heavily doped) | 6.24·10⁻⁷ | 1.11·10⁻⁶ | 0.000117 | 0.000122 | R_H = ±1/(ne); N, S, m model estimates |
| Ge-p, reference (8.4·10¹⁷ cm⁻³) | 7.43·10⁻⁶ | 3.08·10⁻⁶ | 4.73·10⁻⁵ | 0.00134 | R_H = ±1/(ne); N, S, m model estimates |
| Gold | −7.2·10⁻¹¹ | 0 | −0.00319 | 1.02·10⁻⁵ | R_H tabulated; S = σ·R_H; m Kohler bound |
| Iron | 2.45·10⁻¹¹ | 0 | 0.000233 | 5.45·10⁻⁸ | R_H tabulated (ordinary part only); S = σ·R_H; m Kohler bound |
| Lead | 9·10⁻¹² | 0 | 4.26·10⁻⁵ | 1.81·10⁻⁹ | R_H tabulated; S = σ·R_H; m Kohler bound |
| Molybdenum | 1.26·10⁻¹⁰ | 0 | 0.00215 | 4.63·10⁻⁶ | R_H tabulated; S = σ·R_H; m Kohler bound |
| Nickel | −6.1·10⁻¹¹ | 0 | −0.000849 | 7.21·10⁻⁷ | R_H tabulated (ordinary part only); S = σ·R_H; m Kohler bound |
| Palladium | −7.7·10⁻¹¹ | 0 | −0.000695 | 4.82·10⁻⁷ | R_H tabulated; S = σ·R_H; m Kohler bound |
| PbTe (room-temperature model) | 6.24·10⁻⁷ | 1.74·10⁻⁶ | 0.00883 | 0.000355 | R_H = ±1/(ne); N, S, m model estimates |
| Platinum | −2.4·10⁻¹¹ | 0 | −0.000221 | 4.9·10⁻⁸ | R_H approximate; S = σ·R_H; m Kohler bound |
| Si n-type, 1e15 cm-3 (lightly doped) | −0.00624 | 6.83·10⁻⁶ | −1.17·10⁻⁷ | 0.00686 | R_H = ±1/(ne); N, S, m model estimates |
| Si n-type, 1e19 cm-3 (heavily doped) | −6.24·10⁻⁷ | 5.67·10⁻⁷ | −8.86·10⁻⁶ | 4.36·10⁻⁵ | R_H = ±1/(ne); N, S, m model estimates |
| Si p-type, 1e15 cm-3 (lightly doped) | 0.00624 | 2.42·10⁻⁶ | 1.47·10⁻⁸ | 0.000862 | R_H = ±1/(ne); N, S, m model estimates |
| Si p-type, 1e19 cm-3 (heavily doped) | 6.24·10⁻⁷ | 2.71·10⁻⁷ | 2.17·10⁻⁶ | 9.44·10⁻⁶ | R_H = ±1/(ne); N, S, m model estimates |
| Silver | −8.7·10⁻¹¹ | 0 | −0.0052 | 2.71·10⁻⁵ | R_H tabulated; S = σ·R_H; m Kohler bound |
| Tin | −4·10⁻¹² | 0 | −3.09·10⁻⁵ | 9.52·10⁻¹⁰ | R_H tabulated; S = σ·R_H; m Kohler bound |
| Tungsten | 1.18·10⁻¹⁰ | 0 | 0.00212 | 4.5·10⁻⁶ | R_H tabulated; S = σ·R_H; m Kohler bound |
| Zinc | 3.3·10⁻¹¹ | 0 | 0.000539 | 2.91·10⁻⁷ | R_H tabulated; S = σ·R_H; m Kohler bound |

- **Metals.**
  - Hall coefficients are measured room-temperature low-field values; platinum's is approximate, and compilations disagree on tin's, which is very small.
  - Iron and nickel are ferromagnetic. Their anomalous Hall effect is larger than the ordinary one tabulated here and is not modelled.
  - Righi–Leduc uses the Wiedemann–Franz law applied to the Hall components, S ≈ σ·R_H, which holds where electrons carry most of the heat.
  - Magnetoresistance is the Kohler-scale bound m ≈ (σ·R_H)²; a real Fermi surface gives less. It is tiny at room temperature.
  - The Nernst coefficient of a simple metal is of order 10⁻⁹ V/(K·T) with no established sign, so it is set to 0.
- **Bismuth.**
  - R_H, σ and N are measured on one polycrystalline sample (Porter et al., 2024).
  - S = σ·R_H follows the measured thermal Hall coefficient of bismuth, which equals its Hall mobility (Kobayashi et al., 2012).
  - m ≈ μ_H² is an order-of-magnitude estimate.
  - Bismuth's responses become nonlinear above about 0.2 T at 300 K, and its single crystals are strongly anisotropic.
- **Semiconductors (Bi₂Te₃, PbTe, Si, Ge).**
  - R_H = ∓1/(ne) with a Hall factor of 1; measured Hall factors differ from 1 by up to about 30 %, except in high-purity p-type Ge, where light holes raise the factor to between about 1.3 and 1.8 near 300 K.
  - N, S and m come from the single-parabolic-band Boltzmann model with Fermi–Dirac statistics and acoustic-phonon scattering (τ ∝ E^−1/2). The reduced Fermi level follows from the doping for Si and Ge; for Bi₂Te₃ and PbTe it is fitted to the file's Seebeck coefficient.
  - In this model N = (k_B/e)·μ_H·[⟨τx⟩/⟨τ⟩ − ⟨τ²x⟩/⟨τ²⟩], m follows from ⟨τ³⟩⟨τ⟩ − ⟨τ²⟩², and S = (κ_e/κ)·μ_H with κ_e = L·σ·T.
  - Here μ_H is the model's Hall mobility, which includes its Hall factor (1.09 to 1.18): it exceeds σ·|R_H|, quoted with a Hall factor of 1, by 9 to 18 %. Each file's notes give both values.
  - These are order-of-magnitude estimates. Multiple anisotropic valleys and mixed scattering change them. In the heavily doped crystals, ionized-impurity scattering would make N smaller or negative, so there the value mainly shows its small size. Replace estimates with measured values when you have them.
- **Sign convention.** N follows this program's E_y = N·B·∂T/∂x. This is the historical ("Gerlach") convention, in which bismuth is negative. The "vortex" convention, common for superconductors, has the opposite sign: reverse the sign of values taken from there.
- **Response strength.** The Hall angle σ·|R_H|·B shows how strongly a material responds. At 1 T it is:
  - 0.00003 (tin) to 0.005 (silver) for the metals;
  - 0.03 for Bi₂Te₃ and 0.04 for PbTe;
  - 0.13 for lightly doped n-Si;
  - 0.31 for bismuth;
  - 0.39 for lightly doped n-Ge.
- **The effects couple.** A bismuth bar shows this well, because all four effects interact strongly there:
  - With the temperature falling by 1000 K/m along +x (heat flowing along +x) in a 2 mm wide bar at Bz = 0.2 T with insulated long edges and the default probes, the Righi–Leduc temperature difference (0.12 K) adds a Seebeck voltage of −8.6 µV. The Nernst voltage is then −6.0 µV, larger than the isothermal +2.6 µV and of opposite sign.
  - In a Hall measurement on the same bar, the Ettingshausen temperature difference takes 3 % off the Hall voltage.
  - The solver includes these couplings automatically; to see one effect alone, hold the transverse edges at fixed temperature.

### Material file format

```json
{
  "format": "TE_2D_material",
  "version": 1,
  "referenceTemperature": 300,
  "category": "Metals",
  "units": { "rho": "kg/m^3", "Cp": "J/(kg K)", "k": "W/(m K)", "sigma": "S/m",
             "alpha": "V/K", "beta": "1/K", "alphaSlope": "V/K^2",
             "hall": "m^3/C", "nernst": "V/(K T)", "righiLeduc": "1/T", "magnetoresistance": "1/T^2" },
  "material": {
    "name": "Example", "rho": 7740, "Cp": 154.4, "k": 1.6, "sigma": 110000,
    "alpha": 0.0002, "beta": 0, "alphaSlope": 0,
    "hall": 3.1e-7, "nernst": 0, "righiLeduc": 0, "magnetoresistance": 0, "color": "#73d8d0"
  },
  "notes": "Assumptions and validity.",
  "sources": [ { "url": "https://…", "properties": "Which values come from this source." } ]
}
```

- Values are in SI units: α in V/K and α′ in V/K². The editor displays them in µV/K and µV/K².
- rho, Cp, k and sigma must be positive. beta, alphaSlope and the four magnetic coefficients are optional and default to 0.
- The name has 1 to 200 characters, the colour is `#RRGGBB` (stored in lower case), and `referenceTemperature`, if present, must be 300.
- `format` and `version` must be as shown: files of another format are refused. A bare material object without the wrapper is also accepted.
- The format name stays `TE_2D_material`, so that TE_3D and the 2D application read the same files (the latter ignores the magnetic keys).

**Add material json** imports such a file (up to 64 KB). To offer a material in the library lists, give its file a `category` (one of the group names above, or a new one), place it in `lib/` and run `python lib/build_catalog.py`, which rewrites `lib/index.json` and `lib/catalog.js` (the copy used when `index.html` is opened from disk). Also update `app.libraryFallback` in `assets/app.js`, the list used when neither file can be read; the regression suite checks that it equals `lib/index.json`. The examples carry built-in copies of the materials they use: after editing one of those files, update its copy in `assets/defaults.json` (`fallbackMaterials`) and run `python assets/build_defaults.py`. The regression suite checks every copy against its file.

## Models, projects and exports

A project is a ZIP of JSON files. It always holds the model: geometry, materials, boundary conditions and solver settings, including the magnetic field and the Hall probes (`"version": 4`, scalar material values, 64 to 1024 steps per period). It may also hold results.

In the files each face has a short key; the application shows the faces by their normals:

| Key (`thermal.…`, `electrical.sourceSide`, `sinkSide`) | `left` | `right` | `bottom` | `top` | `back` | `front` |
|---|---|---|---|---|---|---|
| Face | −X | +X | −Y | +Y | −Z | +Z |

These keys of the model describe the thickness:

| Key | Meaning | With one layer |
|---|---|---|
| `nz` | layers across the thickness `depth` | 1 |
| `materialMap` | material of cell (i, j, k) at index (k·Ny + j)·Nx + i; i, j and k count along +x, +y and +z from the −X, −Y and −Z faces | Nx·Ny entries |
| `magneticFieldX`, `magneticFieldY` | in-plane field (T); `magneticField` stays Bz | 0 |
| `thermal.back`, `thermal.front` | conditions of the −Z and +Z faces | zero flux |
| `electrical.sourceRange2`, `sinkRange2` | second range of each electrode, as fractions | ignored |
| `hallProbes.plus.z`, `minus.z` | probe position along z, as a fraction of the thickness | ignored |

**Save project** (toolbar) is available whenever the inputs are valid and nothing is running:

- If the displayed results belong to the current inputs, it saves the complete project, the same file as **Save project / complete results ZIP** under Results → Export.
- Otherwise (nothing computed yet, or inputs edited since the run), it saves the model and settings only, and the status line says so. Such a project is like an example: share it, open it and run it.

Saving captures the model, results and view at the start of the save. Save, Run and the Example selector stay disabled while the archive is prepared. Other input edits remain possible; if made during saving, the completion message says those changes are not included. Successful saves and sweep-point selections restore the retained result's status after a recoverable UI error, while the original error remains in the session log.

**Import project** opens either kind. A project without results loads the model ready to run. A project with results restores:

- the model and all retained results;
- sweep points and the selected frequency;
- the probe, section, field, harmonic, representation, arrows and time position;
- the Bode settings, including the representation.

Results can be inspected and exported without recalculation, and the model can be edited and run again. Import the ZIP as downloaded. If it was extracted, zip the extracted folder again: a project whose files all sit in one top-level folder is accepted, whatever the folder name, and macOS `__MACOSX/` entries are ignored.

Only complete files of the current format open: a missing entry is an error that names it, and nothing is filled in. Projects of TE_3D and of other format versions are refused, and the current model and results then stay as they are.

Project ZIP contents:

- `project.json`: format metadata and, for a project with results, the selected frequency, the saved view and the Bode settings.
- Project without results: `model.json` and `README.txt`.
- Single run:
  - `model.json`, `results.json` (full precision, with the `warnings` of the result), `report.html`, `figures/*.svg` (in a volume each map has three files, `-xy`, `-xz` and `-yz`, the sections through the probe);
  - CSV files `nodes`, `cells`, `terminal`, `terminal_harmonics`, `histories/*` and `harmonics/*`. `nodes.csv` gives x, y and z of each node, `cells.csv` its layer k and height; Jz and qz columns and files exist only for volumes;
  - `manifest.json`, `README.txt`.
- Sweep:
  - `sweep-model.json`;
  - `sweep-status.json`, with the requested and retained frequencies and a copy of the Bode settings of `project.json`;
  - `bode.csv`, and `report.html` with the Bode summary followed by the selected frequency;
  - one `frequency-NNN/` folder per retained point, with `model.json`, `results.json`, the CSV files, `manifest.json` and `README.txt`. Only the folder of the selected frequency also holds `report.html` and `figures/*.svg`, which would otherwise add about 80 files per point;
  - `README.txt`.

Each `README.txt` of a result, and that of a project without results, also lists the warnings.

Import reads `project.json`, `model.json` and `results.json`, and of a sweep `project.json`, `sweep-model.json`, `sweep-status.json` and the `results.json` of each point. The other files are copies for reading and are not checked.

Export rules:

- Exports contain the computed model, not later input edits. After any input change, exports are disabled until the next run, including while browsing sweep points.
- Periodic results hold only the last saved complete cycle.
- Unconverged and stopped results stay labelled provisional, and importing never resumes a calculation.
- ZIP entries are Deflate-compressed by the browser (`CompressionStream`), which makes a project with results about four times smaller; an entry that does not shrink is stored. A browser without `CompressionStream` writes a stored archive, which imports the same way.

Import requirements:

- Import accepts project ZIPs containing `project.json` (format `TE_Lab_project`, version 4, kind `model`, `single` or `sweep`) with complete version-4 models. Project files are named `TE_Lab_<date>_<time>.zip`. Files are stored or Deflate-compressed. Deflate requires browser support for raw Deflate decompression.
- Encrypted, split and ZIP64 archives, and results ZIPs without `project.json`, are rejected.
- A sweep's saved frequency list must match its sweep settings to within rounding. Log-spaced frequencies can differ in the last digit between browsers; the saved values are used.
- Every material needs a colour written `#rrggbb` in lower case; other projects are refused. Only a material file may leave its colour out: it then gets the default colour.
- Limits: 2 GiB per archive, 256 MiB of JSON, and the retained-data budget.
- Archived HTML and scripts are never executed.

Other exports:

- **Full PDF report** opens a printable report; allow pop-ups, then choose **Save as PDF / Print**.
  - It covers model and convergence (including the linear solvers used), materials and boundary conditions, the terminal voltage and current spectra with the impedance and mean power, the Hall voltage when the field acts, the probe, the equations, and every field map in every representation (in a volume, on the three sections through the probe). Maps mark the electrodes and the Hall probes.
  - Sweep reports start with a Bode summary that follows the selected representation.
  - Reports use a fixed paper palette regardless of the interface theme.
- **Export results JSON**: the displayed result, or the whole sweep.
- **Spectrum CSV**: terminal voltage and current phasors from DC to 3ω (the current columns follow the voltage columns; `terminal_harmonics.csv` in the project ZIP has the same data).
- **Export Bode CSV**: see *Frequency sweeps and Bode analysis*.

## Limits

- Mesh: Nx ≥ 2, Ny ≥ 1, Nz ≥ 1. At most 25 000 nodes for a DC (steady) model with one layer, 500 000 for a DC volume, and 6400 for an AC (periodic) model or a sweep. For example, 78 × 78 × 78 for DC (493 039 nodes) and 17 × 17 × 17 for AC (5832 nodes). These limits are a practical choice, not a physical or numerical one: they keep a usual steady run below one minute and its memory below 4 GB. In Chrome, the thermoelectric leg with 493 039 nodes took 15 s and 2.6 GB, and 42 s and 3.7 GB in a magnetic field with every magnetic effect. Strong fields take longer at this size: about 60 s at a Hall angle of 5 and 3 minutes at 10, with 3.9 GB. A steady run solves one state; a periodic run solves and stores every time step of every cycle, so its run time and its stored data set the lower limit. They can be raised in `assets/defaults.json` (see *Constants*).
  - Indicative times for the thermoelectric leg with one layer: a steady run takes 0.2 s at 6300 nodes and 0.5 s at 25 000 nodes (0.3 s and 1.1 s with every magnetic effect). A periodic run with 64 steps takes 0.4 s per cycle at 1600 nodes and 1.3 s per cycle at 6300 nodes; with every magnetic effect, 0.7 s and 4 s per cycle.
  - Indicative times for the leg as a volume: a steady run takes 0.2 s at 6900 nodes, 0.7 s at 24 000, 1.5 s at 59 000, 3 s at 118 000 and 5.5 s at 205 000 (0.7 s, 2.2 s and 5 s for the first three with every magnetic effect). The contact-pad example takes 1.8 s on 38 × 38 × 38 cells (59 319 nodes). A run that ends without a stable steady state takes longer, because the block is followed in time first: about 5 s at 24 000 nodes and 30 s at 118 000. A periodic run with 64 steps takes 0.6 s per cycle at 2200 nodes and 1.6 s per cycle at 6200 nodes; at 2200 nodes with every magnetic effect, 3.5 s per cycle.
  - Keep the page in view during long runs: browsers slow down the workers of a hidden tab, about three times in Chrome.
  - One periodic result holds about 15 MB at 1600 nodes and 64 steps, and 60 MB at 6300 nodes; it grows in proportion to nodes × steps, and the 256 MiB estimate below rejects what does not fit (for example 6400 nodes with more than 192 steps per period, or sweeps of more than three points at 6400 nodes and 64 steps).
  - The limit of a mesh that is too large for AC is reported as an input error when an AC excitation is selected; the same mesh remains valid for DC.
- Shape of the elements: the page warns when the longest edge of the elements is more than 10⁵ times the shortest one. The conductances along the two edges differ by the square of this ratio, and double precision then may not resolve the potentials in poor materials. In tests with random mixtures in films of two and three layers, and with metal parts inside one another, all final potentials were right to 10⁻⁶ of the largest one up to this ratio. Beyond it some calculations stopped with a message, and from about 10⁶ a few gave wrong potentials without one. In a magnetic field, cross-sections of films with several elements across the thickness began to stop at a ratio of about 2·10⁴, and a few percent of them did near 10⁵; volumes did so very rarely. A thin film needs only one layer, for which the thickness does not count.
- Sizes: every positive size runs. The equations scale, and so does the solver: bars with elements from 1 nm to 100 m give the exact result to 10⁻¹². What a size means for the material is another matter, see *Unusual values*.
- 1 to 12 materials.
- Steps per period 64 to 1024; maximum cycles 3 to 1000; sweeps of 2 to 100 points.
- Retained periodic data for all sweep points together must fit an estimated 256 MiB.
- Electrical drive: at most 10⁶ A or 10⁶ V, the largest value of a result.
- Magnetic field: uniform and static, |B| at most 10 T, along z only with one layer. Magnetic coefficients are constant in field and temperature; the only field dependence of the resistivity is the m·B² term. Beyond the weak-field range (σ|R_H·B| > 0.3 or m·B² > 0.1, with σ at the temperatures that the model prescribes) the application warns.

### Unusual values

An unusual value never stops a run: you decide. Its field is marked in orange, and the warning appears above the steps before the run, at the top of **Results** after it, on the first page of the report, in `results.json` and in the `README.txt` of the saved project. The ranges are the same for every material, in `limits.usual` of `assets/defaults.json`; no material has limits of its own.

| Quantity | Usual | Warning |
|---|---|---|
| Edge of an element, side of the block | 100 nm to 10 cm | element below 1 nm, block above 1 m |
| Temperature: of fixed faces and ambients before a run, computed after it | 200 to 500 K | outside |
| Heat transfer coefficient h | up to 10⁵ W/(m²·K) | above |
| Heat flux of a face | up to 10⁷ W/m² | above |
| Frequency | up to 1 MHz | above |
| Computed current density | up to 10¹⁰ A/m² | above |
| ρ; Cp | 0.05 to 23 000 kg/m³; 1 to 15 000 J/(kg·K) | outside |
| k; σ at 300 K | 0.01 to 3000 W/(m·K); 10⁻²⁰ to 10⁸ S/m | outside |
| β; α; α′ | ±0.02 K⁻¹; ±3 mV/K; ±10 µV/K² | outside |
| R_H; N; S; m | ±1 m³/C; ±10⁻⁴ V/(K·T); ±1 T⁻¹; −0.1 to 10 T⁻² | outside |
| Figure of merit ZT = σα²T/k at 300 K | up to 3 | above |
| k against the heat L₀σT that the electrons alone carry, 300 K | at least about 0.8 | below 0.5 |
| Ratio of the largest k of the model to the smallest | up to 10⁹ | above |
| Hall angle divided by the number of elements across the current | up to 1 | above |
| Elements per thermal penetration depth √(k/(πfρCp)) | 4 | fewer than 2 |
| Width of a conductor against its skin depth, at the drive frequency | smaller | larger |
| Largest temperature swing of an AC run at 300 K | above 6·10⁻⁹ K | below |

Further warnings concern a linear law for σ close to its zero, a linear law for α that changes its sign within the temperatures of the model, the weak-field range, the shape of the elements, a missing thermal anchor, a contact path through an insulator, and an AC run without a stable steady state under its mean heat (after the run).

What the less obvious ones mean:

- **Size.** Between collisions electrons travel about [39 nm in copper](https://par.nsf.gov/servlets/purl/10349176), and the phonons that carry the heat in silicon about [300 nm](https://arxiv.org/pdf/1507.03422). In films and wires of that size k and σ are smaller than in the bulk: enter the values of the film. The application does not know them and warns only below 1 nm, where a solid is no continuum. Above 1 m the usual cause is a length typed in the wrong unit; lengths are entered in mm.
- **Material values.** The ranges hold for solids and gases near 300 K. A real material can lie outside: FeSb₂ reaches [−45 mV/K at 10 K](https://epljournal.edpsciences.org/10.1209/0295-5075/80/17008). A conductivity of 10²⁰ S/m is accepted too, with warnings. Two limits remain. No more than 10¹⁴ times the conductivity of another material on the current path can be resolved. And with a Seebeck coefficient the iteration cannot follow a figure of merit far beyond that of any material: the startup leg runs up to a ZT of about 100 under voltage control and 300 under current control, and stops with a message above; with α = 0 it runs at any conductivity.
- **Ratio of k.** A heat flux is a difference of temperatures, which are rounded to 16 digits. In layers in series the temperatures stay right, but the error of the flux is 3·10⁻⁶ at a ratio of 10⁹, up to 1 % at 10¹², and from about 10¹⁵ nothing of the flux is left or the run stops with a message.
- **Hall angle.** On a bar the Hall voltage was right to 0.04 % with a Hall angle of 1 per element across the bar, 0.6 % at 1.5 and 3 % at 2.
- **Skin depth.** At high frequency the current of a real conductor flows near its surface; the model has no induction and spreads it evenly. The width is the root of the product of the two smallest extents of the material.

The ranges without a source are estimates. Change them in `assets/defaults.json` (see *Constants*).

### Assumptions

- Bulk materials that obey Ohm's and Fourier's laws at every point, isotropic, without memory: no size effects, no ballistic transport.
- ρ, Cp and k do not depend on the temperature; σ and α follow linear laws given at 300 K. The magnetic coefficients are constant and describe weak fields.
- Nothing melts, changes its phase, expands or breaks: no latent heat, thermal stress, electrical breakdown or electromigration.
- Ideal interfaces, without electrical or thermal contact resistance.
- No capacitance, no inductance and no magnetic field of the current itself: no charging current, no skin effect. The external field is uniform and static.
- Heat leaves only through the six faces, by conduction, a given flux or h·(T − ambient) with constant h; no radiation, no convection inside the block.
- A rectangular block with equal elements and ideal, equipotential electrodes.
- An AC run is periodic with one frequency, and its state is that after all transients.

## Constants

Every adjustable constant is in `assets/defaults.json`, in SI units: the limits above, the solver tolerances, the thresholds of numerical noise, the display and interface settings, the startup model and the built-in copies of library materials. Its `notes` explain the less obvious ones. The messages, input ranges and notes of the page follow the file.

After an edit, run `python assets/build_defaults.py`. It writes `assets/defaults.js`, the copy that the page loads, because browsers do not let a page opened from disk read JSON files. Then raise the version tag in `index.html`. The regression suite fails if the two files differ. Several of its checks state the shipped values, so they need the same change.

The code keeps only numbers that are not settings: mathematical and unit factors, the coefficients of the BDF2 scheme, structural minimums (Nx ≥ 2, Nz ≥ 2 for a volume), file-format signatures, the inputs of the examples other than the startup one, and drawing coordinates.

## Tests

With Node.js 24 or newer, run `node tests/regression.cjs` (175 checks, about 30 seconds). The suite covers solver smoke cases and the terminal sign convention, an ideal Peltier leg against its analytic solution, convergence of the module example beyond its optimum current, electrode placement checks, cycle extrapolation and the terminal-voltage tolerance, worker encoding and decoding, spatial phasors, colour-scale ranges and the probe readout, display-state handling, projects with and without results, model and project version checks, projects in which one entry after the other is missing or null, examples that load as complete models, rejection of results ZIPs without `project.json`, malformed archive rejection, the material limit after runs, start-up of the full page scripts with the Example selector, agreement of the Solver-tab equations with the report guide, and, for the magnetic field: the banded direct solver, zero-field equivalence, the Hall bar and van der Pauw, Nernst, Ettingshausen and Righi–Leduc benchmarks, Onsager symmetry and the energy balance in a field, validation of the magnetic inputs, the Hall voltage in results, Bode rows, reports and CSV, the Hall-bar example, and the material library: every `lib/` file must parse and validate, and the built-in fallback copies must equal their files. It also covers the terminal current, power and impedance in results, reports and CSVs; Hall voltages reported only when the field acts; an exhausted cycle budget shown as an unconverged result rather than an error; validation after painting and filling; saved-view choices; Bode unwrapping across gaps and the real and imaginary CSV columns; current arrows at the phase of the terminal current; the linear-solver labels; `lib/catalog.js` against the files and as the library of a page opened from disk; consistent metal, silicon and germanium data; the 200-character name limit; optional startup scripts; the 256-step 3ω example; the Hall, p-Ge example; and the export menu, which closes after a choice, on Escape and on a click outside. Further checks cover sweep projects saved by another JavaScript engine (last-digit frequency differences), the thermal-anchor warning, the colour check and the depth check on import, projects zipped again in one folder, the Example selector after the browser restores another choice, DC models keeping their periodic settings, sweep archives with reports for the selected point only, exact unit-scaled inputs, throttled live-region updates, the shared display helpers and the fallback material list. Others cover Bode references when a sweep has unconverged points, projects zipped again under a code-page folder name, checkpoints decoded only when shown, worker errors that always arrive as text, DC models that keep the thermal AC values of inactive convection sides, DC results shown as one map, with captions that name nodal values rather than phasors, and the Current arrows checkbox greyed out when the displayed component carries no current. Another check covers current arrows hidden one by one below the noise floor, the 64 to 1024 steps per period of model validation, and inactive convection sides (h = 0), whose ambient value is not checked. Two checks cover the examples: the Cu / BiTe / Cu leg against the cooler energy balance (with the other examples keeping their own setups), and Joule heating with contacts against the parabola without substrate and the cosh fin profile with it. One check covers the displayed precision of fields, terminal quantities, harmonics and axis ticks. One check covers a strong Ettingshausen cooler, which must converge, and the second-law limit Z_E·T < 1 in validation, in solver messages and in its formula N²B²T/(ρ′κ). One check covers the weak-field warning, the cycle energy balance of periodic runs with and without a thermal anchor, and the magnetoresistance in the second-law limit. One check covers the node limits of steady and periodic models, sweeps and remeshing, and steady runs at 9801 nodes with and without a field. One check covers the explained electrical-solve error in a field, no material-map error when Nx or Ny is invalid, electrode bars drawn on exactly the solver's nodes, report plots of a converged cycle closed at t = 1/f, a one-point Bode plot, and rounding to a power of ten. One check covers range and material checks that build their messages only when they fail, report phases left blank for noise harmonics, a sweep model validated once rather than once per frequency, a second-law rejection made at once, the floor of the tightened conjugate-gradient tolerance, readable worker errors, built-in examples validated before they load, the status message when removing a material repaints cells, and the one copper of the examples. One check covers a strip of 4500 cells that needs more than 4000 conjugate-gradient iterations, the message of a solver that ran out of iterations, runs that are identical with and without checkpoints, unsafe property names rejected at any depth of an imported project, one range check per displayed result, and the extrapolation window of models without a thermal anchor. One check covers the same `cycleStartTime` in all exports, warning badges for stopped and unconverged states, `sweepReport` scale notes, `app.chart` margins and flat-signal padding, the format and the `referenceTemperature` of material JSON, `voltageFloor` phase blanking in CSV exports, inactive convection references with omitted `h`, `NaN`-safe `TE.heatColor`, independent `hallProbes` validation, and the `startup.js` null guard. A failing check is reported and the run continues; the summary counts failures and the exit code is nonzero. UI tests use DOM and canvas test doubles.

Three checks cover the limits, the unusual values and small signals: the largest field and drive; a warning for every property, size and condition outside its range, and none for the library and the examples; the warnings in results, on the page, in the report and in saved projects; and the mean temperature of AC runs from 1 Hz to 100 MHz at small currents against the DC result.

Two checks cover the paint-material selector: the grouped list of every library file, a library material that joins the model only when it is first used, reuse of a material the model already has, the 12-material limit and the last of several quick choices; and the common metals and alloys: categories, the Wiedemann–Franz ratio of each metal, and the thermocouple pairs.

Three checks cover the axes and the 3D view: the face names in the electrode, boundary, history and report texts, with no left, right, top, bottom, front or back in the interface and the examples; the viewing directions (+X toward the user, +Y right, +Z up), the visible faces, the cut and the drawn proportions; and the drawing on the three tabs, turned by pointer and keyboard.

Two checks cover reference values: the four benchmarks against their exact or published results, with the variants listed in *Benchmarks*; and the expected values of the narrow-contact, Joule 2ω and 3ω examples against their formulas.

Two checks cover the constants: `assets/defaults.js` against `assets/defaults.json`, no tolerance or limit written in the code, and a changed constant that reaches the validation, the messages, the page and the worker.

Two checks cover the steady iteration of volumes with mixing, against the plain one and near thermal runaway, and the 3D view of a result that has just replaced another.

Three checks cover stable steady states: bars cooled by convection at their ends against the exact solution, up to the largest current that has a steady state; no unstable state returned, for a bar beyond that current and for a plate with a hot channel; and periodic runs that start from the steady state under the mean heat of a cycle, also for the smallest signals.

Twenty-two checks cover insulating layers, thin films, time steps, remeshing and the heat through the faces: the open-circuit voltage across an insulating layer; a conductor between insulating layers against the series resistances, with the warning about leakage; layers, plates and irregular islands that are insulated from both contacts, against exact potentials, in every solver and with and without a field; insulated pads of several materials, side by side, covered and stacked, in thin films too, steady and periodic; floating plates of two materials, in which Seebeck voltages drive currents; random mixtures of conductors and insulators against exact potentials, which come from taking the nodes of the network out one by one, in every solver and at two or three temperatures one after the other; which groups of nodes count as enclosed conductors, and how many solves they take; elements far wider than thick, with their note and the messages, and a comb of leads made of them; a Peltier couple between copper-clad ceramic plates; starting values that are wrong inside an insulator; poor conductors inside glass, while the temperatures and the conductivities change; many metal grains in a poor conductor, and strong heating at large Hall angles, with BiCGStab against the banded LU; glass inside a metal film in a field; the current-density map of a good conductor in series with a poor one; films of 0.1 µm with several layers, with and without a field, in both solvers, and layers of 20 nm; one-layer legs at ZT above 1, and a leg without a stable state; the time steps next to a cycle jump; the temperatures at which the warnings judge the property laws, and a material that is only in the list; the elements and electrodes that remeshing changes; the heat through the faces against the Peltier and Joule heat; and the digits, the noise rules and the notes of the page and the report.

Fourteen checks cover the resolved thickness: one layer against nine frozen TE_3D results, volumes with uniform conditions along z against the planar result (steady and periodic), a rotated volume with its contacts and field, the Joule-heated cube, Hall fields and magnetoresistance for fields of any direction, banded LU against BiCGStab with multigrid and with incomplete LU, the −Z and +Z faces and the validation of volume inputs, the spreading resistance of a square pad, sections with contacts and probes, the section controls and painting through layers, the exports of a volume, a project round trip, and the couple and contact-pad examples. Three more check the multigrid solver: difficult systems and the thermoelectric module against the banded LU, and a 1 µm film resolved through its thickness against one layer.

Six checks cover the compiled kernel, the faster periodic runs and the parallel sweep: the kernel belongs to its source, is really used and agrees with JavaScript on every kind of model; the multigrid solver is checked in both forms; a kernel that fails to start or runs out of memory leaves the work to JavaScript; a planar model in a field gives the same result with BiCGStab as with the banded LU; a 200 Hz run whose transient spans many cycles converges within 12; and sweep points computed alone, in any order, equal those of the sweep.

The frozen results are in `tests/te3d_reference.json`. `node tests/make_reference.cjs <path to a TE_3D checkout>` renews them from the parent program; run it only when TE_3D itself changes.

Some checks cover fixed temperatures against the operating range, the four-terminal measurement in reports, successful mesh history, busy-state cleanup on every calculation exit, and material loads that finish during a calculation.

Additional checks cover insulator gaps in current/open-circuit solves with and without a magnetic field, shared-node and electrode connectivity, tiny Cartesian Bode values and invalid references, asynchronous save snapshots and failure cleanup, recoverable error logging, thin-strip probe labels, model equality across key orders, and convection ambient temperatures outside the solid's operating envelope. Convection ambient values do not extend the range in which solid material laws must be valid; actual solid temperatures and properties remain checked at runtime.

Run `node tests/browser.cjs` for the full-page Chromium smoke suite (14 checks). It uses an installed Chrome, Edge or Chromium, Node 24, a temporary browser profile and a local HTTP server; no npm packages are required. Set `TE_BROWSER` to the browser executable if it is not found automatically. Additional Chromium flags can be passed after the command. It checks the complete script list, native labels and rebuilt tooltips, library cache revalidation, blocked storage and system themes, validation and history, the busy cursor and editing lock with Stop available, worker failures and page-exit cleanup, a real AC sweep, URL autorun through a worker, accessibility and reflow, painting with a library material chosen on the Geometry tab, the 3D view on its three tabs with its buttons, drag, keys and cut, and a 3D example with its section controls, a project round trip and the return to one layer. It also saves and opens projects of a DC, an AC, a volume and a sweep example, and compares the model, results, view and Bode settings; checks that a new example and a run that fails clear the results, with the 3D view; and measures that the map and the 3D view have one size, that panels and texts take the whole width of the page, and that each value above the maps stays on one line.
