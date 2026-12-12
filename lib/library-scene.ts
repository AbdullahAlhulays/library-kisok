import * as THREE from "three";
import type { Book } from "./types";
import { bookCoverSvg, coverColor } from "./book-cover";
import { cameraControls } from "./camera-controls";
import { defaultFieldOfView, libraryLayout, shelfLevels } from "./library-layout";

function woodTexture(floor = false) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d")!;
  context.fillStyle = floor ? "#c9b396" : "#c6a475";
  context.fillRect(0, 0, 512, 512);
  let seed = 73;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < 700; i++) {
    const y = random() * 512;
    context.strokeStyle = `rgba(97,61,27,${random() * 0.065})`;
    context.lineWidth = random() * 2 + 0.4;
    context.beginPath();
    context.moveTo(0, y);
    context.bezierCurveTo(170, y - 5, 340, y + 5, 512, y);
    context.stroke();
  }
  if (floor)
    for (let row = 0; row < 8; row++) {
      context.strokeStyle = "#876c4c44";
      context.lineWidth = 1;
      context.strokeRect(0, row * 64, 512, 64);
      context.beginPath();
      const x = row % 2 ? 350 : 110;
      context.moveTo(x, row * 64);
      context.lineTo(x, row * 64 + 64);
      context.stroke();
    }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  if (floor) texture.repeat.set(8, 8);
  return texture;
}

function shelfBackingTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const context = canvas.getContext("2d")!;
  context.fillStyle = "#dbceaf";
  context.fillRect(0, 0, 512, 512);
  for (const y of shelfLevels) {
    const top = ((3.9 - y + 0.03) / 3.9) * 512,
      height = 64;
    const gradient = context.createLinearGradient(0, top, 0, top + height);
    gradient.addColorStop(0, "#38231599");
    gradient.addColorStop(1, "#38231500");
    context.fillStyle = gradient;
    context.fillRect(0, top, 512, height);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createLibraryScene(
  host: HTMLElement,
  books: Book[],
  initialYaw: number,
  callbacks: {
    select: (id: number) => void;
    heading: (degrees: number) => void;
    translate: (s: string) => string;
    failure: () => void;
  },
) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, powerPreference: "low-power" });
  if (!context) throw new Error("3D unavailable");
  const renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#e8e0d2");
  const camera = new THREE.PerspectiveCamera(defaultFieldOfView, 1, 0.1, 50);
  camera.position.set(0, 1.65, 0);
  camera.rotation.order = "YXZ";
  camera.rotation.y = initialYaw;
  scene.add(new THREE.HemisphereLight(0xfffbf1, 0xbeb8aa, 2.4));
  const daylight = new THREE.DirectionalLight(0xfff7e5, 1.4);
  daylight.position.set(-3, 5, 1);
  scene.add(daylight);
  const fill = new THREE.DirectionalLight(0xffffff, 0.75);
  fill.position.set(3, 3, -4);
  scene.add(fill);
  const { bays, radius, width, positions, departments } = libraryLayout(books);
  const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), roughness: 0.83 });
  const pale = new THREE.MeshStandardMaterial({ color: 0x855e3f, roughness: 1 });
  const brass = new THREE.MeshStandardMaterial({ color: 0x9c7742, metalness: 0.35, roughness: 0.6 });
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const box = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    material: THREE.Material = wood,
  ) => {
    const mesh = new THREE.Mesh(unitBox, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    parent.add(mesh);
    return mesh;
  };
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(radius + 1.5, 64),
    new THREE.MeshStandardMaterial({ map: woodTexture(true), roughness: 0.92 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const ceiling = new THREE.Mesh(new THREE.CircleGeometry(radius + 1.5, 64), pale);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 4.2;
  scene.add(ceiling);
  const ceilingRing = new THREE.Mesh(new THREE.TorusGeometry(radius - 0.4, 0.035, 8, 64), brass);
  ceilingRing.rotation.x = Math.PI / 2;
  ceilingRing.position.y = 3.95;
  scene.add(ceilingRing);
  const skylight = new THREE.Mesh(
    new THREE.CircleGeometry(1.75, 48),
    new THREE.MeshBasicMaterial({ color: 0xfffaf0, side: THREE.DoubleSide }),
  );
  skylight.rotation.x = Math.PI / 2;
  skylight.position.y = 4.18;
  scene.add(skylight);
  const backing = new THREE.MeshStandardMaterial({ map: shelfBackingTexture(), roughness: 1 });
  const shelfGroups: THREE.Group[] = [];
  const foliage = new THREE.SphereGeometry(1, 12, 8);
  const glaze = new THREE.MeshStandardMaterial({ color: 0xd67c50, roughness: 0.48 });
  const clay = new THREE.CylinderGeometry(0.138, 0.104, 0.21, 20);
  const leaves = [0x245749, 0x44765b, 0x75924c].map((color) => new THREE.MeshStandardMaterial({ color }));
  // Place small planters only at unoccupied ends, never in front of a selectable title.
  function planter(group: THREE.Group, x: number, y: number) {
    const pot = new THREE.Mesh(clay, glaze);
    pot.position.set(x, y + 0.105, 0.12);
    group.add(pot);
    for (let i = -2; i <= 2; i++) {
      const leaf = new THREE.Mesh(foliage, leaves[Math.abs(i)]);
      leaf.scale.set(0.054, 0.18, 0.027);
      leaf.position.set(x + i * 0.065, y + 0.36 - Math.abs(i) * 0.046, 0.13 + i * 0.023);
      leaf.rotation.z = -i * 0.52;
      group.add(leaf);
    }
  }
  for (let bay = 0; bay < bays; bay++) {
    const angle = (bay * Math.PI * 2) / bays;
    const group = new THREE.Group();
    group.position.set(Math.sin(angle) * radius, 0, -Math.cos(angle) * radius);
    group.rotation.y = -angle;
    scene.add(group);
    shelfGroups.push(group);
    const occupied = positions.filter((p) => p.bay === bay);
    for (const side of [-1, 1]) {
      const level = shelfLevels[(bay + (side === 1 ? 2 : 0)) % 4];
      const x = side * (width / 2 - 0.58);
      if (
        occupied.length &&
        !occupied.some((p) => Math.abs(p.y - level - 0.31) < 0.01 && Math.abs(p.x - x) < 0.56)
      )
        planter(group, x, level);
    }
    box(group, 0, 1.95, -0.34, width + 0.08, 3.9, 0.09, backing);
    for (const side of [-1, 1]) box(group, side * (width / 2 - 0.07), 1.79, 0, 0.14, 3.58, 0.74, pale);
    box(group, 0, 0.17, -0.04, width, 0.28, 0.64);
    box(group, 0, 3.48, -0.04, width + 0.12, 0.07, 0.62);
    for (const y of shelfLevels) {
      box(group, 0, y - 0.03, 0, width, 0.05, 0.7);
      box(group, 0, y - 0.035, 0.365, width, 0.06, 0.035);
    }
    box(group, 0, 3.56, 0.04, width, 0.012, 0.12, brass);
    if (departments[bay]) {
      const canvas = document.createElement("canvas");
      canvas.width = 1024;
      canvas.height = 112;
      const context = canvas.getContext("2d")!;
      context.fillStyle = "#15483f";
      context.fillRect(0, 0, 1024, 112);
      context.strokeStyle = "#bda77c";
      context.lineWidth = 2;
      context.strokeRect(7, 7, 1010, 98);
      context.fillStyle = "#fff7e5";
      context.font = "500 44px Georgia";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(callbacks.translate(departments[bay]), 512, 58, 940);
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      const plaque = new THREE.Mesh(
        new THREE.PlaneGeometry(Math.min(width - 0.3, 2.25), 0.17),
        new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
      );
      plaque.position.set(0, 3.32, 0.37);
      group.add(plaque);
    }
  }
  // Only fixed fittings are batched. Individual books stay pickable and can slide forward.
  scene.updateMatrixWorld(true);
  const batches = new Map<THREE.Material, THREE.Mesh[]>();
  for (const group of shelfGroups) {
    for (const child of group.children) {
      if (!(child instanceof THREE.Mesh) || ![unitBox, clay, foliage].includes(child.geometry)) continue;
      const groupByFinish = batches.get(child.material) ?? [];
      groupByFinish.push(child);
      batches.set(child.material, groupByFinish);
    }
  }
  for (const [material, parts] of batches) {
    const batch = new THREE.InstancedMesh(parts[0].geometry, material, parts.length);
    parts.forEach((part, index) => {
      batch.setMatrixAt(index, part.matrixWorld);
      part.removeFromParent();
    });
    scene.add(batch);
  }
  batches.clear();
  const bookGeometry = new THREE.BoxGeometry(0.424, 0.6, 0.075);
  const coverGeometry = new THREE.PlaneGeometry(0.424, 0.6);
  const pageGeometry = new THREE.PlaneGeometry(0.064, 0.57);
  const pages = new THREE.MeshStandardMaterial({ color: 0xf1e8d5, roughness: 1 });
  const meshes: THREE.Mesh<THREE.BoxGeometry, THREE.MeshStandardMaterial>[] = [];
  host.dataset.bookCount = String(books.length);
  host.dataset.shelfCount = String(bays);
  host.dataset.departments = JSON.stringify(departments);
  const images: HTMLImageElement[] = [];
  let disposed = false,
    frame = 0,
    targetYaw = initialYaw,
    targetPitch = 0,
    targetFov = defaultFieldOfView,
    lastTime = performance.now();
  let hovered: (typeof meshes)[number] | undefined,
    lastHeading = -1;
  const requestRender = () => {
    if (!frame && !disposed && document.visibilityState !== "hidden") frame = requestAnimationFrame(render);
  };
  const loaded: number[] = [];
  for (const [index, book] of books.entries()) {
    const position = positions[index];
    const edge = new THREE.MeshStandardMaterial({ color: coverColor(book.title), roughness: 0.8 });
    const cover = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
    const mesh = new THREE.Mesh(bookGeometry, edge);
    const face = new THREE.Mesh(coverGeometry, cover);
    face.position.z = 0.038;
    mesh.add(face);
    const paper = new THREE.Mesh(pageGeometry, pages);
    paper.rotation.y = Math.PI / 2;
    paper.position.x = 0.213;
    mesh.add(paper);
    mesh.position.set(position.x, position.y, 0.22);
    mesh.userData = { id: book.id };
    shelfGroups[position.bay].add(mesh);
    meshes.push(mesh);
    const image = new Image();
    images.push(image);
    image.onload = () => {
      if (disposed) return;
      loaded.push(book.id);
      if (loaded.length === books.length) host.dataset.coverIds = JSON.stringify(loaded);
      const texture = new THREE.Texture(image);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      texture.needsUpdate = true;
      cover.map = texture;
      cover.needsUpdate = true;
      requestRender();
    };
    image.src = "data:image/svg+xml," + encodeURIComponent(bookCoverSvg(book.title));
  }
  function render(now: number) {
    frame = 0;
    if (disposed) return;
    const elapsed = Math.min((now - lastTime) / 1000, 0.05);
    lastTime = now;
    const difference = targetYaw - camera.rotation.y;
    camera.rotation.y += difference * (1 - Math.exp(-elapsed * 13));
    let moving = Math.abs(difference) > 0.0001;
    const pitchDifference = targetPitch - camera.rotation.x;
    camera.rotation.x += pitchDifference * (1 - Math.exp(-elapsed * 13));
    moving ||= Math.abs(pitchDifference) > 0.0001;
    const zoomDifference = targetFov - camera.fov;
    camera.fov += zoomDifference * (1 - Math.exp(-elapsed * 13));
    if (zoomDifference) camera.updateProjectionMatrix();
    moving ||= Math.abs(zoomDifference) > 0.001;
    host.dataset.fieldOfView = camera.fov.toFixed(2);
    for (const mesh of meshes) {
      const goal = mesh === hovered ? 0.31 : 0.22;
      mesh.position.z += (goal - mesh.position.z) * 0.22;
      moving ||= Math.abs(goal - mesh.position.z) > 0.0005;
    }
    const heading = ((Math.round((-camera.rotation.y * 180) / Math.PI) % 360) + 360) % 360;
    if (heading !== lastHeading) {
      lastHeading = heading;
      callbacks.heading(heading);
    }
    renderer.render(scene, camera);
    host.dataset.drawCalls = String(renderer.info.render.calls);
    host.dataset.renderCount = String(Number(host.dataset.renderCount || 0) + 1);
    if (moving) requestRender();
  }
  const raycaster = new THREE.Raycaster(),
    pointer = new THREE.Vector2();
  const hit = (x: number, y: number) => {
    const rect = host.getBoundingClientRect();
    pointer.set(((x - rect.left) / rect.width) * 2 - 1, (-(y - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(pointer, camera);
    return raycaster.intersectObjects(meshes, false)[0]?.object as typeof hovered;
  };
  const controls = cameraControls(renderer.domElement, {
    rotate: (angle) => {
      // Track a finger or mouse directly. Only buttons use eased turns.
      targetYaw = camera.rotation.y += angle;
      requestRender();
    },
    zoom: (delta) => {
      targetFov = THREE.MathUtils.clamp(targetFov + delta * 0.035, 20, 76);
      if (delta < 0 && hovered) {
        const position = hovered.getWorldPosition(new THREE.Vector3());
        const yaw = -Math.atan2(position.x, -position.z);
        targetYaw += Math.atan2(Math.sin(yaw - targetYaw), Math.cos(yaw - targetYaw));
        targetPitch = Math.atan2(position.y - camera.position.y, Math.hypot(position.x, position.z));
      }
      if (targetFov >= defaultFieldOfView) targetPitch = 0;
      requestRender();
    },
    pick: (x, y) => {
      const mesh = hit(x, y);
      if (mesh) callbacks.select(mesh.userData.id);
    },
    hover: (x, y) => {
      const next = hit(x, y);
      if (next === hovered) return;
      hovered = next;
      renderer.domElement.style.cursor = next ? "pointer" : "grab";
      requestRender();
    },
  });
  const resize = () => {
    const { width: w, height: h } = host.getBoundingClientRect();
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(h, 1);
    camera.updateProjectionMatrix();
    requestRender();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  const visibility = () => {
    if (document.visibilityState === "hidden") {
      cancelAnimationFrame(frame);
      frame = 0;
    } else {
      lastTime = performance.now();
      requestRender();
    }
  };
  const lost = (event: Event) => {
    event.preventDefault();
    callbacks.failure();
  };
  document.addEventListener("visibilitychange", visibility);
  renderer.domElement.addEventListener("webglcontextlost", lost);
  resize();
  return {
    turn(radians: number) {
      targetYaw += radians;
      requestRender();
    },
    yaw() {
      return camera.rotation.y;
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      controls();
      observer.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      for (const image of images) {
        image.onload = null;
        image.src = "";
      }
      const geometries = new Set<THREE.BufferGeometry>(),
        materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (object instanceof THREE.Mesh) {
          if (object instanceof THREE.InstancedMesh) object.dispose();
          geometries.add(object.geometry);
          for (const material of Array.isArray(object.material) ? object.material : [object.material])
            materials.add(material);
        }
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) {
        if ("map" in material && material.map instanceof THREE.Texture) material.map.dispose();
        material.dispose();
      }
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
