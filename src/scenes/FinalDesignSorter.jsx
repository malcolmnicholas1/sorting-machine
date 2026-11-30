import { Html, OrbitControls, PerspectiveCamera } from '@react-three/drei'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js'
import { Conveyor } from '../components/Conveyor.jsx'
import { Shape } from '../components/Shape.jsx'
import { useSimulationFrame } from '../components/useSimulationFrame.js'

// Scale: 1 mm in CAD STL = 0.015 Three.js scene units (100 mm = 1.50 units)
const MM = 0.015

// Collector assembly CAD origin placed directly beneath conveyor discharge end
// Mapping CAD (x_cad, y_cad, z_cad) -> World:
//   X_world = COLLECTOR_ORIGIN_X + (y_cad - 50) * MM
//   Y_world = COLLECTOR_BASE_Y + z_cad * MM
//   Z_world = (x_cad - 150) * MM
const COLLECTOR_ORIGIN_X = 3.18
const COLLECTOR_BASE_Y = 0.0

// Conveyor & sensor tunnel alignment
const CONVEYOR_CENTER_X = -0.55
const CONVEYOR_LEN = 6.2
const CONVEYOR_Y = 2.28
const BELT_ITEM_Y = CONVEYOR_Y + 0.36
const HOPPER_X = -3.45
const SENSOR_X = -0.35
const DISCHARGE_X = CONVEYOR_CENTER_X + CONVEYOR_LEN / 2 - 0.1

const CAMERA_PRESETS = {
  overview: { position: [7.6, 5.4, 8.6], target: [0.3, 1.8, 0.1] },
  hopper: { position: [-2.4, 4.4, 4.4], target: [HOPPER_X, 2.9, 0] },
  conveyor: { position: [-0.4, 4.2, 5.4], target: [CONVEYOR_CENTER_X, 2.35, 0] },
  sensor: { position: [0.4, 3.6, 4.1], target: [SENSOR_X, 2.85, 0.35] },
  collector: { position: [6.4, 2.5, 4.1], target: [COLLECTOR_ORIGIN_X + 0.25, 0.72, 0.0] },
  frame: { position: [-5.8, 4.3, 6.8], target: [0.1, 1.6, 0.1] },
}

// 3 sorted shape classes -> exact collector bay center offsets along CAD X (mm)
// Bay 1 center = 26 mm, Bay 2 center = 75 mm, Bay 3 center = 124 mm
// To align Bay center with drop point (X_cad = 150 mm), trolleyX = 150 - bayCenter
const SHAPE_SPECS = {
  cube: {
    type: 'cube',
    label: 'CUBE',
    bayLabel: 'BAY 1 · CUBES',
    color: '#ef4444',
    features: 'EXT 0.91 · TAPER 0.98',
    trolleyXmm: 150 - 26, // 124 mm
    bayLocalXmm: 26,
  },
  sphere: {
    type: 'sphere',
    label: 'SPHERE',
    bayLabel: 'BAY 2 · SPHERES',
    color: '#22c55e',
    features: 'CIRC 0.95 · VTX ≥6',
    trolleyXmm: 150 - 75, // 75 mm
    bayLocalXmm: 75,
  },
  pyramid: {
    type: 'pyramid',
    label: 'PYRAMID',
    bayLabel: 'BAY 3 · PYRAMIDS',
    color: '#3b82f6',
    features: 'TAPER 0.31 · VTX 3',
    trolleyXmm: 150 - 124, // 26 mm
    bayLocalXmm: 124,
  },
}

const SEQUENCE = ['cube', 'sphere', 'pyramid', 'sphere', 'cube', 'pyramid', 'cube', 'pyramid', 'sphere']
const CYCLE_DURATION = 4.2
const TOTAL_LOOP = SEQUENCE.length * CYCLE_DURATION

const STL_FILES = [
  'sensor_cage',
  'computer_box',
  'flatbed_with_rack',
  'collector_box',
  'axle_mount',
  'axle_rod',
  'wheel',
  'pinion_gear',
  'rail_section_left',
  'rail_section_right',
  'motor_mount_28byj48',
]

const HOPPER_PILE = [
  { type: 'cube', color: '#ef4444', pos: [-0.22, 0.25, -0.18], rot: [0.2, 0.5, 0.1] },
  { type: 'sphere', color: '#22c55e', pos: [0.2, 0.28, 0.16], rot: [0, 0, 0] },
  { type: 'pyramid', color: '#3b82f6', pos: [-0.04, 0.3, 0.22], rot: [0.1, 0.8, -0.1] },
  { type: 'cube', color: '#ef4444', pos: [0.16, 0.55, -0.1], rot: [-0.15, 0.3, 0.2] },
  { type: 'sphere', color: '#22c55e', pos: [-0.15, 0.58, 0.08], rot: [0, 0, 0] },
]

function useSTLGeometries() {
  const [geometries, setGeometries] = useState({})

  useEffect(() => {
    let cancelled = false
    const loader = new STLLoader()
    const base = import.meta.env.BASE_URL || '/'
    const loaded = {}

    Promise.all(
      STL_FILES.map(
        (name) =>
          new Promise((resolve) => {
            loader.load(
              `${base}stl/${name}.stl`,
              (geo) => {
                geo.computeVertexNormals()
                // Center sensor_cage and computer_box for intuitive placement; keep trolley parts in CAD build-plate coords
                if (name === 'sensor_cage' || name === 'computer_box') {
                  geo.center()
                }
                loaded[name] = geo
                resolve()
              },
              undefined,
              () => resolve(),
            )
          }),
      ),
    ).then(() => {
      if (!cancelled) {
        setGeometries(loaded)
      }
    })

    return () => {
      cancelled = true
      for (const geo of Object.values(loaded)) {
        geo.dispose()
      }
    }
  }, [])

  return geometries
}

function CameraRig({ activePreset }) {
  const controlsRef = useRef()
  const targetPos = useRef(new THREE.Vector3(...CAMERA_PRESETS.overview.position))
  const targetLook = useRef(new THREE.Vector3(...CAMERA_PRESETS.overview.target))
  const isTransitioning = useRef(false)
  const prevPreset = useRef(activePreset)

  useSimulationFrame((_elapsed, _dt, state) => {
    if (prevPreset.current !== activePreset) {
      prevPreset.current = activePreset
      const preset = CAMERA_PRESETS[activePreset] || CAMERA_PRESETS.overview
      targetPos.current.set(...preset.position)
      targetLook.current.set(...preset.target)
      isTransitioning.current = true
    }

    if (isTransitioning.current && controlsRef.current) {
      state.camera.position.lerp(targetPos.current, 0.08)
      controlsRef.current.target.lerp(targetLook.current, 0.08)
      controlsRef.current.update()
      if (
        state.camera.position.distanceTo(targetPos.current) < 0.06 &&
        controlsRef.current.target.distanceTo(targetLook.current) < 0.06
      ) {
        isTransitioning.current = false
      }
    }
  })

  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      enableDamping
      dampingFactor={0.08}
      minDistance={2.8}
      maxDistance={18}
      maxPolarAngle={Math.PI / 2 - 0.04}
      target={CAMERA_PRESETS.overview.target}
      onStart={() => {
        isTransitioning.current = false
      }}
    />
  )
}

/** Nate's Machine Frame — unifies Hopper, Conveyor, Sensor Cage, Computer Box & Lower Collector Rails */
function MachineFrame() {
  const frameMat = useMemo(
    () => ({ color: '#334155', metalness: 0.55, roughness: 0.38 }),
    [],
  )
  const accentMat = useMemo(
    () => ({ color: '#475569', metalness: 0.45, roughness: 0.45 }),
    [],
  )

  return (
    <group>
      {/* Main floor plinth / rubber feet under entire machine */}
      <mesh position={[0.1, -0.06, 0]} receiveShadow>
        <boxGeometry args={[9.4, 0.12, 5.2]} />
        <meshStandardMaterial color="#0f172a" roughness={0.9} />
      </mesh>

      {/* Four primary vertical columns supporting conveyor & hopper deck */}
      {[
        [-4.1, 1.15, -0.82],
        [-4.1, 1.15, 0.82],
        [2.2, 1.15, -0.82],
        [2.2, 1.15, 0.82],
      ].map(([x, y, z], idx) => (
        <mesh key={idx} position={[x, y, z]} castShadow receiveShadow>
          <boxGeometry args={[0.14, 2.3, 0.14]} />
          <meshStandardMaterial {...frameMat} />
        </mesh>
      ))}

      {/* Mid-span support legs near sensor cage */}
      {[-0.82, 0.82].map((z, idx) => (
        <mesh key={idx} position={[-0.35, 1.15, z]} castShadow receiveShadow>
          <boxGeometry args={[0.12, 2.3, 0.12]} />
          <meshStandardMaterial {...frameMat} />
        </mesh>
      ))}

      {/* Upper longitudinal stringers carrying Viaan's conveyor & Jenson's hopper */}
      {[-0.82, 0.82].map((z, idx) => (
        <mesh key={idx} position={[-0.95, 2.1, z]} castShadow>
          <boxGeometry args={[6.55, 0.12, 0.12]} />
          <meshStandardMaterial {...accentMat} />
        </mesh>
      ))}

      {/* Lower tie rails locking the main columns to the collector bay */}
      {[-0.82, 0.82].map((z, idx) => (
        <mesh key={idx} position={[-0.95, 0.18, z]}>
          <boxGeometry args={[6.4, 0.1, 0.1]} />
          <meshStandardMaterial {...frameMat} />
        </mesh>
      ))}

      {/* Cross braces */}
      {[-4.1, -0.35, 2.2].map((x, idx) => (
        <group key={idx}>
          <mesh position={[x, 2.1, 0]}>
            <boxGeometry args={[0.12, 0.12, 1.76]} />
            <meshStandardMaterial {...accentMat} />
          </mesh>
          <mesh position={[x, 0.18, 0]}>
            <boxGeometry args={[0.1, 0.1, 1.76]} />
            <meshStandardMaterial {...frameMat} />
          </mesh>
        </group>
      ))}

      {/* Extended base deck & rail side guards uniting the collector bay with the main frame */}
      <mesh position={[COLLECTOR_ORIGIN_X + 0.12, 0.04, 0]} receiveShadow>
        <boxGeometry args={[2.55, 0.08, 4.75]} />
        <meshStandardMaterial color="#1e293b" metalness={0.35} roughness={0.65} />
      </mesh>
      {[-2.32, 2.32].map((z, idx) => (
        <mesh key={idx} position={[2.68, 0.12, z]}>
          <boxGeometry args={[1.1, 0.14, 0.12]} />
          <meshStandardMaterial {...frameMat} />
        </mesh>
      ))}

      {/* Cantilever shelf on front of frame for Mercury's Computer Box (Raspberry Pi Zero) */}
      <mesh position={[SENSOR_X, 2.22, 1.18]} castShadow>
        <boxGeometry args={[0.78, 0.08, 0.96]} />
        <meshStandardMaterial {...accentMat} />
      </mesh>
      <mesh position={[SENSOR_X, 2.02, 0.95]} rotation={[0.55, 0, 0]}>
        <boxGeometry args={[0.08, 0.45, 0.08]} />
        <meshStandardMaterial {...frameMat} />
      </mesh>
    </group>
  )
}

/** Jenson's Feed Hopper — funnels randomized shapes cleanly onto the conveyor belt */
function JensonHopper() {
  return (
    <group position={[HOPPER_X, 2.95, 0]}>
      {/* Four sloped hopper walls (translucent smoked polycarbonate look so shapes stay visible) */}
      <mesh position={[0, 0.48, -0.58]} rotation={[0.28, 0, 0]} castShadow>
        <boxGeometry args={[1.38, 0.92, 0.06]} />
        <meshStandardMaterial color="#38bdf8" transparent opacity={0.32} roughness={0.25} />
      </mesh>
      <mesh position={[0, 0.48, 0.58]} rotation={[-0.28, 0, 0]} castShadow>
        <boxGeometry args={[1.38, 0.92, 0.06]} />
        <meshStandardMaterial color="#38bdf8" transparent opacity={0.32} roughness={0.25} />
      </mesh>
      <mesh position={[-0.64, 0.48, 0]} rotation={[0, 0, -0.24]} castShadow>
        <boxGeometry args={[0.06, 0.92, 1.3]} />
        <meshStandardMaterial color="#0ea5e9" transparent opacity={0.38} roughness={0.25} />
      </mesh>
      {/* Front singulation gate (raised bottom gap lets one shape out at a time onto belt) */}
      <mesh position={[0.64, 0.64, 0]} rotation={[0, 0, 0.16]} castShadow>
        <boxGeometry args={[0.06, 0.58, 1.16]} />
        <meshStandardMaterial color="#0284c7" transparent opacity={0.45} roughness={0.25} />
      </mesh>
      {/* Rim collar */}
      <mesh position={[0, 0.93, 0]}>
        <boxGeometry args={[1.52, 0.07, 1.42]} />
        <meshStandardMaterial color="#0369a1" metalness={0.4} roughness={0.4} wireframe />
      </mesh>
      {/* Singulating discharge ramp */}
      <mesh position={[0.42, -0.22, 0]} rotation={[0, 0, -0.26]}>
        <boxGeometry args={[0.82, 0.06, 0.84]} />
        <meshStandardMaterial color="#475569" metalness={0.5} roughness={0.4} />
      </mesh>
      {/* Hopper support brackets down to Nate's frame */}
      {[-0.58, 0.58].map((z, idx) => (
        <mesh key={idx} position={[-0.45, -0.4, z]}>
          <boxGeometry args={[0.1, 0.95, 0.1]} />
          <meshStandardMaterial color="#334155" metalness={0.5} roughness={0.4} />
        </mesh>
      ))}
      {/* Queued shapes waiting inside Jenson's hopper */}
      {HOPPER_PILE.map((item, idx) => (
        <group key={idx} position={item.pos} rotation={item.rot}>
          <Shape type={item.type} color={item.color} />
        </group>
      ))}
    </group>
  )
}

/** Mercury's Sensor Cage (sensor_cage.stl) + Computer Box (computer_box.stl) + Pi Zero Camera */
function MercurySensorAndComputer({ geometries, scanFlashRef }) {
  return (
    <group>
      {/* Real sensor_cage.stl (100x100x100 mm) straddling Viaan's conveyor belt */}
      <group position={[SENSOR_X, CONVEYOR_Y + 0.14 + 50 * MM, 0]}>
        {geometries.sensor_cage ? (
          <group rotation={[0, Math.PI / 2, 0]}>
            <group rotation={[-Math.PI / 2, 0, 0]}>
              <mesh geometry={geometries.sensor_cage} scale={[MM, MM, MM]} castShadow receiveShadow>
                <meshStandardMaterial color="#0284c7" roughness={0.45} metalness={0.15} />
              </mesh>
            </group>
          </group>
        ) : null}

        {/* Pi Zero Camera module mounted right at the 20x20 mm side-profile cutout (+Z wall) */}
        <group position={[0, 0, 50 * MM + 0.06]}>
          <mesh castShadow>
            <boxGeometry args={[0.34, 0.34, 0.06]} />
            <meshStandardMaterial color="#15803d" roughness={0.45} />
          </mesh>
          <mesh position={[0, 0, -0.05]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.075, 0.085, 0.09, 20]} />
            <meshStandardMaterial color="#0f172a" metalness={0.6} roughness={0.2} />
          </mesh>
          {/* Diffused white LED strip bar mounted inside roof */}
          <mesh position={[0, 0.66, -0.72]}>
            <boxGeometry args={[1.1, 0.05, 0.08]} />
            <meshBasicMaterial color="#e0f2fe" />
          </mesh>
        </group>

        {/* Jack's Virtual Tripwire ROI scan plane inside tunnel */}
        <mesh ref={scanFlashRef} position={[0, -0.1, 0]}>
          <boxGeometry args={[0.04, 1.18, 1.24]} />
          <meshBasicMaterial color="#38bdf8" transparent opacity={0.14} />
        </mesh>
      </group>

      {/* Real computer_box.stl (35x60x20 mm) on Nate's side shelf holding Raspberry Pi Zero + PiWiHub */}
      <group position={[SENSOR_X, 2.26 + 10 * MM, 1.24]}>
        {geometries.computer_box ? (
          <group rotation={[-Math.PI / 2, 0, 0]}>
            <mesh geometry={geometries.computer_box} scale={[MM, MM, MM]} castShadow receiveShadow>
              <meshStandardMaterial color="#7c3aed" roughness={0.4} metalness={0.15} />
            </mesh>
          </group>
        ) : null}
        {/* Raspberry Pi Zero PCB + PiWiHub seated inside Mercury's computer_box */}
        <mesh position={[0, -0.03, 0.01]} castShadow>
          <boxGeometry args={[0.42, 0.04, 0.78]} />
          <meshStandardMaterial color="#16a34a" roughness={0.45} metalness={0.2} />
        </mesh>
        {/* Status LED on Pi Zero */}
        <mesh position={[0.12, 0.02, 0.25]}>
          <sphereGeometry args={[0.03, 12, 12]} />
          <meshBasicMaterial color="#4ade80" />
        </mesh>
        {/* CSI camera ribbon cable linking Computer Box to Sensor Cage camera */}
        <mesh position={[0, 0.34, -0.45]} rotation={[0.55, 0, 0]}>
          <boxGeometry args={[0.16, 0.015, 0.62]} />
          <meshStandardMaterial color="#f59e0b" roughness={0.4} />
        </mesh>
      </group>
    </group>
  )
}

/**
 * Mercury's 9-part Collector Trolley rendered directly from the real STL files!
 * Animates the 16T pinion gear, flatbed+rack, 4 wheels, and 3 boxes along the 300 mm rails.
 */
function MercuryCollectorAssembly({ geometries, trolleyGroupRef, pinionRef, onRegisterWheel }) {
  return (
    // Outer rotation maps CAD (X, Y, Z) -> Three.js (Y, Z, X)
    // Shift so CAD (X=150, Y=50, Z=0) sits at (COLLECTOR_ORIGIN_X, COLLECTOR_BASE_Y, 0)
    <group position={[COLLECTOR_ORIGIN_X - 50 * MM, COLLECTOR_BASE_Y, -150 * MM]}>
      <group rotation={[0, -Math.PI / 2, 0]}>
        <group rotation={[-Math.PI / 2, 0, 0]} scale={[MM, MM, MM]}>
          {/* Stationary Twin Interlocking Rails (300 mm total) */}
          {geometries.rail_section_left && (
            <mesh geometry={geometries.rail_section_left} position={[79, 50, 0]} receiveShadow castShadow>
              <meshStandardMaterial color="#64748b" roughness={0.6} metalness={0.2} />
            </mesh>
          )}
          {geometries.rail_section_right && (
            <mesh geometry={geometries.rail_section_right} position={[225, 50, 0]} receiveShadow castShadow>
              <meshStandardMaterial color="#94a3b8" roughness={0.6} metalness={0.2} />
            </mesh>
          )}

          {/* Stationary 28BYJ-48 Motor Mount bridging center joint at X = 150 mm */}
          {geometries.motor_mount_28byj48 && (
            <mesh geometry={geometries.motor_mount_28byj48} position={[150, 121, 0]} castShadow receiveShadow>
              <meshStandardMaterial color="#475569" roughness={0.5} metalness={0.25} />
            </mesh>
          )}

          {/* 28BYJ-48 Stepper Motor body (silver cylinder + blue rear wire housing) */}
          <group position={[150, 130.75, 13.5]}>
            <mesh rotation={[Math.PI / 2, 0, 0]} castShadow>
              <cylinderGeometry args={[14, 14, 19, 32]} />
              <meshStandardMaterial color="#cbd5e1" metalness={0.75} roughness={0.3} />
            </mesh>
            <mesh position={[0, 11, 0]}>
              <boxGeometry args={[14.5, 12, 17]} />
              <meshStandardMaterial color="#2563eb" roughness={0.45} />
            </mesh>
          </group>

          {/* Animated 16T Module 2.0 Pinion Gear (rotates on 28BYJ-48 shaft at X=150, Y=122.75) */}
          <group ref={pinionRef} position={[150, 122.75, 33]}>
            {geometries.pinion_gear && (
              <mesh geometry={geometries.pinion_gear} rotation={[Math.PI, 0, 0]} castShadow>
                <meshStandardMaterial color="#ea580c" roughness={0.35} metalness={0.2} />
              </mesh>
            )}
          </group>

          {/* Moving Trolley Assembly (slides along CAD X: 26..124 mm) */}
          <group ref={trolleyGroupRef} position={[75, 0, 0]}>
            {/* Flatbed with integrated Module 2.0 rack */}
            {geometries.flatbed_with_rack && (
              <mesh geometry={geometries.flatbed_with_rack} position={[75, 54.25, 27.5]} castShadow receiveShadow>
                <meshStandardMaterial color="#f59e0b" roughness={0.42} metalness={0.12} />
              </mesh>
            )}

            {/* 3 Removable Open-Top Collector Boxes (Cube=Red, Sphere=Green, Pyramid=Blue) */}
            {[
              { x: 26, color: '#ef4444', key: 'cube' },
              { x: 75, color: '#22c55e', key: 'sphere' },
              { x: 124, color: '#3b82f6', key: 'pyramid' },
            ].map((bay) => (
              <group key={bay.key} position={[bay.x, 50, 32.5]}>
                {geometries.collector_box && (
                  <mesh geometry={geometries.collector_box} castShadow receiveShadow>
                    <meshStandardMaterial color={bay.color} roughness={0.4} metalness={0.1} />
                  </mesh>
                )}
              </group>
            ))}

            {/* 2 Glue-On Twin-Fork Axle Mounts + 2 Axle Rods + 4 Flanged Wheels */}
            {[28, 122].map((ax, aIdx) => (
              <group key={ax} position={[ax, 0, 0]}>
                {geometries.axle_mount && (
                  <mesh geometry={geometries.axle_mount} position={[0, 50, 27.5]} rotation={[Math.PI, 0, 0]} castShadow>
                    <meshStandardMaterial color="#0f766e" roughness={0.45} metalness={0.15} />
                  </mesh>
                )}
                {geometries.axle_rod && (
                  <mesh geometry={geometries.axle_rod} position={[0, 50, 12.2]}>
                    <meshStandardMaterial color="#334155" metalness={0.7} roughness={0.3} />
                  </mesh>
                )}
                {geometries.wheel && (
                  <>
                    <group
                      ref={(node) => onRegisterWheel(aIdx * 2, node)}
                      position={[0, 23, 14.5]}
                    >
                      <mesh geometry={geometries.wheel} rotation={[Math.PI / 2, 0, 0]} castShadow>
                        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.25} />
                      </mesh>
                    </group>
                    <group
                      ref={(node) => onRegisterWheel(aIdx * 2 + 1, node)}
                      position={[0, 77, 14.5]}
                    >
                      <mesh geometry={geometries.wheel} rotation={[-Math.PI / 2, 0, 0]} castShadow>
                        <meshStandardMaterial color="#1e293b" roughness={0.5} metalness={0.25} />
                      </mesh>
                    </group>
                  </>
                )}
              </group>
            ))}
          </group>
        </group>
      </group>
    </group>
  )
}

export function FinalDesignSorterScene({ activePreset = 'overview' }) {
  const geometries = useSTLGeometries()
  const trolleyGroupRef = useRef()
  const pinionRef = useRef()
  const wheelRefs = useRef([])
  const scanFlashRef = useRef()
  const activeItemRef = useRef()
  const trolleyXRef = useRef(75.0) // CAD mm

  const registerWheel = (index, node) => {
    wheelRefs.current[index] = node
  }

  const [hudState, setHudState] = useState({
    shapeType: 'cube',
    stage: 'FEEDING',
    detected: false,
  })
  const lastHudKey = useRef('')

  useSimulationFrame((elapsed, dt) => {
    const loopT = elapsed % TOTAL_LOOP
    const cycleIdx = Math.floor(loopT / CYCLE_DURATION)
    const phase = (loopT % CYCLE_DURATION) / CYCLE_DURATION // 0..1
    const shapeType = SEQUENCE[cycleIdx]
    const spec = SHAPE_SPECS[shapeType]

    // Phase breakdown across CYCLE_DURATION (4.2 s):
    // 0.00 - 0.14 : Drop from Jenson's hopper onto Viaan's belt
    // 0.14 - 0.45 : Ride along belt into Mercury's sensor cage (detected at 0.36)
    // 0.45 - 0.72 : Jack's software commands 28BYJ-48 stepper -> collector slides to matching bay
    // 0.72 - 0.90 : Parabolic drop off discharge end straight into the matching collector box!
    // 0.90 - 1.00 : Settled inside box before next shape emerges
    const detected = phase >= 0.36
    let stage = 'FEEDING'
    if (phase >= 0.32 && phase < 0.5) stage = 'CLASSIFYING'
    else if (phase >= 0.5 && phase < 0.72) stage = 'POSITIONING TROLLEY'
    else if (phase >= 0.72 && phase < 0.9) stage = 'DROPPING TO BIN'
    else if (phase >= 0.9) stage = 'SORTED'

    const hudKey = `${shapeType}:${stage}:${detected}`
    if (hudKey !== lastHudKey.current) {
      lastHudKey.current = hudKey
      setHudState({ shapeType, stage, detected })
    }

    // Move collector trolley smoothly once Jack's software classifies the shape
    const targetTrolleyX = detected ? spec.trolleyXmm : trolleyXRef.current
    const stepAlpha = Math.min(1, dt * 6.0)
    const prevX = trolleyXRef.current
    trolleyXRef.current += (targetTrolleyX - prevX) * stepAlpha

    if (trolleyGroupRef.current) {
      trolleyGroupRef.current.position.x = trolleyXRef.current
    }
    // Rotate pinion gear & wheels physically in sync with rack linear displacement!
    if (pinionRef.current) {
      // Pinion pitch radius = 16 mm
      pinionRef.current.rotation.z = -(trolleyXRef.current - 75.0) / 16.0
    }
    const wheelAngle = -(trolleyXRef.current - 75.0) / 7.5 // tread radius 7.5 mm
    for (let i = 0; i < wheelRefs.current.length; i += 1) {
      const w = wheelRefs.current[i]
      if (w) w.rotation.y = wheelAngle
    }

    // Pulse Jack's inspection scan plane when shape passes through sensor cage
    if (scanFlashRef.current) {
      const inTunnel = phase >= 0.3 && phase <= 0.48
      scanFlashRef.current.material.opacity = inTunnel ? 0.38 : 0.1
      scanFlashRef.current.material.color.set(inTunnel ? spec.color : '#38bdf8')
    }

    // Animate active shape along the machine
    if (activeItemRef.current) {
      const item = activeItemRef.current
      if (phase < 0.14) {
        const u = phase / 0.14
        item.position.set(HOPPER_X + 0.35 * u, 3.05 - (3.05 - BELT_ITEM_Y) * u * u, 0)
        item.rotation.set(0.3 * (1 - u), u * 0.8, 0)
      } else if (phase < 0.72) {
        const u = (phase - 0.14) / 0.58
        const x = HOPPER_X + 0.35 + (DISCHARGE_X - (HOPPER_X + 0.35)) * u
        item.position.set(x, BELT_ITEM_Y, 0)
        item.rotation.set(0, 0.8, 0)
      } else if (phase < 0.9) {
        const u = (phase - 0.72) / 0.18
        const startX = DISCHARGE_X
        const endX = COLLECTOR_ORIGIN_X
        const startY = BELT_ITEM_Y
        const endY = COLLECTOR_BASE_Y + 58 * MM
        const x = startX + (endX - startX) * u
        const y = startY + 0.18 * u - (startY + 0.18 - endY) * u * u
        item.position.set(x, y, 0)
        item.rotation.set(u * 1.4, 0.8 + u * 1.2, u * 0.8)
      } else {
        // Seated inside the aligned collector box
        const boxZWorld = (trolleyXRef.current + spec.bayLocalXmm - 150) * MM
        item.position.set(COLLECTOR_ORIGIN_X, COLLECTOR_BASE_Y + 56 * MM, boxZWorld)
        item.rotation.set(0, 0.8, 0)
      }
    }
  })

  const currentSpec = SHAPE_SPECS[hudState.shapeType]

  return (
    <>
      <PerspectiveCamera makeDefault position={CAMERA_PRESETS.overview.position} fov={40} />
      <CameraRig activePreset={activePreset} />

      <color attach="background" args={['#070d18']} />
      <ambientLight intensity={0.62} />
      <directionalLight position={[7, 11, 7]} intensity={1.35} castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[-6, 6, -5]} intensity={0.45} color="#7dd3fc" />

      {/* Floor grid */}
      <gridHelper args={[16, 32, '#1e293b', '#0f172a']} position={[0, -0.12, 0]} />

      {/* Nate's Unified Structural Machine Frame */}
      <MachineFrame />

      {/* Jenson's Shape Feed Hopper */}
      <JensonHopper />

      {/* Viaan's Continuous Conveyor Belt */}
      <Conveyor position={[CONVEYOR_CENTER_X, CONVEYOR_Y, 0]} length={CONVEYOR_LEN} speed={1.05} />

      {/* Mercury's Real STL Sensor Cage & Computer Box */}
      <MercurySensorAndComputer geometries={geometries} scanFlashRef={scanFlashRef} />

      {/* Mercury's Real 9-Part STL Motorized Rack & Pinion Collector Trolley */}
      <MercuryCollectorAssembly
        geometries={geometries}
        trolleyGroupRef={trolleyGroupRef}
        pinionRef={pinionRef}
        onRegisterWheel={registerWheel}
      />

      {/* Moving Shape being sorted through the full pipeline */}
      <group ref={activeItemRef} position={[HOPPER_X, 3.05, 0]}>
        <Shape type={hudState.shapeType} color={currentSpec.color} />
      </group>

      {/* Jack's Live Vision Software HUD Tag above Mercury's Sensor Cage */}
      <Html position={[SENSOR_X, 4.35, 0]} center distanceFactor={11}>
        <div className="pointer-events-none whitespace-nowrap rounded-lg border border-cyan-400/45 bg-slate-950/90 px-2.5 py-1.5 font-mono text-[10px] leading-tight text-slate-200 shadow-lg backdrop-blur">
          <div className="flex items-center gap-1.5">
            <span
              className="inline-block h-2 w-2 rounded-full"
              style={{ backgroundColor: hudState.detected ? currentSpec.color : '#38bdf8' }}
            />
            <span className="font-semibold text-cyan-200">
              {hudState.detected ? `VOTE: ${currentSpec.label}` : 'PI ZERO CV · SCANNING'}
            </span>
          </div>
          <div className="mt-0.5 text-[9px] text-slate-400">
            {hudState.detected ? `${currentSpec.features} → ${currentSpec.bayLabel}` : `STATE: ${hudState.stage}`}
          </div>
        </div>
      </Html>
    </>
  )
}
