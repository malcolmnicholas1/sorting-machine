import { useState } from 'react'
import { FinalDesignSorterScene } from '../scenes/FinalDesignSorter.jsx'
import { PrototypeStage } from './PrototypeStage.jsx'

const BASE = import.meta.env.BASE_URL || '/'

const FINAL_CAMERA_PRESETS = [
  { id: 'overview', label: 'OVERVIEW' },
  { id: 'hopper', label: 'HOPPER · JENSON' },
  { id: 'conveyor', label: 'CONVEYOR · VIAAN' },
  { id: 'sensor', label: 'SENSOR & PI · MERCURY' },
  { id: 'collector', label: 'COLLECTOR · MERCURY' },
  { id: 'frame', label: 'FRAME · NATE' },
]

const DESIGN_SUMMARY_ROWS = [
  {
    id: 'subsystem-hopper',
    subsystem: 'Shape Feed Hopper',
    designer: 'Jenson',
    badgeClass: 'border-sky-400/40 bg-sky-400/15 text-sky-200',
    stage: '01 · Intake & Singulation',
    role: 'Stores randomized cubes, spheres, and pyramids and feeds them one at a time onto the belt.',
    specs: 'Angled gravity funnel, singulating throat gate, low-friction discharge ramp',
  },
  {
    id: 'subsystem-conveyor',
    subsystem: 'Conveyor Belt',
    designer: 'Viaan',
    badgeClass: 'border-emerald-400/40 bg-emerald-400/15 text-emerald-200',
    stage: '02 · Transport & Delivery',
    role: 'Moves each shape steadily from the hopper through the sensor cage and drops it into the collector.',
    specs: 'Continuous slow matte belt, centered side guides, predictable travel-delay timing',
  },
  {
    id: 'subsystem-sensor-computer',
    subsystem: 'Sensor Cage & Computer Box',
    designer: 'Mercury',
    badgeClass: 'border-amber-400/40 bg-amber-400/15 text-amber-200',
    stage: '03 · Optical Housing & Compute',
    role: 'Mounts the Pi Zero Camera in a shaded side-profile tunnel and protects the Raspberry Pi Zero.',
    specs: '3D-printed 100×100×100 mm tunnel (20×20 mm lens window) + 35×60×20 mm Pi enclosure',
  },
  {
    id: 'subsystem-collector',
    subsystem: 'Motorized Collector Trolley',
    designer: 'Mercury',
    badgeClass: 'border-amber-400/40 bg-amber-400/15 text-amber-200',
    stage: '04 · Active Bin Positioning',
    role: 'Shifts 3 open-top boxes left/right beneath the belt drop point using a stepper-driven rack & pinion.',
    specs: '150×100×5 mm flatbed + Mod-2 rack, 16T pinion (28BYJ-48), 300 mm interlocking rails, 3× 50 mm bins',
  },
  {
    id: 'subsystem-frame',
    subsystem: 'Machine Frame',
    designer: 'Nate',
    badgeClass: 'border-violet-400/40 bg-violet-400/15 text-violet-200',
    stage: '05 · Structural Integration',
    role: 'Unites the hopper, conveyor, sensor cage, computer box, and lower collector rails into one rigid machine.',
    specs: 'Elevated conveyor deck, fixed camera/Pi mounts, open lower bay for 300 mm rail clearance',
  },
  {
    id: 'subsystem-software',
    subsystem: 'Vision & Control Software',
    designer: 'Jack',
    badgeClass: 'border-cyan-400/40 bg-cyan-400/15 text-cyan-200',
    stage: '06 · Detection & Actuation',
    role: 'Classifies each shape from side-profile silhouettes and commands the stepper motor to align the right box.',
    specs: 'Python + OpenCV on Raspberry Pi Zero (ARMv6), Virtual Tripwire, multi-frame voting, GPIO stepper control',
  },
]

const COLLECTOR_STL_PARTS = [
  { file: 'flatbed_with_rack.stl', qty: '1×', size: '150.0 × 108.5 × 11.0 mm', desc: '5 mm flatbed deck, 3 mm lips (three 46×94 mm bays), integrated Module 2.0 rack & underside alignment grooves' },
  { file: 'collector_box.stl', qty: '3×', size: '45.2 × 93.2 × 50.0 mm', desc: '5 cm tall open-top sorting bin (2 mm walls & floor, 0.4 mm drop-in clearance per side)' },
  { file: 'axle_mount.stl', qty: '2×', size: '14.0 × 90.0 × 18.5 mm', desc: 'Single-piece twin-fork axle carrier that glues straight onto the flatbed underside' },
  { file: 'axle_rod.stl', qty: '2×', size: '5.0 × 90.0 × 4.6 mm', desc: '5 mm diameter axle rod with 0.4 mm flat bottom for strong horizontal printing' },
  { file: 'wheel.stl', qty: '4×', size: '19.0 × 19.0 × 8.0 mm', desc: 'Flanged train-style wheel (15 mm tread, 19 mm inner flange, 5.6 mm free-spinning bore)' },
  { file: 'pinion_gear.stl', qty: '1×', size: '35.5 × 35.5 × 8.0 mm', desc: '16-tooth Module 2.0 involute pinion gear with 28BYJ-48 double-flat shaft press-fit bore' },
  { file: 'rail_section_left.stl', qty: '1×', size: '158.0 × 100.0 × 14.0 mm', desc: 'Left 150 mm twin-rail track half with 8 mm male dovetails, end-stop bumper & motor-mount socket' },
  { file: 'rail_section_right.stl', qty: '1×', size: '150.0 × 100.0 × 14.0 mm', desc: 'Right 150 mm twin-rail track half with female dovetail sockets, end-stop bumper & motor-mount socket' },
  { file: 'motor_mount_28byj48.stl', qty: '1×', size: '48.0 × 58.0 × 23.0 mm', desc: 'Vertical 28BYJ-48 cradle with rear wire-box exit slot, M3 screw holes & twin dovetails locking the track seam' },
]

function DesignerPill({ designer, badgeClass }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium tracking-wide ${badgeClass}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
      Designed by {designer}
    </span>
  )
}

function SpecList({ items }) {
  return (
    <dl className="mt-5 grid gap-3 sm:grid-cols-2">
      {items.map(({ term, detail }) => (
        <div key={term} className="rounded-xl border border-white/10 bg-slate-950/60 px-3.5 py-2.5">
          <dt className="font-mono text-[10px] uppercase tracking-[0.16em] text-slate-400">{term}</dt>
          <dd className="mt-1 text-sm font-medium text-slate-100">{detail}</dd>
        </div>
      ))}
    </dl>
  )
}

export function FinalDesignSection({ expanded, anyExpanded, onExpand, onClose }) {
  const [cameraPreset, setCameraPreset] = useState('overview')

  return (
    <section id="final-design" aria-labelledby="final-design-heading" className="border-b border-white/10 bg-slate-950/40">
      <div className="mx-auto max-w-7xl px-6 py-24 lg:px-10">
        {/* Section Header */}
        <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <p className="font-mono text-xs tracking-[0.22em] text-amber-300">FINAL DESIGN · PRODUCTION MACHINE</p>
            <h2 id="final-design-heading" className="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">
              Final Design
            </h2>
            <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
              After comparing mechanical and vision-guided concepts, Team Time Bros converged on a modular,
              side-profile computer-vision sorting machine with a motorized rack-and-pinion collector trolley. Every
              teammate owns a dedicated subsystem that locks together into one unified build.
            </p>
          </div>
          <div className="rounded-2xl border border-amber-300/25 bg-amber-300/10 px-4 py-3 font-mono text-xs text-amber-100">
            <span className="block text-[10px] tracking-[0.2em] text-amber-300">END-TO-END FLOW</span>
            Hopper → Conveyor → Sensor Cage &amp; Pi Zero → Rack &amp; Pinion Collector
          </div>
        </div>

        {/* Interactive 3D Assembly loaded directly from the team's real STL files */}
        <PrototypeStage
          id="final-design-3d"
          eyebrow="TEAM TIME BROS · FINAL DESIGN (LIVE CAD STLs)"
          title="Complete Sorting Machine · All 5 Designers Integrated"
          statusLabel="REAL STL CAD ACTIVE"
          secondaryStatus="11 PRINTABLE STL PARTS"
          accent="cyan"
          bgClass="bg-[#070d18]"
          heightClass="h-[580px] lg:h-[700px]"
          expanded={expanded}
          anyExpanded={anyExpanded}
          onExpand={onExpand}
          onClose={onClose}
          subHeader={
            <>
              <span className="mr-1 hidden font-mono text-[9px] tracking-widest text-slate-400 sm:inline">
                INSPECT:
              </span>
              {FINAL_CAMERA_PRESETS.map((preset) => {
                const active = cameraPreset === preset.id
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setCameraPreset(preset.id)}
                    className={`rounded-md border px-2 py-1 font-mono text-[9px] tracking-wider transition ${
                      active
                        ? 'border-cyan-300 bg-cyan-300/20 text-cyan-100'
                        : 'border-white/10 bg-slate-950/65 text-slate-300 hover:border-cyan-300/45 hover:text-cyan-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                )
              })}
            </>
          }
          leftHud={
            <>
              <span className="text-cyan-300">FINAL ARCHITECTURE</span>
              <br />
              JENSON HOPPER → VIAAN BELT → MERCURY CAGE &amp; TROLLEY · NATE FRAME · JACK CV
            </>
          }
          rightHud={
            <>
              <span className="text-white">LIVE STL GEOMETRY</span>
              <br />
              SENSOR CAGE + PI BOX + 9-PART RACK &amp; PINION COLLECTOR
              <br />
              DRAG TO ORBIT · SCROLL TO ZOOM
            </>
          }
        >
          <FinalDesignSorterScene activePreset={cameraPreset} />
        </PrototypeStage>

        {/* Responsive Designers & Subsystems Summary Table */}
        <div className="mt-16">
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <p className="font-mono text-xs tracking-[0.2em] text-cyan-300">TEAM OWNERSHIP</p>
              <h3 id="final-design-table-caption" className="mt-1 text-2xl font-semibold tracking-tight">
                Final Design Summary &amp; Designers
              </h3>
            </div>
            <p className="text-sm text-slate-400">
              Select any subsystem to jump straight to its technical details and CAD files.
            </p>
          </div>

          <div
            tabIndex={0}
            role="region"
            aria-labelledby="final-design-table-caption"
            className="final-table-wrapper rounded-2xl border border-white/10 bg-slate-900/65 shadow-xl shadow-slate-950/30 focus:outline-2 focus:outline-cyan-300"
          >
            <table className="final-design-table w-full text-left text-sm">
              <caption className="sr-only">
                Team Time Bros Final Design subsystems, responsible designers, roles, and specifications
              </caption>
              <thead>
                <tr className="border-b border-white/10 bg-slate-950/90 font-mono text-[11px] uppercase tracking-[0.16em] text-slate-300">
                  <th scope="col" className="px-4 py-3.5">Subsystem</th>
                  <th scope="col" className="px-4 py-3.5">Designer</th>
                  <th scope="col" className="px-4 py-3.5">Pipeline Stage</th>
                  <th scope="col" className="px-4 py-3.5">Responsibility</th>
                  <th scope="col" className="px-4 py-3.5">Key Specifications</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10 text-slate-200">
                {DESIGN_SUMMARY_ROWS.map((row) => (
                  <tr key={row.id} className="transition hover:bg-white/[0.03]">
                    <th scope="row" className="px-4 py-4 font-semibold text-white">
                      <a href={`#${row.id}`} className="underline decoration-cyan-400/50 underline-offset-4 hover:text-cyan-200">
                        {row.subsystem}
                      </a>
                    </th>
                    <td className="px-4 py-4">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 font-mono text-xs font-semibold ${row.badgeClass}`}
                      >
                        {row.designer}
                      </span>
                    </td>
                    <td className="px-4 py-4 font-mono text-xs text-slate-300">{row.stage}</td>
                    <td className="px-4 py-4 text-slate-300">{row.role}</td>
                    <td className="px-4 py-4 text-slate-400">{row.specs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Detailed Subsystem Breakdowns */}
        <div className="mt-16 space-y-8">
          <div>
            <p className="font-mono text-xs tracking-[0.2em] text-cyan-300">SUBSYSTEM DEEP DIVES</p>
            <h3 className="mt-1 text-2xl font-semibold tracking-tight">Detailed Design Specifications</h3>
          </div>

          {/* 1. Mercury — Sensor Cage & Computer Box */}
          <article
            id="subsystem-sensor-computer"
            className="scroll-mt-8 rounded-3xl border border-amber-300/20 bg-slate-900/65 p-6 shadow-xl shadow-slate-950/25 lg:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] tracking-[0.2em] text-amber-300">01 · OPTICAL TUNNEL &amp; COMPUTE HOUSING</p>
                <h3 className="mt-1 text-2xl font-semibold text-white">Sensor Cage &amp; Computer Box</h3>
              </div>
              <DesignerPill designer="Mercury" badgeClass="border-amber-400/40 bg-amber-400/15 text-amber-200" />
            </div>

            <p className="mt-4 max-w-4xl text-base leading-7 text-slate-300">
              Designed by <strong className="text-white">Mercury</strong>, these two custom 3D-printed housings mount
              the vision hardware directly to the conveyor and frame. The <strong className="text-white">Sensor Cage</strong>{' '}
              (<code>sensor_cage.stl</code>) forms a 10 cm three-sided inspection tunnel straddling Viaan’s conveyor belt:
              its solid roof and far wall shield the camera from gym and tournament-hall glare, while a precision
              centered 20 × 20 mm side-profile cutout holds the Raspberry Pi Zero Camera level with the belt so cubes,
              spheres, and pyramids produce unmistakable silhouettes. Right beside it on Nate’s frame, the{' '}
              <strong className="text-white">Computer Box</strong> (<code>computer_box.stl</code>) cradles the Raspberry
              Pi Zero and PiWiHub inside a compact 35 × 60 × 20 mm open-top, open-front tray that keeps the CSI camera
              ribbon, USB hub, and power leads unobstructed.
            </p>

            <SpecList
              items={[
                { term: 'Sensor Cage Footprint', detail: '100 × 100 × 100 mm inverted-U tunnel (1 mm side walls, 2 mm roof)' },
                { term: 'Side-Profile Camera Cutout', detail: '20 × 20 mm centered window (Z = 40–60 mm) facing solid backdrop wall' },
                { term: 'Computer Box Footprint', detail: '35 × 60 × 20 mm open-top, open-front Pi Zero + PiWiHub slide tray' },
                { term: 'Computer Box Wall Spec', detail: '1 mm side walls, 2 mm floor & back wall (39.1 cm³ + 7.5 cm³ print vol.)' },
              ]}
            />

            <div className="mt-6 grid gap-5 md:grid-cols-2">
              <figure className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/75">
                <img
                  src={`${BASE}previews/03_sensor_cage.png`}
                  alt="3D CAD render of Mercury's 100 by 100 by 100 mm sensor cage showing the 20 by 20 mm side camera window"
                  width={900}
                  height={650}
                  loading="lazy"
                  className="h-auto w-full object-cover"
                />
                <figcaption className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-slate-300">
                  <span>
                    <strong className="text-white">Sensor Cage</strong> · Mercury · <code>sensor_cage.stl</code>
                  </span>
                  <a
                    href={`${BASE}stl/sensor_cage.stl`}
                    download="sensor_cage.stl"
                    className="rounded-md border border-amber-300/40 bg-amber-300/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200 transition hover:bg-amber-300 hover:text-slate-950"
                  >
                    Download STL
                  </a>
                </figcaption>
              </figure>

              <figure className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/75">
                <img
                  src={`${BASE}previews/04_computer_box.png`}
                  alt="3D CAD render of Mercury's 35 by 60 by 20 mm open-front Raspberry Pi Zero computer box enclosure"
                  width={900}
                  height={650}
                  loading="lazy"
                  className="h-auto w-full object-cover"
                />
                <figcaption className="flex items-center justify-between gap-3 border-t border-white/10 px-4 py-3 text-xs text-slate-300">
                  <span>
                    <strong className="text-white">Computer Box</strong> · Mercury · <code>computer_box.stl</code>
                  </span>
                  <a
                    href={`${BASE}stl/computer_box.stl`}
                    download="computer_box.stl"
                    className="rounded-md border border-amber-300/40 bg-amber-300/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200 transition hover:bg-amber-300 hover:text-slate-950"
                  >
                    Download STL
                  </a>
                </figcaption>
              </figure>
            </div>
          </article>

          {/* 2. Mercury — Motorized Rack & Pinion Collector Trolley */}
          <article
            id="subsystem-collector"
            className="scroll-mt-8 rounded-3xl border border-amber-300/20 bg-slate-900/65 p-6 shadow-xl shadow-slate-950/25 lg:p-8"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-mono text-[11px] tracking-[0.2em] text-amber-300">02 · MOTORIZED 3-BIN SORTING COLLECTOR</p>
                <h3 className="mt-1 text-2xl font-semibold text-white">Rack &amp; Pinion Collector Trolley</h3>
              </div>
              <DesignerPill designer="Mercury" badgeClass="border-amber-400/40 bg-amber-400/15 text-amber-200" />
            </div>

            <p className="mt-4 max-w-4xl text-base leading-7 text-slate-300">
              Also designed by <strong className="text-white">Mercury</strong>, the Collector sits directly beneath the
              discharge end of Viaan’s conveyor belt and catches every falling object inside its matching bin. A{' '}
              <strong className="text-white">150 × 100 × 5 mm flatbed</strong> with 3 mm thick, 6 mm tall outer lips and
              internal dividers forms three dedicated bays holding removable <strong className="text-white">5 cm tall open-top boxes</strong>{' '}
              (Cubes, Spheres, and Pyramids). An integrated <strong className="text-white">Module 2.0 gear rack</strong>{' '}
              extends 8.5 mm along one 150 mm side edge and meshes with a 16-tooth involute pinion gear mounted on a{' '}
              <strong className="text-white">28BYJ-48 stepper motor</strong>. Underneath, two glue-on twin-fork axle
              mounts carry four flanged train-style wheels rolling smoothly along a{' '}
              <strong className="text-white">300 mm interlocking twin-rail track</strong> (split into two 150 mm
              dovetail-joined sections to fit any standard 3D printer bed), keeping 26 mm of spare rack engagement even
              when positioning the outermost boxes under the drop zone.
            </p>

            <SpecList
              items={[
                { term: 'Flatbed + Integrated Rack', detail: '150 × 100 × 5 mm deck (+8.5 mm Mod-2.0 rack) with three 46 × 94 mm bays' },
                { term: '3 Open-Top Boxes', detail: '45.2 × 93.2 × 50 mm tall (2 mm walls, 0.4 mm drop-in clearance/side)' },
                { term: 'Drive Mechanism', detail: '28BYJ-48 stepper + 16T Mod-2.0 involute pinion (~100.5 mm travel / rev)' },
                { term: 'Rails, Wheels & Axles', detail: 'Two 150 mm dovetail rail halves (300 mm total), 15/19 mm flanged wheels, glue-on twin-fork axle mounts' },
              ]}
            />

            <div className="mt-6 grid gap-5 lg:grid-cols-2">
              <figure className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/75">
                <img
                  src={`${BASE}previews/01_assembly_isometric.png`}
                  alt="Isometric CAD render of Mercury's assembled collector trolley showing 3 colored boxes, flatbed with rack, pinion gear, 28BYJ-48 motor mount, and interlocking rails"
                  width={1280}
                  height={820}
                  loading="lazy"
                  className="h-auto w-full object-cover"
                />
                <figcaption className="border-t border-white/10 px-4 py-3 text-xs text-slate-300">
                  <strong className="text-white">Drive-Side Isometric Assembly</strong> · 3 removable 50 mm bins seated
                  in the flatbed bays with rack, 16T pinion, and 28BYJ-48 cradle bridging the track seam.
                </figcaption>
              </figure>

              <figure className="overflow-hidden rounded-2xl border border-white/10 bg-slate-950/75">
                <img
                  src={`${BASE}previews/02_technical_views.png`}
                  alt="Four-panel engineering view of Mercury's collector trolley showing top rack-pinion mesh, end elevation alignment, mechanical bay layout, and all 9 printable STL parts"
                  width={1800}
                  height={1120}
                  loading="lazy"
                  className="h-auto w-full object-cover"
                />
                <figcaption className="border-t border-white/10 px-4 py-3 text-xs text-slate-300">
                  <strong className="text-white">Engineering Views &amp; Print Plate</strong> · Top meshing check, true
                  end-elevation Z-alignment (`Z = 27.5–32.5 mm`), and all 9 flat-printing Tinkercad STL parts.
                </figcaption>
              </figure>
            </div>

            {/* Accessible Native <details> STL Parts & Downloads Drawer */}
            <details className="final-disclosure mt-6 rounded-2xl border border-white/10 bg-slate-950/60">
              <summary className="px-4 py-3.5 font-mono text-xs font-semibold tracking-wider text-amber-200">
                Download All 9 Collector STL Parts (Tinkercad-ready, mm scale)
              </summary>
              <div className="border-t border-white/10 px-4 pb-4 pt-3">
                <ul className="divide-y divide-white/10 text-sm">
                  {COLLECTOR_STL_PARTS.map((part) => (
                    <li key={part.file} className="flex flex-wrap items-center justify-between gap-3 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="font-mono text-xs font-semibold text-white">{part.file}</code>
                          <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                            Print {part.qty}
                          </span>
                          <span className="font-mono text-[11px] text-slate-400">{part.size}</span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-400">{part.desc}</p>
                      </div>
                      <a
                        href={`${BASE}stl/${part.file}`}
                        download={part.file}
                        className="shrink-0 rounded-md border border-amber-300/35 bg-amber-300/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-amber-200 transition hover:bg-amber-300 hover:text-slate-950"
                      >
                        Download
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </details>
          </article>

          {/* 3 & 4. Jenson's Hopper + Viaan's Conveyor Belt */}
          <div className="grid gap-8 lg:grid-cols-2">
            <article
              id="subsystem-hopper"
              className="scroll-mt-8 rounded-3xl border border-sky-400/20 bg-slate-900/65 p-6 shadow-xl shadow-slate-950/25 lg:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.2em] text-sky-300">03 · RANDOMIZED INTAKE</p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">Shape Feed Hopper</h3>
                </div>
                <DesignerPill designer="Jenson" badgeClass="border-sky-400/40 bg-sky-400/15 text-sky-200" />
              </div>

              <p className="mt-4 text-base leading-7 text-slate-300">
                Designed by <strong className="text-white">Jenson</strong>, the Hopper accepts a randomized batch of
                cubes, spheres, and pyramids at the start of each Destination Imagination run and meters them onto
                Viaan’s conveyor belt cleanly in single file. Sloped funnel walls prevent bridging and jamming, while a
                tuned discharge throat spaces each object out so Jack’s camera always sees one clean silhouette inside
                Mercury’s sensor cage at a time.
              </p>

              <SpecList
                items={[
                  { term: 'Primary Function', detail: 'Bulk random intake → single-file object feed' },
                  { term: 'Anti-Jam Geometry', detail: 'Steep angled chute walls & singulation exit gate' },
                  { term: 'Belt Handoff', detail: 'Drops gently onto the upstream center of Viaan’s belt' },
                  { term: 'Mounting Interface', detail: 'Bolts directly onto the upstream deck of Nate’s frame' },
                ]}
              />
            </article>

            <article
              id="subsystem-conveyor"
              className="scroll-mt-8 rounded-3xl border border-emerald-400/20 bg-slate-900/65 p-6 shadow-xl shadow-slate-950/25 lg:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.2em] text-emerald-300">04 · LINEAR TRANSPORT</p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">Conveyor Belt</h3>
                </div>
                <DesignerPill designer="Viaan" badgeClass="border-emerald-400/40 bg-emerald-400/15 text-emerald-200" />
              </div>

              <p className="mt-4 text-base leading-7 text-slate-300">
                Designed by <strong className="text-white">Viaan</strong>, the Conveyor Belt links the entire sorting
                pipeline together—carrying each object steadily out of Jenson’s hopper, straight through Mercury’s
                100 mm sensor cage inspection zone, and off the discharge roller directly into Mercury’s collector
                trolley below. Running at a steady, controlled speed gives Jack’s software 3–5 crisp frames per object
                and a reliable travel window for the stepper trolley to reach the target bay before the object drops.
              </p>

              <SpecList
                items={[
                  { term: 'Motion Profile', detail: 'Continuous slow belt speed for blur-free vision capture' },
                  { term: 'Alignment Guides', detail: 'Low side rails keep shapes centered in camera focal plane' },
                  { term: 'Optical Contrast', detail: 'Matte belt surface paired with shaded sensor tunnel' },
                  { term: 'Discharge Drop', detail: 'Overhangs center of Mercury’s 300 mm collector rails' },
                ]}
              />
            </article>
          </div>

          {/* 5 & 6. Nate's Machine Frame + Jack's Vision & Control Software */}
          <div className="grid gap-8 lg:grid-cols-2">
            <article
              id="subsystem-frame"
              className="scroll-mt-8 rounded-3xl border border-violet-400/20 bg-slate-900/65 p-6 shadow-xl shadow-slate-950/25 lg:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.2em] text-violet-300">05 · STRUCTURAL CHASSIS</p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">Unified Machine Frame</h3>
                </div>
                <DesignerPill designer="Nate" badgeClass="border-violet-400/40 bg-violet-400/15 text-violet-200" />
              </div>

              <p className="mt-4 text-base leading-7 text-slate-300">
                Designed by <strong className="text-white">Nate</strong>, the Machine Frame holds every single piece
                together into one rigid, transportable sorting machine. Its elevated upper deck locks Jenson’s hopper,
                Viaan’s conveyor belt, and Mercury’s sensor cage and computer box in repeatable alignment so camera
                calibration never drifts between practice and tournament runs. Underneath the discharge end, an open
                lower bay anchors Mercury’s 300 mm collector rails with full travel clearance and unobstructed visual
                access for DI appraisers to inspect the three sorted bins.
              </p>

              <SpecList
                items={[
                  { term: 'Upper Deck', detail: 'Supports hopper, conveyor rollers & sensor cage rigidly' },
                  { term: 'Electronics Shelf', detail: 'Side mount for Mercury’s computer box near camera ribbon' },
                  { term: 'Lower Collector Bay', detail: 'Level base anchoring the 300 mm rails & 28BYJ-48 mount' },
                  { term: 'Portability & Visibility', detail: 'Single integrated rig with open front view of sorted bins' },
                ]}
              />
            </article>

            <article
              id="subsystem-software"
              className="scroll-mt-8 rounded-3xl border border-cyan-400/20 bg-slate-900/65 p-6 shadow-xl shadow-slate-950/25 lg:p-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] tracking-[0.2em] text-cyan-300">06 · COMPUTER VISION &amp; ACTUATION</p>
                  <h3 className="mt-1 text-2xl font-semibold text-white">Vision &amp; Sorting Control Software</h3>
                </div>
                <DesignerPill designer="Jack" badgeClass="border-cyan-400/40 bg-cyan-400/15 text-cyan-200" />
              </div>

              <p className="mt-4 text-base leading-7 text-slate-300">
                Designed and coded by <strong className="text-white">Jack</strong>, the sorting software runs on the{' '}
                <strong className="text-white">Raspberry Pi Zero</strong> (architected to test live on macOS first and
                deploy unmodified to ARMv6 Pi OS Lite). Using OpenCV side-profile silhouettes captured through Mercury’s
                sensor cage, a software <strong className="text-white">Virtual Tripwire</strong> tracks each object as it
                enters the center ROI, extracts five scale-invariant geometric features, takes a{' '}
                <strong className="text-white">3–5 frame majority vote</strong> to classify{' '}
                <strong className="text-white">Cube</strong>, <strong className="text-white">Sphere</strong>, or{' '}
                <strong className="text-white">Pyramid</strong>, and drives the 28BYJ-48 stepper motor to align the
                matching collector box beneath the belt drop point before the shape falls.
              </p>

              <SpecList
                items={[
                  { term: 'Compute Platform', detail: 'Raspberry Pi Zero (ARMv6) + PiWiHub + Pi Zero Camera (320×240)' },
                  { term: 'Geometric Features', detail: 'Extent, Taper Ratio, Circularity, Solidity & Polygon Vertices' },
                  { term: 'Noise Immunity', detail: 'Virtual Tripwire ROI + multi-frame majority voting & auto-calibration' },
                  { term: 'Trolley Control', detail: 'GPIO stepper positioning for Bay 1 (Cube), Bay 2 (Sphere), Bay 3 (Pyramid)' },
                ]}
              />
            </article>
          </div>
        </div>
      </div>
    </section>
  )
}
