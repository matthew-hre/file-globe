"use client";

import {
  FileAudioIcon,
  FileCloudIcon,
  FileCodeIcon,
  FileCssIcon,
  FileCsvIcon,
  FileDocIcon,
  FileHtmlIcon,
  FileIcon,
  FileImageIcon,
  FileJsIcon,
  FileMdIcon,
  FilePdfIcon,
  FilePptIcon,
  FileTextIcon,
  FileTsIcon,
  FileVideoIcon,
  FileXlsIcon,
  FileZipIcon,
} from "@phosphor-icons/react";
import type { Icon, IconWeight } from "@phosphor-icons/react";
import { DialRoot, useDialKit } from "dialkit";
import {
  motion,
  useAnimationFrame,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";

type Point = { x: number; y: number; z: number };
type Quaternion = { x: number; y: number; z: number; w: number };

const IDENTITY_ORIENTATION: Quaternion = { x: 0, y: 0, z: 0, w: 1 };

function multiplyQuaternions(a: Quaternion, b: Quaternion): Quaternion {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x,
    z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  };
}

function axisRotation(axis: "x" | "y" | "z", angle: number): Quaternion {
  const halfAngle = angle / 2;
  const sine = Math.sin(halfAngle);

  return {
    x: axis === "x" ? sine : 0,
    y: axis === "y" ? sine : 0,
    z: axis === "z" ? sine : 0,
    w: Math.cos(halfAngle),
  };
}

function advanceOrientation(
  orientation: Quaternion,
  xAngle: number,
  yAngle: number,
  zAngle: number,
) {
  let next = orientation;
  if (xAngle !== 0) next = multiplyQuaternions(axisRotation("x", xAngle), next);
  if (yAngle !== 0) next = multiplyQuaternions(axisRotation("y", yAngle), next);
  if (zAngle !== 0) next = multiplyQuaternions(axisRotation("z", zAngle), next);

  const magnitude = Math.hypot(next.x, next.y, next.z, next.w);
  return {
    x: next.x / magnitude,
    y: next.y / magnitude,
    z: next.z / magnitude,
    w: next.w / magnitude,
  };
}

function rotatePoint(point: Point, orientation: Quaternion): Point {
  const tx = 2 * (orientation.y * point.z - orientation.z * point.y);
  const ty = 2 * (orientation.z * point.x - orientation.x * point.z);
  const tz = 2 * (orientation.x * point.y - orientation.y * point.x);

  return {
    x: point.x + orientation.w * tx + orientation.y * tz - orientation.z * ty,
    y: point.y + orientation.w * ty + orientation.z * tx - orientation.x * tz,
    z: point.z + orientation.w * tz + orientation.x * ty - orientation.y * tx,
  };
}

const range = (
  initial: number,
  min: number,
  max: number,
  step: number,
): [number, number, number, number] => [initial, min, max, step];

const GLOBE_DIALS = {
  Sphere: {
    size: range(520, 280, 760, 10),
    xSpeed: range(0, -30, 30, 0.5),
    ySpeed: range(7, -30, 30, 0.5),
    zSpeed: range(6, -30, 30, 0.5),
    depth: range(0.65, 0.15, 0.8, 0.01),
    perspective: range(0.2, 0, 0.8, 0.01),
    distribution: {
      type: "select" as const,
      options: ["Fibonacci", "Blue noise", "Latitude rings", "Random"],
      default: "Fibonacci",
    },
  },
  Icons: {
    count: range(60, 18, 80, 1),
    size: range(32, 14, 96, 1),
    blankOnly: true,
    color: { type: "color" as const, default: "#24262b" },
    weight: {
      type: "select" as const,
      options: ["thin", "light", "regular", "bold", "fill"],
      default: "light",
    },
  },
  "File types": {
    _collapsed: true,
    blank: true,
    text: true,
    code: true,
    image: true,
    PDF: true,
    ZIP: true,
    audio: true,
    video: true,
    cloud: true,
    DOC: true,
    CSV: true,
    HTML: true,
    CSS: true,
    JavaScript: true,
    TypeScript: true,
    Markdown: true,
    PowerPoint: true,
    Excel: true,
  },
  Interaction: {
    mouse: true,
    keyboard: true,
  },
  Appearance: {
    guides: false,
    connections: range(3, 1, 6, 1),
    threshold: range(0.2, 0, 1, 0.01),
    lineColor: { type: "color" as const, default: "#d4d5d6" },
    lineThickness: range(1, 0.25, 4, 0.25),
    lineStyle: {
      type: "select" as const,
      options: ["Solid", "Dashed", "Dotted"],
      default: "Dashed",
    },
  },
};

function makeFibonacciSphere(count: number): Point[] {
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  return Array.from({ length: count }, (_, index) => {
    const y = 1 - (index / (count - 1)) * 2;
    const radius = Math.sqrt(1 - y * y);
    const theta = goldenAngle * index;

    return {
      x: Math.cos(theta) * radius,
      y,
      z: Math.sin(theta) * radius,
    };
  });
}

function createRandom(seed: number) {
  let value = seed;

  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function randomSpherePoint(random: () => number): Point {
  const y = random() * 2 - 1;
  const radius = Math.sqrt(1 - y * y);
  const theta = random() * Math.PI * 2;

  return {
    x: Math.cos(theta) * radius,
    y,
    z: Math.sin(theta) * radius,
  };
}

function makeRandomSphere(count: number): Point[] {
  const random = createRandom(count * 7919);
  return Array.from({ length: count }, () => randomSpherePoint(random));
}

function makeBlueNoiseSphere(count: number): Point[] {
  const random = createRandom(count * 104729);
  const points: Point[] = [randomSpherePoint(random)];

  while (points.length < count) {
    let bestCandidate = randomSpherePoint(random);
    let bestDistance = -1;

    for (let candidateIndex = 0; candidateIndex < 40; candidateIndex++) {
      const candidate = randomSpherePoint(random);
      let nearestDistance = Number.POSITIVE_INFINITY;

      for (const point of points) {
        const dx = candidate.x - point.x;
        const dy = candidate.y - point.y;
        const dz = candidate.z - point.z;
        nearestDistance = Math.min(nearestDistance, dx * dx + dy * dy + dz * dz);
      }

      if (nearestDistance > bestDistance) {
        bestCandidate = candidate;
        bestDistance = nearestDistance;
      }
    }

    points.push(bestCandidate);
  }

  return points;
}

function makeLatitudeRings(count: number): Point[] {
  const ringCount = Math.max(3, Math.round(Math.sqrt(count / 2)));
  const rings = Array.from({ length: ringCount }, (_, index) => {
    const latitude = Math.PI / 2 - ((index + 0.5) / ringCount) * Math.PI;
    return { latitude, weight: Math.cos(latitude), count: 0, fraction: 0 };
  });
  const totalWeight = rings.reduce((sum, ring) => sum + ring.weight, 0);

  for (const ring of rings) {
    const exactCount = (ring.weight / totalWeight) * count;
    ring.count = Math.max(1, Math.floor(exactCount));
    ring.fraction = exactCount - Math.floor(exactCount);
  }

  let remaining = count - rings.reduce((sum, ring) => sum + ring.count, 0);
  const allocationOrder = rings.toSorted((a, b) => b.fraction - a.fraction);
  for (let index = 0; remaining > 0; index++, remaining--) {
    allocationOrder[index % allocationOrder.length].count++;
  }

  return rings.flatMap((ring, ringIndex) => {
    const y = Math.sin(ring.latitude);
    const radius = Math.cos(ring.latitude);
    const phase = (ringIndex % 2) * (Math.PI / ring.count);

    return Array.from({ length: ring.count }, (_, pointIndex) => {
      const theta = (pointIndex / ring.count) * Math.PI * 2 + phase;
      return {
        x: Math.cos(theta) * radius,
        y,
        z: Math.sin(theta) * radius,
      };
    });
  });
}

function makeSpherePoints(count: number, distribution: string): Point[] {
  switch (distribution) {
    case "Blue noise":
      return makeBlueNoiseSphere(count);
    case "Latitude rings":
      return makeLatitudeRings(count);
    case "Random":
      return makeRandomSphere(count);
    default:
      return makeFibonacciSphere(count);
  }
}

function makeGuideEdges(
  points: Point[],
  connectionCount: number,
  threshold: number,
) {
  const edgeKeys = new Set<string>();
  const edges: [number, number][] = [];
  const addEdge = (first: number, second: number) => {
    const start = Math.min(first, second);
    const end = Math.max(first, second);
    const key = `${start}:${end}`;

    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push([start, end]);
    }
  };

  for (let pointIndex = 0; pointIndex < points.length; pointIndex++) {
    const point = points[pointIndex];
    const sortedNeighbors = points
      .map((candidate, candidateIndex) => {
        const dx = point.x - candidate.x;
        const dy = point.y - candidate.y;
        const dz = point.z - candidate.z;
        return { candidateIndex, distance: dx * dx + dy * dy + dz * dz };
      })
      .filter(({ candidateIndex }) => candidateIndex !== pointIndex)
      .toSorted((a, b) => a.distance - b.distance);
    const nearestDistance = sortedNeighbors[connectionCount - 1].distance;
    const candidates =
      threshold === 0
        ? sortedNeighbors.slice(0, connectionCount)
        : sortedNeighbors.filter(
            ({ distance }) => distance <= nearestDistance * (1 + threshold * 2),
          );
    const random = createRandom(points.length * 15485863 + pointIndex);
    const neighbors = candidates
      .map((candidate) => ({ candidate, order: random() }))
      .toSorted((a, b) => a.order - b.order)
      .slice(0, connectionCount)
      .map(({ candidate }) => candidate);

    for (const { candidateIndex } of neighbors) {
      addEdge(pointIndex, candidateIndex);
    }
  }

  return edges;
}

function projectPoint(
  point: Point,
  orientation: Quaternion,
  radius: number,
  depth: number,
  perspective: number,
) {
  const { x, y, z } = rotatePoint(point, orientation);
  const perspectiveScale = 1 / (1 - z * perspective * 0.22);
  const proximity = (z + 1) / 2;

  return {
    x: x * radius * perspectiveScale,
    y: y * radius * perspectiveScale,
    z,
    scale: (depth + proximity * (1 - depth)) * perspectiveScale,
    opacity: 0.22 + proximity * 0.78,
  };
}

function GlobeFile({
  point,
  index,
  orientation,
  radius,
  depth,
  perspective,
  iconSize,
  weight,
  icons,
  iconColor,
}: {
  point: Point;
  index: number;
  orientation: ReturnType<typeof useMotionValue<Quaternion>>;
  radius: number;
  depth: number;
  perspective: number;
  iconSize: number;
  weight: IconWeight;
  icons: Icon[];
  iconColor: string;
}) {
  const IconComponent = icons[index % icons.length];
  const projection = () =>
    projectPoint(
      point,
      orientation.get(),
      radius,
      depth,
      perspective,
    );
  const x = useTransform(() => projection().x);
  const y = useTransform(() => projection().y);
  const scale = useTransform(() => projection().scale);
  const opacity = useTransform(() => projection().opacity);
  const zIndex = useTransform(() => Math.round((projection().z + 1) * 100));

  return (
    <motion.div
      className="globe-file-anchor"
      style={{ x, y, scale, opacity, zIndex }}
      aria-hidden="true"
    >
      <div className="globe-file">
        <IconComponent color={iconColor} size={iconSize} weight={weight} />
      </div>
    </motion.div>
  );
}

function GuideNetwork({
  points,
  edges,
  size,
  orientation,
  radius,
  depth,
  perspective,
  lineColor,
  lineThickness,
  lineStyle,
}: {
  points: Point[];
  edges: [number, number][];
  size: number;
  orientation: ReturnType<typeof useMotionValue<Quaternion>>;
  radius: number;
  depth: number;
  perspective: number;
  lineColor: string;
  lineThickness: number;
  lineStyle: string;
}) {
  const path = useTransform(() => {
    const center = size / 2;
    const projected = points.map((point) =>
      projectPoint(
        point,
        orientation.get(),
        radius,
        depth,
        perspective,
      ),
    );

    return edges
      .map(([start, end]) => {
        const a = projected[start];
        const b = projected[end];
        return `M ${center + a.x} ${center + a.y} L ${center + b.x} ${center + b.y}`;
      })
      .join(" ");
  });

  return (
    <svg
      className="globe-guides"
      viewBox={`0 0 ${size} ${size}`}
      aria-hidden="true"
    >
      <motion.path
        d={path}
        vectorEffect="non-scaling-stroke"
        stroke={lineColor}
        strokeWidth={lineThickness}
        strokeDasharray={
          lineStyle === "Dashed" ? "6 5" : lineStyle === "Dotted" ? "1 5" : undefined
        }
        strokeLinecap={lineStyle === "Dotted" ? "round" : "butt"}
      />
    </svg>
  );
}

export function FileGlobe() {
  const p = useDialKit("File globe", GLOBE_DIALS, {
    id: "file-globe",
    persist: true,
  });
  const [mounted, setMounted] = useState(false);
  const [renderedSize, setRenderedSize] = useState(p.Sphere.size);
  const globeRef = useRef<HTMLDivElement>(null);
  const orientation = useMotionValue<Quaternion>(IDENTITY_ORIENTATION);
  const drag = useRef({
    active: false,
    x: 0,
    y: 0,
    time: 0,
    xVelocity: 0,
    yVelocity: 0,
  });
  const reduceMotion = useReducedMotion();
  const count = Math.round(p.Icons.count);
  const points = useMemo(
    () => makeSpherePoints(count, p.Sphere.distribution),
    [count, p.Sphere.distribution],
  );
  const guideEdges = useMemo(
    () =>
      makeGuideEdges(
        points,
        Math.round(p.Appearance.connections),
        p.Appearance.threshold,
      ),
    [points, p.Appearance.connections, p.Appearance.threshold],
  );
  const selectedIcons = [
    p["File types"].blank ? FileIcon : null,
    p["File types"].text ? FileTextIcon : null,
    p["File types"].code ? FileCodeIcon : null,
    p["File types"].image ? FileImageIcon : null,
    p["File types"].PDF ? FilePdfIcon : null,
    p["File types"].ZIP ? FileZipIcon : null,
    p["File types"].audio ? FileAudioIcon : null,
    p["File types"].video ? FileVideoIcon : null,
    p["File types"].cloud ? FileCloudIcon : null,
    p["File types"].DOC ? FileDocIcon : null,
    p["File types"].CSV ? FileCsvIcon : null,
    p["File types"].HTML ? FileHtmlIcon : null,
    p["File types"].CSS ? FileCssIcon : null,
    p["File types"].JavaScript ? FileJsIcon : null,
    p["File types"].TypeScript ? FileTsIcon : null,
    p["File types"].Markdown ? FileMdIcon : null,
    p["File types"].PowerPoint ? FilePptIcon : null,
    p["File types"].Excel ? FileXlsIcon : null,
  ].filter((icon): icon is Icon => icon !== null);
  const enabledIcons =
    p.Icons.blankOnly || selectedIcons.length === 0 ? [FileIcon] : selectedIcons;

  useEffect(() => {
    setMounted(true);
    if (!globeRef.current) return;

    const observer = new ResizeObserver(([entry]) => {
      setRenderedSize(entry.contentRect.width);
    });
    observer.observe(globeRef.current);
    return () => observer.disconnect();
  }, []);

  const handlePointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!p.Interaction.mouse || event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      active: true,
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
      xVelocity: 0,
      yVelocity: 0,
    };
  };

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const current = drag.current;
    if (!p.Interaction.mouse || !current.active) return;

    const now = performance.now();
    const elapsed = Math.max((now - current.time) / 1000, 1 / 120);
    const deltaX = event.clientX - current.x;
    const deltaY = event.clientY - current.y;
    const sensitivity = (0.35 * Math.PI) / 180;
    const maxVelocity = 4;
    const nextXVelocity = Math.max(
      -maxVelocity,
      Math.min(maxVelocity, (-deltaY * sensitivity) / elapsed),
    );
    const nextYVelocity = Math.max(
      -maxVelocity,
      Math.min(maxVelocity, (deltaX * sensitivity) / elapsed),
    );

    orientation.set(
      advanceOrientation(
        orientation.get(),
        -deltaY * sensitivity,
        deltaX * sensitivity,
        0,
      ),
    );
    current.xVelocity = current.xVelocity * 0.2 + nextXVelocity * 0.8;
    current.yVelocity = current.yVelocity * 0.2 + nextYVelocity * 0.8;
    current.x = event.clientX;
    current.y = event.clientY;
    current.time = now;
  };

  const handlePointerEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (performance.now() - drag.current.time > 100) {
      drag.current.xVelocity = 0;
      drag.current.yVelocity = 0;
    }
    drag.current.active = false;
    if (event.type === "pointercancel") {
      drag.current.xVelocity = 0;
      drag.current.yVelocity = 0;
    }
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (!p.Interaction.keyboard) return;
    const step = (8 * Math.PI) / 180;
    let xAngle = 0;
    let yAngle = 0;
    if (event.key === "ArrowLeft") yAngle = -step;
    else if (event.key === "ArrowRight") yAngle = step;
    else if (event.key === "ArrowUp") xAngle = -step;
    else if (event.key === "ArrowDown") xAngle = step;
    else return;

    event.preventDefault();
    orientation.set(advanceOrientation(orientation.get(), xAngle, yAngle, 0));
    drag.current.xVelocity = 0;
    drag.current.yVelocity = 0;
  };

  useAnimationFrame((_time, delta) => {
    if (reduceMotion || drag.current.active) return;
    const elapsed = Math.min(delta / 1000, 0.05);
    const radians = Math.PI / 180;
    orientation.set(
      advanceOrientation(
        orientation.get(),
        elapsed * (p.Sphere.xSpeed * radians + drag.current.xVelocity),
        elapsed * (p.Sphere.ySpeed * radians + drag.current.yVelocity),
        elapsed * p.Sphere.zSpeed * radians,
      ),
    );
    const decay = Math.exp(-4 * elapsed);
    drag.current.xVelocity *= decay;
    drag.current.yVelocity *= decay;
  });

  const radius = Math.max(
    80,
    (renderedSize - p.Icons.size * 2.4) / 2,
  );

  return (
    <main className="stage">
      <section className="globe-study" aria-label="Interactive file globe">
        <div
          ref={globeRef}
          className={`globe ${p.Interaction.mouse ? "is-draggable" : ""}`}
          style={
            {
              "--globe-size": `${p.Sphere.size}px`,
            } as React.CSSProperties
          }
          role={p.Interaction.mouse || p.Interaction.keyboard ? "group" : "img"}
          tabIndex={p.Interaction.keyboard ? 0 : undefined}
          aria-label={`${count} file icons arranged evenly on a rotating sphere.${p.Interaction.mouse ? " Drag to rotate." : ""}${p.Interaction.keyboard ? " Use the arrow keys to rotate." : ""}`}
          onKeyDown={handleKeyDown}
          onPointerCancel={handlePointerEnd}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerEnd}
          onLostPointerCapture={() => {
            drag.current.active = false;
          }}
        >
          {p.Appearance.guides && mounted ? (
            <GuideNetwork
              points={points}
              edges={guideEdges}
              size={renderedSize}
              orientation={orientation}
              radius={radius}
              depth={p.Sphere.depth}
              perspective={p.Sphere.perspective}
              lineColor={p.Appearance.lineColor}
              lineThickness={p.Appearance.lineThickness}
              lineStyle={p.Appearance.lineStyle}
            />
          ) : null}
          {mounted
            ? points.map((point, index) => (
                <GlobeFile
                  key={index}
                  point={point}
                  index={index}
                  orientation={orientation}
                  radius={radius}
                  depth={p.Sphere.depth}
                  perspective={p.Sphere.perspective}
                  iconSize={p.Icons.size}
                  weight={p.Icons.weight as IconWeight}
                  icons={enabledIcons}
                  iconColor={p.Icons.color}
                />
              ))
            : null}
        </div>
      </section>
      <DialRoot position="top-right" defaultOpen theme="light" productionEnabled />
    </main>
  );
}
