"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BoxIcon, ExpandIcon, LayersIcon, PauseIcon, PlayIcon, RotateCcwIcon, TriangleAlertIcon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { blockColor, isTranslucent } from "@/lib/schematic/block-colors";
import { gunzipInBrowser } from "@/lib/schematic/decompress";
import { decodeVoxelModel, type VoxelModel } from "@/lib/schematic/voxels";
import { cn, formatNumber } from "@/lib/utils";

type Props = { className?: string } & ({ model: VoxelModel; src?: never } | { src: string; model?: never });

/** Interactive 3D view of a schematic: orbit, zoom, auto-rotate and layer-by-layer slicing. */
export function VoxelViewer(props: Props) {
  const [loaded, setLoaded] = useState<VoxelModel | null>(props.model ?? null);
  const [error, setError] = useState<string | null>(null);
  const src = props.src;

  useEffect(() => {
    if (!src) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(src);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const bytes = await gunzipInBrowser(new Uint8Array(await res.arrayBuffer()), 64 * 1024 * 1024);
        if (!cancelled) setLoaded(decodeVoxelModel(bytes));
      } catch {
        if (!cancelled) setError("The 3D model couldn’t be loaded.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [src]);

  const model = props.model ?? loaded;

  return (
    <div className={cn("relative aspect-square overflow-hidden rounded-xl border bg-muted sm:aspect-[16/10]", props.className)}>
      {model ? (
        <Scene model={model} />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
          {error ? (
            <>
              <TriangleAlertIcon className="size-6" /> {error}
            </>
          ) : (
            <>
              <Spinner className="size-6" /> Loading 3D model…
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Scene({ model }: { model: VoxelModel }) {
  const mount = useRef<HTMLDivElement>(null);
  const api = useRef<{ reset: () => void; setLayer: (y: number) => void; setSpin: (on: boolean) => void } | null>(null);
  const [layer, setLayer] = useState(model.size[1] - 1);
  const [spin, setSpin] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const visible = model.data.length / 4;

  useEffect(() => {
    const el = mount.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- no WebGL: show a message instead
      setWebglFailed(true);
      return;
    }
    // Voxels arrive sorted by y, so each layer is a prefix: precompute the cut-offs.
    const split = splitByOpacity(model);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const [gx, gy, gz] = model.size;
    const radius = Math.max(4, Math.hypot(gx, gy, gz) / 2);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x445544, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(0.6, 1, 0.35).multiplyScalar(radius * 3);
    scene.add(sun);
    const fill = new THREE.DirectionalLight(0xffffff, 0.45);
    fill.position.set(-0.7, 0.3, -0.5).multiplyScalar(radius * 3);
    scene.add(fill);

    const grid = new THREE.GridHelper(Math.max(gx, gz) + 8, Math.max(gx, gz) + 8, 0x666666, 0x444444);
    (grid.material as THREE.Material).transparent = true;
    (grid.material as THREE.Material).opacity = 0.25;
    grid.position.y = -0.5;
    scene.add(grid);

    const geometry = new THREE.BoxGeometry(1, 1, 1);
    const makeMesh = (part: Part, material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, part.positions.length / 3));
      const m = new THREE.Matrix4();
      const color = new THREE.Color();
      for (let i = 0; i < part.positions.length / 3; i++) {
        m.makeTranslation(
          part.positions[i * 3] - gx / 2 + 0.5,
          part.positions[i * 3 + 1],
          part.positions[i * 3 + 2] - gz / 2 + 0.5,
        );
        mesh.setMatrixAt(i, m);
        mesh.setColorAt(i, color.setHex(part.colors[i]));
      }
      mesh.count = part.positions.length / 3;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
      scene.add(mesh);
      return mesh;
    };
    const solidMaterial = new THREE.MeshLambertMaterial();
    const glassMaterial = new THREE.MeshLambertMaterial({ transparent: true, opacity: 0.45, depthWrite: false });
    const solid = makeMesh(split.solid, solidMaterial);
    const glass = makeMesh(split.glass, glassMaterial);

    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, radius * 40);
    const target = new THREE.Vector3(0, gy / 2 - 0.5, 0);
    // Fit the bounding sphere in whichever of the vertical/horizontal FOV is tighter.
    const home = () => {
      const vFov = THREE.MathUtils.degToRad(camera.fov);
      const hFov = 2 * Math.atan(Math.tan(vFov / 2) * camera.aspect);
      const distance = (radius * 1.08) / Math.sin(Math.min(vFov, hFov) / 2);
      const dir = new THREE.Vector3(1, 0.75, 1).normalize();
      camera.position.copy(target).addScaledVector(dir, distance);
      controls.target.copy(target);
      controls.update();
    };
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.8;
    controls.maxDistance = radius * 8;
    controls.minDistance = 2;

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();
    home();

    let frame = 0;
    const tick = () => {
      frame = requestAnimationFrame(tick);
      controls.update();
      renderer.render(scene, camera);
    };
    tick();

    const stop = () => {
      controls.autoRotate = false;
      setSpin(false);
    };
    renderer.domElement.addEventListener("pointerdown", stop);

    api.current = {
      reset: home,
      setLayer: (y) => {
        solid.count = split.solid.layerEnd[y] ?? 0;
        glass.count = split.glass.layerEnd[y] ?? 0;
      },
      setSpin: (on) => {
        controls.autoRotate = on;
      },
    };

    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", stop);
      controls.dispose();
      geometry.dispose();
      solidMaterial.dispose();
      glassMaterial.dispose();
      solid.dispose();
      glass.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, [model]);

  useEffect(() => api.current?.setLayer(layer), [layer]);
  useEffect(() => api.current?.setSpin(spin), [spin]);

  if (webglFailed) {
    return (
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
        <BoxIcon className="size-6" /> 3D view needs WebGL, which this browser doesn’t support.
      </div>
    );
  }

  return (
    <>
      <div ref={mount} className="absolute inset-0 cursor-grab touch-none active:cursor-grabbing" />
      <div className="pointer-events-none absolute top-3 left-3 flex flex-wrap gap-1.5">
        <Badge variant="secondary" className="bg-background/80 backdrop-blur">
          {formatNumber(visible)} visible blocks
        </Badge>
        {model.scale > 1 && (
          <Badge variant="secondary" className="bg-background/80 backdrop-blur">
            Simplified 1:{model.scale}
          </Badge>
        )}
      </div>
      <div className="absolute top-3 right-3 flex gap-1.5">
        <ViewerButton label={spin ? "Pause rotation" : "Auto-rotate"} onClick={() => setSpin((s) => !s)}>
          {spin ? <PauseIcon /> : <PlayIcon />}
        </ViewerButton>
        <ViewerButton label="Reset view" onClick={() => api.current?.reset()}>
          <RotateCcwIcon />
        </ViewerButton>
        <ViewerButton
          label="Fullscreen"
          onClick={() => {
            const box = mount.current?.parentElement;
            if (!box) return;
            if (document.fullscreenElement) void document.exitFullscreen();
            else void box.requestFullscreen?.();
          }}
        >
          <ExpandIcon />
        </ViewerButton>
      </div>
      {model.size[1] > 1 && (
        <div className="absolute inset-x-3 bottom-3 flex items-center gap-3 rounded-lg border bg-background/80 px-3 py-2 backdrop-blur">
          <LayersIcon className="size-4 shrink-0 text-muted-foreground" />
          <Slider
            min={0}
            max={model.size[1] - 1}
            step={1}
            value={[layer]}
            onValueChange={([v]) => setLayer(v)}
            aria-label="Visible layers"
          />
          <span className="w-20 shrink-0 text-right font-mono text-xs text-muted-foreground tabular-nums">
            Y {layer + 1}/{model.size[1]}
          </span>
        </div>
      )}
    </>
  );
}

function ViewerButton({ label, onClick, children }: { label: string; onClick: () => void; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="secondary" size="icon-sm" aria-label={label} onClick={onClick} className="bg-background/80 backdrop-blur">
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

interface Part {
  positions: Uint16Array;
  colors: Uint32Array;
  /** layerEnd[y] = number of instances with voxel y <= y. */
  layerEnd: Uint32Array;
}

function splitByOpacity(model: VoxelModel): { solid: Part; glass: Part } {
  const translucent = model.palette.map(isTranslucent);
  const colors = model.palette.map(blockColor);
  const n = model.data.length / 4;
  let glassCount = 0;
  for (let i = 0; i < n; i++) if (translucent[model.data[i * 4 + 3]]) glassCount++;

  const make = (count: number): Part => ({
    positions: new Uint16Array(count * 3),
    colors: new Uint32Array(count),
    layerEnd: new Uint32Array(model.size[1]),
  });
  const solid = make(n - glassCount);
  const glass = make(glassCount);
  let si = 0;
  let gi = 0;
  for (let i = 0; i < n; i++) {
    const [x, y, z, p] = [model.data[i * 4], model.data[i * 4 + 1], model.data[i * 4 + 2], model.data[i * 4 + 3]];
    const part = translucent[p] ? glass : solid;
    const j = translucent[p] ? gi++ : si++;
    part.positions[j * 3] = x;
    part.positions[j * 3 + 1] = y;
    part.positions[j * 3 + 2] = z;
    part.colors[j] = colors[p];
    part.layerEnd[y] = j + 1;
  }
  // Layers with no voxels inherit the previous layer's end.
  for (const part of [solid, glass]) {
    for (let y = 1; y < part.layerEnd.length; y++) {
      if (part.layerEnd[y] < part.layerEnd[y - 1]) part.layerEnd[y] = part.layerEnd[y - 1];
    }
  }
  return { solid, glass };
}
