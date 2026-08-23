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
    zSpeed: range(0, -30, 30, 0.5),
    depth: range(0.42, 0.15, 0.8, 0.01),
    perspective: range(0.34, 0, 0.8, 0.01),
    distribution: {
      type: "select" as const,
      options: ["Fibonacci", "Blue noise", "Latitude rings", "Random"],
      default: "Fibonacci",
    },
  },
  Icons: {
    count: range(54, 18, 80, 1),
    size: range(27, 14, 96, 1),
    blankOnly: false,
    color: { type: "color" as const, default: "#24262b" },
    weight: {
      type: "select" as const,
      options: ["thin", "light", "regular", "bold", "fill"],
      default: "regular",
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
  Appearance: {
    guides: true,
    connections: range(3, 1, 6, 1),
    threshold: range(0.2, 0, 1, 0.01),
    lineColor: { type: "color" as const, default: "#d4d5d6" },
    lineThickness: range(1, 0.25, 4, 0.25),
    lineStyle: {
      type: "select" as const,
      options: ["Solid", "Dashed", "Dotted"],
      default: "Solid",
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
  xRotation: number,
  yRotation: number,
  zRotation: number,
  radius: number,
  depth: number,
  perspective: number,
) {
  const cosY = Math.cos(yRotation);
  const sinY = Math.sin(yRotation);
  const rotatedX = point.x * cosY + point.z * sinY;
  const yRotatedZ = -point.x * sinY + point.z * cosY;
  const cosX = Math.cos(xRotation);
  const sinX = Math.sin(xRotation);
  const rotatedY = point.y * cosX - yRotatedZ * sinX;
  const z = point.y * sinX + yRotatedZ * cosX;
  const cosZ = Math.cos(zRotation);
  const sinZ = Math.sin(zRotation);
  const x = rotatedX * cosZ - rotatedY * sinZ;
  const y = rotatedX * sinZ + rotatedY * cosZ;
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
  xRotation,
  yRotation,
  zRotation,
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
  xRotation: ReturnType<typeof useMotionValue<number>>;
  yRotation: ReturnType<typeof useMotionValue<number>>;
  zRotation: ReturnType<typeof useMotionValue<number>>;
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
      xRotation.get(),
      yRotation.get(),
      zRotation.get(),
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
  xRotation,
  yRotation,
  zRotation,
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
  xRotation: ReturnType<typeof useMotionValue<number>>;
  yRotation: ReturnType<typeof useMotionValue<number>>;
  zRotation: ReturnType<typeof useMotionValue<number>>;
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
        xRotation.get(),
        yRotation.get(),
        zRotation.get(),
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
  const xRotation = useMotionValue(0);
  const yRotation = useMotionValue(0);
  const zRotation = useMotionValue(0);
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

  useAnimationFrame((_time, delta) => {
    if (reduceMotion) return;
    const elapsed = delta / 1000;
    const radians = Math.PI / 180;
    xRotation.set(xRotation.get() + elapsed * p.Sphere.xSpeed * radians);
    yRotation.set(yRotation.get() + elapsed * p.Sphere.ySpeed * radians);
    zRotation.set(zRotation.get() + elapsed * p.Sphere.zSpeed * radians);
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
          className="globe"
          style={
            {
              "--globe-size": `${p.Sphere.size}px`,
            } as React.CSSProperties
          }
          role="img"
          aria-label={`${count} file icons arranged evenly on a rotating sphere`}
        >
          {p.Appearance.guides && mounted ? (
            <GuideNetwork
              points={points}
              edges={guideEdges}
              size={renderedSize}
              xRotation={xRotation}
              yRotation={yRotation}
              zRotation={zRotation}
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
                  xRotation={xRotation}
                  yRotation={yRotation}
                  zRotation={zRotation}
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
