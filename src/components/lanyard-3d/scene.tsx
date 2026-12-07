"use client";

import { Suspense, useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import * as THREE from "three";

import {
  createCardTexture,
  createStrapTexture,
  drawCard,
  drawStrap,
  redraw,
} from "./textures";

/**
 * Yaka ipi 3B modeli.
 *
 * Hazır bir model dosyası yüklemek yerine geometri kodla üretiliyor: şerit,
 * eğri boyunca Frenet çerçeveleriyle örülüyor; alttaki yaka kartı ince bir
 * kutu. Böylece ip genişliği, baskı deseni ve müşterinin yüklediği tasarım
 * doğrudan modele bağlanabiliyor — statik bir görselin yapamayacağı şey.
 */

const RIBBON_SEGMENTS = 260;

/** Kart aşağıda olduğu için model bütünü yukarı kaydırılıp ortalanıyor */
const BASE_Y = 0.85;

const RING_Y = -2.02;
const CARD_TOP = -2.3;
/** Gerçek yaka kartı oranı (100 × 140 mm) */
const CARD_W = 1;
const CARD_H = 1.4;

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
 * Marka dokularını kurar ve public/site-logo.png yüklenirse yeniden çizer.
 * Logo yoksa dokular yazıyla çizili kalır; model yine eksiksiz görünür.
 */
function useBrandTextures() {
  const strap = useMemo(() => createStrapTexture(), []);
  const card = useMemo(() => createCardTexture(), []);

  useEffect(() => {
    const image = new Image();
    image.onload = () => {
      redraw(strap, drawStrap, image);
      redraw(card, drawCard, image);
    };
    // Logo henüz eklenmemişse sessizce yazılı sürümde kalıyoruz
    image.onerror = () => {};
    image.src = "/site-logo.png";

    return () => {
      image.onload = null;
      image.onerror = null;
    };
  }, [strap, card]);

  useEffect(() => {
    return () => {
      strap.dispose();
      card.dispose();
    };
  }, [strap, card]);

  return { strap, card };
}

function RibbonMesh({ width, map }: { width: number; map: THREE.Texture | null }) {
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

/**
 * Müşteri tasarımıyla. useLoader askıya aldığı için ayrı bileşen:
 * boş bir kaynak listesiyle çağrılırsa sahne hiç boyanmıyordu.
 */
function TexturedRibbon({ width, textureUrl }: { width: number; textureUrl: string }) {
  const texture = useLoader(THREE.TextureLoader, textureUrl);

  // useLoader'ın dokusu önbellekte paylaşılır; yerinde değiştirmek aynı
  // dosyayı kullanan başka sahneleri de etkilerdi. Ayarlar kopyaya uygulanır.
  const map = useMemo(() => {
    const ribbon = texture.clone();
    ribbon.wrapS = THREE.RepeatWrapping;
    ribbon.wrapT = THREE.ClampToEdgeWrapping;
    ribbon.repeat.set(4, 1);
    ribbon.anisotropy = 8;
    ribbon.colorSpace = THREE.SRGBColorSpace;
    ribbon.needsUpdate = true;
    return ribbon;
  }, [texture]);

  // Kopya GPU'da ayrı yer tutar; tasarım değişince ya da sahne kapanınca bırak
  useEffect(() => () => map.dispose(), [map]);

  return <RibbonMesh width={width} map={map} />;
}

/** İki ucun birleştiği metal halka ve karta giden bağlantı */
function Ring() {
  return (
    <group>
      <mesh position={[0, RING_Y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[0.14, 0.034, 16, 48]} />
        <meshStandardMaterial color="#cdd3d6" metalness={1} roughness={0.22} />
      </mesh>

      <mesh position={[0, (RING_Y - 0.12 + CARD_TOP) / 2, 0]}>
        <boxGeometry args={[0.075, Math.abs(RING_Y - 0.12 - CARD_TOP), 0.02]} />
        <meshStandardMaterial color="#dfe3e5" metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Yaka kartı — üstte logo, ortada fotoğraf alanı, altında ad soyad şablonu */
function BadgeCard({ map }: { map: THREE.Texture }) {
  return (
    <mesh position={[0, CARD_TOP - CARD_H / 2, 0]}>
      <boxGeometry args={[CARD_W, CARD_H, 0.018]} />
      {/* Kutu yüzleri: 0:+x 1:-x 2:+y 3:-y 4:ön 5:arka */}
      <meshStandardMaterial attach="material-0" color="#e9ebec" roughness={0.5} />
      <meshStandardMaterial attach="material-1" color="#e9ebec" roughness={0.5} />
      <meshStandardMaterial attach="material-2" color="#e9ebec" roughness={0.5} />
      <meshStandardMaterial attach="material-3" color="#e9ebec" roughness={0.5} />
      <meshStandardMaterial attach="material-4" map={map} roughness={0.42} />
      <meshStandardMaterial attach="material-5" color="#f2f3f3" roughness={0.5} />
    </mesh>
  );
}

function Rig({ width, textureUrl }: { width: number; textureUrl?: string }) {
  const group = useRef<THREE.Group>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const { strap, card } = useBrandTextures();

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
    <group ref={group} scale={0.6} position={[0, BASE_Y, 0]}>
      {textureUrl ? (
        <Suspense fallback={<RibbonMesh width={width} map={strap} />}>
          <TexturedRibbon width={width} textureUrl={textureUrl} />
        </Suspense>
      ) : (
        <RibbonMesh width={width} map={strap} />
      )}
      <Ring />
      <BadgeCard map={card} />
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
      camera={{ position: [0, 0.1, 7.4], fov: 32 }}
    >
      {/* HDR dosyası çekmek yerine üç noktalı ışık: dış bağımlılık yok */}
      <ambientLight intensity={1} />
      <directionalLight position={[4, 6, 5]} intensity={2.3} color="#fff6ec" />
      <directionalLight position={[-5, 1, 2]} intensity={0.75} color="#cfe0e6" />
      <pointLight position={[0, -2, -4]} intensity={16} color="#e8542f" distance={12} />

      <Rig width={width} textureUrl={textureUrl} />
    </Canvas>
  );
}
