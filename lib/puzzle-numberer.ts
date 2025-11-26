/**
 * Connect-the-Dots Puzzle Numbering Tool
 *
 * This utility parses SVG files containing dots (circles), stars (polygon endpoints),
 * and line segments, then adds sequential numbers to create a connect-the-dots puzzle.
 */

export interface Point {
  x: number;
  y: number;
}

export interface Dot extends Point {
  id: string;
  isStar: boolean;
  radius: number;
  element: SVGElement | null;
  connections: string[]; // IDs of connected dots
  number?: number;
  numberPosition?: Point;
  fontSize?: number;
}

export interface Line {
  id: string;
  start: Point;
  end: Point;
  element: SVGElement | null;
}

export interface ParsedSVG {
  dots: Map<string, Dot>;
  lines: Line[];
  width: number;
  height: number;
  originalSVG: string;
}

export interface NumberPlacement {
  dotId: string;
  number: number;
  position: Point;
  fontSize: number;
}

// Distance threshold to consider two points as the same
const POINT_TOLERANCE = 5;
const DEFAULT_FONT_SIZE = 14;
const MIN_FONT_SIZE = 8;
const NUMBER_PADDING = 4;

/**
 * Calculate distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
}

/**
 * Check if two points are approximately the same location
 */
export function pointsMatch(p1: Point, p2: Point, tolerance = POINT_TOLERANCE): boolean {
  return distance(p1, p2) <= tolerance;
}

/**
 * Parse SVG string and extract dots, stars, and lines
 */
export function parseSVG(svgString: string): ParsedSVG {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svg = doc.querySelector('svg');

  if (!svg) {
    throw new Error('Invalid SVG: No SVG element found');
  }

  const width = parseFloat(svg.getAttribute('width') || svg.getAttribute('viewBox')?.split(' ')[2] || '800');
  const height = parseFloat(svg.getAttribute('height') || svg.getAttribute('viewBox')?.split(' ')[3] || '600');

  const dots = new Map<string, Dot>();
  const lines: Line[] = [];

  // Extract circles (dots)
  const circles = svg.querySelectorAll('circle');
  circles.forEach((circle, index) => {
    const cx = parseFloat(circle.getAttribute('cx') || '0');
    const cy = parseFloat(circle.getAttribute('cy') || '0');
    const r = parseFloat(circle.getAttribute('r') || '3');

    const id = circle.getAttribute('id') || `dot-${index}`;
    dots.set(id, {
      id,
      x: cx,
      y: cy,
      radius: r,
      isStar: false,
      element: circle,
      connections: [],
    });
  });

  // Extract polygons (potential stars)
  const polygons = svg.querySelectorAll('polygon');
  polygons.forEach((polygon, index) => {
    const points = polygon.getAttribute('points');
    if (points) {
      const center = getPolygonCenter(points);
      const isStar = isStarShape(points);
      const id = polygon.getAttribute('id') || `polygon-${index}`;

      dots.set(id, {
        id,
        x: center.x,
        y: center.y,
        radius: 5,
        isStar: isStar,
        element: polygon,
        connections: [],
      });
    }
  });

  // Extract paths that might be stars (star shapes often use paths)
  const paths = svg.querySelectorAll('path');
  paths.forEach((path, index) => {
    const d = path.getAttribute('d') || '';
    const fill = path.getAttribute('fill');
    const stroke = path.getAttribute('stroke');

    // Check if this path looks like a star or a small filled shape (dot)
    if (isStarPath(d)) {
      const center = getPathCenter(d);
      const id = path.getAttribute('id') || `star-path-${index}`;

      dots.set(id, {
        id,
        x: center.x,
        y: center.y,
        radius: 5,
        isStar: true,
        element: path,
        connections: [],
      });
    } else if (isLinePath(d)) {
      // This is a line segment path
      const linePoints = extractLineFromPath(d);
      linePoints.forEach((line, lineIndex) => {
        lines.push({
          id: `path-line-${index}-${lineIndex}`,
          start: line.start,
          end: line.end,
          element: path,
        });
      });
    }
  });

  // Extract line elements
  const lineElements = svg.querySelectorAll('line');
  lineElements.forEach((line, index) => {
    const x1 = parseFloat(line.getAttribute('x1') || '0');
    const y1 = parseFloat(line.getAttribute('y1') || '0');
    const x2 = parseFloat(line.getAttribute('x2') || '0');
    const y2 = parseFloat(line.getAttribute('y2') || '0');

    lines.push({
      id: line.getAttribute('id') || `line-${index}`,
      start: { x: x1, y: y1 },
      end: { x: x2, y: y2 },
      element: line,
    });
  });

  // Extract polylines
  const polylines = svg.querySelectorAll('polyline');
  polylines.forEach((polyline, index) => {
    const points = polyline.getAttribute('points');
    if (points) {
      const pointList = parsePolylinePoints(points);
      for (let i = 0; i < pointList.length - 1; i++) {
        lines.push({
          id: `polyline-${index}-${i}`,
          start: pointList[i],
          end: pointList[i + 1],
          element: polyline,
        });
      }
    }
  });

  // Build connections between dots based on lines
  buildConnections(dots, lines);

  return {
    dots,
    lines,
    width,
    height,
    originalSVG: svgString,
  };
}

/**
 * Get the center point of a polygon from its points string
 */
function getPolygonCenter(pointsStr: string): Point {
  const points = pointsStr.trim().split(/[\s,]+/).map(Number);
  let sumX = 0, sumY = 0, count = 0;

  for (let i = 0; i < points.length - 1; i += 2) {
    sumX += points[i];
    sumY += points[i + 1];
    count++;
  }

  return { x: sumX / count, y: sumY / count };
}

/**
 * Check if a polygon points string represents a star shape
 */
function isStarShape(pointsStr: string): boolean {
  const points = pointsStr.trim().split(/[\s,]+/).map(Number);
  const numPoints = points.length / 2;

  // Stars typically have 5, 6, or more points with alternating distances from center
  if (numPoints < 5) return false;

  const center = getPolygonCenter(pointsStr);
  const distances: number[] = [];

  for (let i = 0; i < points.length - 1; i += 2) {
    distances.push(distance(center, { x: points[i], y: points[i + 1] }));
  }

  // Check for alternating pattern (characteristic of stars)
  let alternating = true;
  for (let i = 2; i < distances.length && alternating; i++) {
    const pattern = Math.sign(distances[i] - distances[i - 1]);
    const prevPattern = Math.sign(distances[i - 1] - distances[i - 2]);
    if (pattern === prevPattern && pattern !== 0) {
      alternating = false;
    }
  }

  return alternating && numPoints >= 5;
}

/**
 * Check if a path d attribute represents a star
 */
function isStarPath(d: string): boolean {
  // Look for star-like patterns in the path
  const commands = d.match(/[MLHVCSQTAZ][^MLHVCSQTAZ]*/gi) || [];

  // A star path typically has many L (lineto) commands in a closed path
  const lineCommands = commands.filter(cmd => cmd[0].toUpperCase() === 'L').length;
  const isClosed = d.toUpperCase().includes('Z');

  // Stars usually have 10+ line segments (5-pointed star = 10 lines) and are closed
  return lineCommands >= 8 && isClosed;
}

/**
 * Check if a path represents a line or series of lines
 */
function isLinePath(d: string): boolean {
  const commands = d.match(/[MLHVCSQTAZ][^MLHVCSQTAZ]*/gi) || [];

  // Simple line paths have M followed by L commands, not closed
  const hasOnlyLines = commands.every(cmd => {
    const type = cmd[0].toUpperCase();
    return ['M', 'L', 'H', 'V', ' '].includes(type);
  });

  return hasOnlyLines && commands.length >= 2;
}

/**
 * Get center of a path
 */
function getPathCenter(d: string): Point {
  const coords = d.match(/-?\d+\.?\d*/g)?.map(Number) || [];
  let sumX = 0, sumY = 0, count = 0;

  for (let i = 0; i < coords.length - 1; i += 2) {
    sumX += coords[i];
    sumY += coords[i + 1];
    count++;
  }

  return count > 0 ? { x: sumX / count, y: sumY / count } : { x: 0, y: 0 };
}

/**
 * Extract line segments from a path d attribute
 */
function extractLineFromPath(d: string): Array<{ start: Point; end: Point }> {
  const lines: Array<{ start: Point; end: Point }> = [];
  const commands = d.match(/[MLHVCSQTAZ][^MLHVCSQTAZ]*/gi) || [];

  let currentX = 0, currentY = 0;
  let startX = 0, startY = 0;

  commands.forEach(cmd => {
    const type = cmd[0];
    const coords = cmd.slice(1).trim().split(/[\s,]+/).map(Number).filter(n => !isNaN(n));

    switch (type.toUpperCase()) {
      case 'M':
        if (type === 'M') {
          currentX = coords[0];
          currentY = coords[1];
        } else {
          currentX += coords[0];
          currentY += coords[1];
        }
        startX = currentX;
        startY = currentY;
        break;
      case 'L':
        const prevX = currentX, prevY = currentY;
        if (type === 'L') {
          currentX = coords[0];
          currentY = coords[1];
        } else {
          currentX += coords[0];
          currentY += coords[1];
        }
        lines.push({
          start: { x: prevX, y: prevY },
          end: { x: currentX, y: currentY },
        });
        break;
      case 'H':
        lines.push({
          start: { x: currentX, y: currentY },
          end: { x: type === 'H' ? coords[0] : currentX + coords[0], y: currentY },
        });
        currentX = type === 'H' ? coords[0] : currentX + coords[0];
        break;
      case 'V':
        lines.push({
          start: { x: currentX, y: currentY },
          end: { x: currentX, y: type === 'V' ? coords[0] : currentY + coords[0] },
        });
        currentY = type === 'V' ? coords[0] : currentY + coords[0];
        break;
      case 'Z':
        if (currentX !== startX || currentY !== startY) {
          lines.push({
            start: { x: currentX, y: currentY },
            end: { x: startX, y: startY },
          });
        }
        currentX = startX;
        currentY = startY;
        break;
    }
  });

  return lines;
}

/**
 * Parse polyline points string
 */
function parsePolylinePoints(pointsStr: string): Point[] {
  const values = pointsStr.trim().split(/[\s,]+/).map(Number);
  const points: Point[] = [];

  for (let i = 0; i < values.length - 1; i += 2) {
    points.push({ x: values[i], y: values[i + 1] });
  }

  return points;
}

/**
 * Build connections between dots based on line endpoints
 */
function buildConnections(dots: Map<string, Dot>, lines: Line[]): void {
  lines.forEach(line => {
    let startDot: Dot | null = null;
    let endDot: Dot | null = null;

    dots.forEach(dot => {
      if (pointsMatch(line.start, dot)) {
        startDot = dot;
      }
      if (pointsMatch(line.end, dot)) {
        endDot = dot;
      }
    });

    if (startDot && endDot && startDot.id !== endDot.id) {
      if (!startDot.connections.includes(endDot.id)) {
        startDot.connections.push(endDot.id);
      }
      if (!endDot.connections.includes(startDot.id)) {
        endDot.connections.push(startDot.id);
      }
    }
  });
}

/**
 * Calculate local density around a dot
 */
function calculateDensity(dot: Dot, allDots: Map<string, Dot>, radius = 50): number {
  let count = 0;
  allDots.forEach(otherDot => {
    if (otherDot.id !== dot.id && distance(dot, otherDot) <= radius) {
      count++;
    }
  });
  return count;
}

/**
 * Find connected chains of dots (paths from non-star to star)
 */
export function findChains(dots: Map<string, Dot>): Dot[][] {
  const chains: Dot[][] = [];
  const visited = new Set<string>();

  // Find all endpoint dots (stars or dots with only one connection)
  const endpoints: Dot[] = [];
  const starEndpoints: Dot[] = [];

  dots.forEach(dot => {
    if (dot.isStar) {
      starEndpoints.push(dot);
    } else if (dot.connections.length === 1) {
      endpoints.push(dot);
    }
  });

  // Start chains from non-star endpoints
  const startPoints = endpoints.length > 0 ? endpoints : Array.from(dots.values()).filter(d => d.connections.length > 0);

  startPoints.forEach(startDot => {
    if (visited.has(startDot.id)) return;

    const chain: Dot[] = [];
    let current: Dot | undefined = startDot;

    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      chain.push(current);

      // If we hit a star, end the chain
      if (current.isStar) break;

      // Find next unvisited connected dot
      current = current.connections
        .map(id => dots.get(id))
        .find(d => d && !visited.has(d.id)) as Dot | undefined;
    }

    if (chain.length > 0) {
      chains.push(chain);
    }
  });

  // Handle any remaining unvisited dots (disconnected or cycles)
  dots.forEach(dot => {
    if (!visited.has(dot.id) && dot.connections.length > 0) {
      const chain: Dot[] = [];
      let current: Dot | undefined = dot;

      while (current && !visited.has(current.id)) {
        visited.add(current.id);
        chain.push(current);
        current = current.connections
          .map(id => dots.get(id))
          .find(d => d && !visited.has(d.id)) as Dot | undefined;
      }

      if (chain.length > 0) {
        chains.push(chain);
      }
    }
  });

  return chains;
}

/**
 * Find the best position for a number label
 */
function findNumberPosition(
  dot: Dot,
  dots: Map<string, Dot>,
  lines: Line[],
  existingPlacements: NumberPlacement[],
  fontSize: number
): Point {
  const labelWidth = fontSize * 1.5; // Approximate width based on font size
  const labelHeight = fontSize;

  // Try positions around the dot (8 directions)
  const angles = [0, Math.PI/4, Math.PI/2, 3*Math.PI/4, Math.PI, -3*Math.PI/4, -Math.PI/2, -Math.PI/4];
  const baseDistance = dot.radius + NUMBER_PADDING + fontSize / 2;

  let bestPosition: Point = { x: dot.x + baseDistance, y: dot.y };
  let bestScore = -Infinity;

  for (const angle of angles) {
    for (let distMult = 1; distMult <= 2; distMult += 0.5) {
      const testDist = baseDistance * distMult;
      const testPos: Point = {
        x: dot.x + Math.cos(angle) * testDist,
        y: dot.y + Math.sin(angle) * testDist,
      };

      let score = 100; // Base score

      // Penalize collision with other dots
      dots.forEach(otherDot => {
        const dist = distance(testPos, otherDot);
        if (dist < otherDot.radius + labelWidth / 2) {
          score -= 50;
        } else if (dist < otherDot.radius + labelWidth) {
          score -= 20;
        }
      });

      // Penalize collision with lines
      lines.forEach(line => {
        const lineDist = pointToLineDistance(testPos, line.start, line.end);
        if (lineDist < labelHeight / 2) {
          score -= 40;
        } else if (lineDist < labelHeight) {
          score -= 15;
        }
      });

      // Penalize collision with existing number placements
      existingPlacements.forEach(placement => {
        const dist = distance(testPos, placement.position);
        const minDist = (labelWidth + placement.fontSize * 1.5) / 2;
        if (dist < minDist) {
          score -= 60;
        } else if (dist < minDist * 1.5) {
          score -= 25;
        }
      });

      // Prefer positions that are farther from the original dot (more visible)
      score += testDist * 0.5;

      // Prefer certain angles (top-right, top-left are generally clearer)
      if (angle === -Math.PI/4 || angle === -3*Math.PI/4) {
        score += 5;
      }

      if (score > bestScore) {
        bestScore = score;
        bestPosition = testPos;
      }
    }
  }

  return bestPosition;
}

/**
 * Calculate distance from a point to a line segment
 */
function pointToLineDistance(point: Point, lineStart: Point, lineEnd: Point): number {
  const A = point.x - lineStart.x;
  const B = point.y - lineStart.y;
  const C = lineEnd.x - lineStart.x;
  const D = lineEnd.y - lineStart.y;

  const dot = A * C + B * D;
  const lenSq = C * C + D * D;
  let param = -1;

  if (lenSq !== 0) {
    param = dot / lenSq;
  }

  let xx, yy;

  if (param < 0) {
    xx = lineStart.x;
    yy = lineStart.y;
  } else if (param > 1) {
    xx = lineEnd.x;
    yy = lineEnd.y;
  } else {
    xx = lineStart.x + param * C;
    yy = lineStart.y + param * D;
  }

  const dx = point.x - xx;
  const dy = point.y - yy;
  return Math.sqrt(dx * dx + dy * dy);
}

/**
 * Calculate appropriate font size based on local density
 */
function calculateFontSize(dot: Dot, dots: Map<string, Dot>): number {
  const density = calculateDensity(dot, dots, 40);

  if (density > 5) {
    return MIN_FONT_SIZE;
  } else if (density > 3) {
    return MIN_FONT_SIZE + 2;
  } else if (density > 1) {
    return DEFAULT_FONT_SIZE - 2;
  }

  return DEFAULT_FONT_SIZE;
}

/**
 * Number the dots in the puzzle
 */
export function numberDots(parsed: ParsedSVG): NumberPlacement[] {
  const placements: NumberPlacement[] = [];
  const chains = findChains(parsed.dots);

  let currentNumber = 1;

  // Sort chains so that high-density starting points come first
  chains.sort((a, b) => {
    const densityA = a.length > 0 ? calculateDensity(a[0], parsed.dots) : 0;
    const densityB = b.length > 0 ? calculateDensity(b[0], parsed.dots) : 0;
    return densityB - densityA; // Higher density first
  });

  chains.forEach(chain => {
    chain.forEach(dot => {
      const fontSize = calculateFontSize(dot, parsed.dots);
      const position = findNumberPosition(dot, parsed.dots, parsed.lines, placements, fontSize);

      placements.push({
        dotId: dot.id,
        number: currentNumber,
        position,
        fontSize,
      });

      dot.number = currentNumber;
      dot.numberPosition = position;
      dot.fontSize = fontSize;

      currentNumber++;
    });
  });

  // Handle disconnected dots
  parsed.dots.forEach(dot => {
    if (dot.number === undefined) {
      const fontSize = calculateFontSize(dot, parsed.dots);
      const position = findNumberPosition(dot, parsed.dots, parsed.lines, placements, fontSize);

      placements.push({
        dotId: dot.id,
        number: currentNumber,
        position,
        fontSize,
      });

      dot.number = currentNumber;
      currentNumber++;
    }
  });

  return placements;
}

/**
 * Generate SVG with numbers added
 */
export function generateNumberedSVG(parsed: ParsedSVG, placements: NumberPlacement[]): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(parsed.originalSVG, 'image/svg+xml');
  const svg = doc.querySelector('svg');

  if (!svg) {
    throw new Error('Invalid SVG');
  }

  // Add a group for numbers
  const numbersGroup = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
  numbersGroup.setAttribute('id', 'puzzle-numbers');
  numbersGroup.setAttribute('font-family', 'Arial, sans-serif');
  numbersGroup.setAttribute('fill', '#333');

  placements.forEach(placement => {
    const text = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', placement.position.x.toFixed(2));
    text.setAttribute('y', placement.position.y.toFixed(2));
    text.setAttribute('font-size', placement.fontSize.toString());
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'middle');
    text.setAttribute('data-dot-id', placement.dotId);
    text.textContent = placement.number.toString();

    numbersGroup.appendChild(text);
  });

  svg.appendChild(numbersGroup);

  // Serialize back to string
  const serializer = new XMLSerializer();
  return serializer.serializeToString(svg);
}

/**
 * Remove line elements from SVG (for final puzzle output)
 */
export function removeLines(svgString: string): string {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svg = doc.querySelector('svg');

  if (!svg) return svgString;

  // Remove line elements
  svg.querySelectorAll('line').forEach(el => el.remove());

  // Remove polyline elements
  svg.querySelectorAll('polyline').forEach(el => el.remove());

  // Remove path elements that look like lines (not stars or complex shapes)
  svg.querySelectorAll('path').forEach(path => {
    const d = path.getAttribute('d') || '';
    if (isLinePath(d) && !isStarPath(d)) {
      path.remove();
    }
  });

  const serializer = new XMLSerializer();
  return serializer.serializeToString(svg);
}

/**
 * Create a sample connect-the-dots SVG for testing
 */
export function createSampleSVG(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="#fff"/>

  <!-- A simple house shape made with dots and lines -->

  <!-- Dots (circles) -->
  <circle cx="150" cy="300" r="4" fill="#333" id="dot1"/>
  <circle cx="250" cy="300" r="4" fill="#333" id="dot2"/>
  <circle cx="250" cy="200" r="4" fill="#333" id="dot3"/>
  <circle cx="200" cy="150" r="4" fill="#333" id="dot4"/>
  <circle cx="150" cy="200" r="4" fill="#333" id="dot5"/>

  <!-- Star at the top (endpoint) -->
  <polygon points="200,100 205,115 220,115 208,125 213,140 200,130 187,140 192,125 180,115 195,115" fill="#FFD700" stroke="#333" id="star1"/>

  <!-- Lines connecting dots -->
  <line x1="150" y1="300" x2="250" y2="300" stroke="#999" stroke-width="1"/>
  <line x1="250" y1="300" x2="250" y2="200" stroke="#999" stroke-width="1"/>
  <line x1="250" y1="200" x2="200" y2="150" stroke="#999" stroke-width="1"/>
  <line x1="200" y1="150" x2="200" y2="100" stroke="#999" stroke-width="1"/>
  <line x1="200" y1="150" x2="150" y2="200" stroke="#999" stroke-width="1"/>
  <line x1="150" y1="200" x2="150" y2="300" stroke="#999" stroke-width="1"/>

  <!-- Another shape - a tree -->
  <circle cx="400" cy="350" r="4" fill="#333" id="dot6"/>
  <circle cx="400" cy="280" r="4" fill="#333" id="dot7"/>
  <circle cx="350" cy="250" r="4" fill="#333" id="dot8"/>
  <circle cx="450" cy="250" r="4" fill="#333" id="dot9"/>
  <circle cx="370" cy="200" r="4" fill="#333" id="dot10"/>
  <circle cx="430" cy="200" r="4" fill="#333" id="dot11"/>

  <!-- Star at tree top -->
  <polygon points="400,150 405,165 420,165 408,175 413,190 400,180 387,190 392,175 380,165 395,165" fill="#FFD700" stroke="#333" id="star2"/>

  <!-- Tree lines -->
  <line x1="400" y1="350" x2="400" y2="280" stroke="#999" stroke-width="1"/>
  <line x1="400" y1="280" x2="350" y2="250" stroke="#999" stroke-width="1"/>
  <line x1="400" y1="280" x2="450" y2="250" stroke="#999" stroke-width="1"/>
  <line x1="350" y1="250" x2="370" y2="200" stroke="#999" stroke-width="1"/>
  <line x1="450" y1="250" x2="430" y2="200" stroke="#999" stroke-width="1"/>
  <line x1="370" y1="200" x2="400" y2="150" stroke="#999" stroke-width="1"/>
  <line x1="430" y1="200" x2="400" y2="150" stroke="#999" stroke-width="1"/>
</svg>`;
}
