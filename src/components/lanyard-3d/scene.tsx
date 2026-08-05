"use client";

import { Suspense, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";

/**
 * Hero'daki 3B yaka ipi.
 *
 * Hazır bir model dosyası yüklemek yerine geometri kodla üretiliyor: şerit,
 * eğri boyunca Frenet çerçeveleriyle örülüyor, kanca da tüp geometrisiyle
 * çiziliyor. Böylece ip genişliği, baskı deseni ve kanca biçimi ürün
 * verisinden sürülebiliyor — statik bir görselin yapamayacağı şey.
 */

const RIBBON_SEGMENTS = 260;

/** Kanca alt kenardan taşmasın diye model biraz yukarıda durur */
const BASE_Y = 0.35;

/** İpin havada asılı duruşunu veren eğri; iki uç aşağıda halkada birleşir. */
function useLanyardCurve() {
  return useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          new THREE.Vector3(-0.12, -1.95, 0),
          new THREE.Vector3(-0.7, -1.0, 0.28),
          new THREE.Vector3(-1.06, 0.3, -0.16),
          new THREE.Vector3(-0.72, 1.5, 0.22),
          new THREE.Vector3(0, 2.0, 0),
          new THREE.Vector3(0.72, 1.5, -0.22),
          new THREE.Vector3(1.06, 0.3, 0.16),
          new THREE.Vector3(0.7, -1.0, -0.28),
          new THREE.Vector3(0.12, -1.95, 0),
        ],
        false,
        "catmullrom",
        0.5,
      ),
    [],
  );
}

/** Eğri boyunca düz bir şerit ören BufferGeometry */
function useRibbonGeometry(curve: THREE.CatmullRomCurve3, width: number) {
  return useMemo(() => {
    const frames = curve.computeFrenetFrames(RIBBON_SEGMENTS, false);
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const half = width / 2;

    for (let i = 0; i <= RIBBON_SEGMENTS; i++) {
      const t = i / RIBBON_SEGMENTS;
      const point = curve.getPointAt(t);
      const binormal = frames.binormals[i];
      const normal = frames.normals[i];

      const left = point.clone().addScaledVector(binormal, -half);
      const right = point.clone().addScaledVector(binormal, half);

      positions.push(left.x, left.y, left.z, right.x, right.y, right.z);
      normals.push(normal.x, normal.y, normal.z, normal.x, normal.y, normal.z);
      uvs.push(t, 0, t, 1);
    }

    for (let i = 0; i < RIBBON_SEGMENTS; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 3, a, a + 3, a + 2);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return geometry;
  }, [curve, width]);
}

/**
 * Tasarım yüklenmediğinde ipin üzerinde görünen varsayılan baskı.
 * Kumaşa basılmış marka şeridi hissi için canvas'ta üretiliyor.
 */
function useDefaultPrint() {
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    ctx.fillStyle = "#1a2e35";
    ctx.fillRect(0, 0, 1024, 128);

    ctx.fillStyle = "#e8542f";
    ctx.fillRect(0, 0, 1024, 8);
    ctx.fillRect(0, 120, 1024, 8);

    ctx.fillStyle = "#f7f5f1";
    ctx.font = "600 46px ui-sans-serif, system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("YAKA İPİ", 60, 66);

    ctx.fillStyle = "#e8542f";
    ctx.beginPath();
    ctx.arc(430, 64, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#7c8d93";
    ctx.font = "500 26px ui-monospace, monospace";
    ctx.fillText("KURUMSAL BASKI", 480, 66);

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(6, 1);
    texture.anisotropy = 8;
    return texture;
  }, []);
}

function RibbonMesh({
  width,
  map,
}: {
  width: number;
  map: THREE.Texture | null;
}) {
  const curve = useLanyardCurve();
  const geometry = useRibbonGeometry(curve, width);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial
        map={map}
        side={THREE.DoubleSide}
        roughness={0.78}
        metalness={0.04}
      />
    </mesh>
  );
}

/** Varsayılan marka baskısıyla — dosya yüklemesi yok, askıya alınmaz */
function DefaultRibbon({ width }: { width: number }) {
  return <RibbonMesh width={width} map={useDefaultPrint()} />;
}

/**
 * Müşteri tasarımıyla. useLoader askıya aldığı için ayrı bileşen:
 * boş bir kaynak listesiyle çağrılırsa sahne hiç boyanmıyordu.
 */
function TexturedRibbon({ width, textureUrl }: { width: number; textureUrl: string }) {
  const texture = useLoader(THREE.TextureLoader, textureUrl);

  const map = useMemo(() => {
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.repeat.set(4, 1);
    texture.anisotropy = 8;
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  }, [texture]);

  return <RibbonMesh width={width} map={map} />;
}

function Hardware() {
  const hookGeometry = useMemo(() => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -2.2, 0),
      new THREE.Vector3(0, -2.52, 0),
      new THREE.Vector3(0.03, -2.78, 0),
      new THREE.Vector3(0.16, -2.93, 0),
      new THREE.Vector3(0.3, -2.82, 0),
      new THREE.Vector3(0.31, -2.63, 0),
    ]);
    return new THREE.TubeGeometry(curve, 64, 0.048, 12, false);
  }, []);

  return (
    <group>
      {/* İki ucun birleştiği halka */}
      <mesh position={[0, -2.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.14, 0.036, 16, 48]} />
        <meshStandardMaterial color="#cdd3d6" metalness={1} roughness={0.22} />
      </mesh>

      <mesh geometry={hookGeometry}>
        <meshStandardMaterial color="#c4cacd" metalness={1} roughness={0.26} />
      </mesh>
    </group>
  );
}

function Rig({ width, textureUrl }: { width: number; textureUrl?: string }) {
  const group = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });

  useFrame((state, delta) => {
    if (!group.current) return;

    // Sürekli yavaş dönüş + imlece doğru yumuşak eğilme
    group.current.rotation.y += delta * 0.28;

    pointer.current.x += (state.pointer.x * 0.3 - pointer.current.x) * 0.05;
    pointer.current.y += (state.pointer.y * 0.18 - pointer.current.y) * 0.05;

    group.current.rotation.z = pointer.current.x * 0.5;
    group.current.rotation.x = -pointer.current.y;

    // Hafif salınım — nesne cansız durmasın. Taban yükseklik korunur.
    group.current.position.y = BASE_Y + Math.sin(state.clock.elapsedTime * 0.6) * 0.06;
  });

  return (
    <group ref={group} scale={0.72} position={[0, BASE_Y, 0]}>
      {textureUrl ? (
        <Suspense fallback={<DefaultRibbon width={width} />}>
          <TexturedRibbon width={width} textureUrl={textureUrl} />
        </Suspense>
      ) : (
        <DefaultRibbon width={width} />
      )}
      <Hardware />
    </group>
  );
}

export default function LanyardScene({
  widthMm = 20,
  textureUrl,
  width: hostWidth,
  height: hostHeight,
  active = true,
}: {
  widthMm?: number;
  textureUrl?: string;
  /** Kapsayıcı ölçüsü piksel olarak dışarıdan gelir — R3F ölçüm yarışını atlar */
  width: number;
  height: number;
  /** Ekran dışındayken çizim döngüsü durur */
  active?: boolean;
}) {
  // 10–25 mm aralığı sahnedeki şerit genişliğine ölçeklenir
  const width = 0.16 + (Math.min(25, Math.max(10, widthMm)) - 10) * 0.014;

  return (
    <Canvas
      style={{ width: hostWidth, height: hostHeight }}
      resize={{ debounce: 0, scroll: false }}
      frameloop={active ? "always" : "never"}
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      camera={{ position: [0, 0.1, 6.4], fov: 34 }}
    >
      {/* HDR dosyası çekmek yerine üç noktalı ışık: dış bağımlılık yok */}
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 6, 5]} intensity={2.4} color="#fff6ec" />
      <directionalLight position={[-5, 1, 2]} intensity={0.7} color="#cfe0e6" />
      <pointLight position={[0, -2, -4]} intensity={18} color="#e8542f" distance={12} />

      <Rig width={width} textureUrl={textureUrl} />
    </Canvas>
  );
}
