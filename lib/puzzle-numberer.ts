/**
 * Connect-the-Dots Puzzle Numbering Tool
 *
 * This utility parses SVG files containing dots (circles), stars (endpoints),
 * and line segments, then adds sequential numbers to create a connect-the-dots puzzle.
 *
 * Algorithm:
 * 1. Extract all dots and stars from the SVG
 * 2. Build paths using nearest-neighbor traversal from non-star to star endpoints
 * 3. Number all dots sequentially along each path
 * 4. Place numbers avoiding collisions with other elements
 */

export interface Point {
  x: number;
  y: number;
}

export interface Dot extends Point {
  id: string;
  isStar: boolean;
  radius: number;
  element: Element | null;
  number?: number;
  numberPosition?: Point;
  fontSize?: number;
}

export interface Line {
  id: string;
  start: Point;
  end: Point;
  element: Element | null;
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

const DEFAULT_FONT_SIZE = 12;
const MIN_FONT_SIZE = 7;
const NUMBER_PADDING = 3;

/**
 * Calculate distance between two points
 */
export function distance(p1: Point, p2: Point): number {
  return Math.sqrt(Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2));
}

/**
 * Check if element has star-like visual characteristics
 */
function isStarElement(element: Element): boolean {
  const tagName = element.tagName.toLowerCase();

  // Check for text elements containing star characters
  if (tagName === 'text' || tagName === 'tspan') {
    const content = element.textContent || '';
    if (/[★☆✦✧⭐✡✴✳❋✺✹✸✷✶✵]/u.test(content)) {
      return true;
    }
  }

  // Check for use elements referencing stars
  if (tagName === 'use') {
    const href = element.getAttribute('href') || element.getAttribute('xlink:href') || '';
    if (href.toLowerCase().includes('star')) {
      return true;
    }
  }

  // Check for polygon stars
  if (tagName === 'polygon') {
    const points = element.getAttribute('points') || '';
    return isStarPolygon(points);
  }

  // Check for path stars
  if (tagName === 'path') {
    const d = element.getAttribute('d') || '';
    return isStarPath(d);
  }

  // Check class or id for star indication
  const className = element.getAttribute('class') || '';
  const id = element.getAttribute('id') || '';
  if (className.toLowerCase().includes('star') || id.toLowerCase().includes('star')) {
    return true;
  }

  return false;
}

/**
 * Check if polygon points form a star shape
 */
function isStarPolygon(pointsStr: string): boolean {
  const coords = pointsStr.trim().split(/[\s,]+/).filter(s => s).map(Number);
  if (coords.length < 10) return false; // Need at least 5 points

  const numPoints = coords.length / 2;
  if (numPoints < 5) return false;

  // Calculate center
  let cx = 0, cy = 0;
  for (let i = 0; i < coords.length - 1; i += 2) {
    cx += coords[i];
    cy += coords[i + 1];
  }
  cx /= numPoints;
  cy /= numPoints;

  // Check for alternating distances from center (star pattern)
  const distances: number[] = [];
  for (let i = 0; i < coords.length - 1; i += 2) {
    distances.push(distance({ x: cx, y: cy }, { x: coords[i], y: coords[i + 1] }));
  }

  // Stars have alternating long/short distances
  let alternates = 0;
  for (let i = 1; i < distances.length; i++) {
    if ((distances[i] > distances[i - 1] * 1.2) || (distances[i] < distances[i - 1] * 0.8)) {
      alternates++;
    }
  }

  return alternates >= numPoints * 0.6;
}

/**
 * Check if a path is a star shape
 */
function isStarPath(d: string): boolean {
  // Count line commands
  const lineCommands = (d.match(/[Ll]/g) || []).length;
  const isClosed = /[Zz]/.test(d);

  // Stars typically have many line segments in a closed path
  return lineCommands >= 8 && isClosed;
}

/**
 * Get center point of an element
 */
function getElementCenter(element: Element): Point | null {
  const tagName = element.tagName.toLowerCase();

  if (tagName === 'circle') {
    return {
      x: parseFloat(element.getAttribute('cx') || '0'),
      y: parseFloat(element.getAttribute('cy') || '0'),
    };
  }

  if (tagName === 'ellipse') {
    return {
      x: parseFloat(element.getAttribute('cx') || '0'),
      y: parseFloat(element.getAttribute('cy') || '0'),
    };
  }

  if (tagName === 'rect') {
    const x = parseFloat(element.getAttribute('x') || '0');
    const y = parseFloat(element.getAttribute('y') || '0');
    const width = parseFloat(element.getAttribute('width') || '0');
    const height = parseFloat(element.getAttribute('height') || '0');
    return { x: x + width / 2, y: y + height / 2 };
  }

  if (tagName === 'text' || tagName === 'tspan') {
    const x = parseFloat(element.getAttribute('x') || '0');
    const y = parseFloat(element.getAttribute('y') || '0');
    return { x, y };
  }

  if (tagName === 'use') {
    const x = parseFloat(element.getAttribute('x') || '0');
    const y = parseFloat(element.getAttribute('y') || '0');
    return { x, y };
  }

  if (tagName === 'polygon') {
    const points = element.getAttribute('points') || '';
    const coords = points.trim().split(/[\s,]+/).filter(s => s).map(Number);
    if (coords.length < 2) return null;

    let cx = 0, cy = 0, count = 0;
    for (let i = 0; i < coords.length - 1; i += 2) {
      cx += coords[i];
      cy += coords[i + 1];
      count++;
    }
    return { x: cx / count, y: cy / count };
  }

  if (tagName === 'path') {
    const d = element.getAttribute('d') || '';
    return getPathCenter(d);
  }

  return null;
}

/**
 * Get center of a path from its d attribute
 */
function getPathCenter(d: string): Point | null {
  const numbers = d.match(/-?\d+\.?\d*/g);
  if (!numbers || numbers.length < 2) return null;

  const coords = numbers.map(Number);
  let sumX = 0, sumY = 0, count = 0;

  // Simple approach: average all coordinate pairs
  for (let i = 0; i < coords.length - 1; i += 2) {
    if (!isNaN(coords[i]) && !isNaN(coords[i + 1])) {
      sumX += coords[i];
      sumY += coords[i + 1];
      count++;
    }
  }

  return count > 0 ? { x: sumX / count, y: sumY / count } : null;
}

/**
 * Get element radius/size
 */
function getElementRadius(element: Element): number {
  const tagName = element.tagName.toLowerCase();

  if (tagName === 'circle') {
    return parseFloat(element.getAttribute('r') || '3');
  }

  if (tagName === 'ellipse') {
    const rx = parseFloat(element.getAttribute('rx') || '3');
    const ry = parseFloat(element.getAttribute('ry') || '3');
    return (rx + ry) / 2;
  }

  // Default small radius for other shapes
  return 3;
}

/**
 * Check if an element is a small dot (circle or small filled shape)
 */
function isDotElement(element: Element): boolean {
  const tagName = element.tagName.toLowerCase();

  // Circles are dots
  if (tagName === 'circle') {
    const r = parseFloat(element.getAttribute('r') || '0');
    return r > 0 && r < 20; // Small circles only
  }

  // Small ellipses
  if (tagName === 'ellipse') {
    const rx = parseFloat(element.getAttribute('rx') || '0');
    const ry = parseFloat(element.getAttribute('ry') || '0');
    return rx > 0 && rx < 20 && ry > 0 && ry < 20;
  }

  // Small filled paths (potential dots)
  if (tagName === 'path') {
    const fill = element.getAttribute('fill');
    const d = element.getAttribute('d') || '';
    // Very short paths that are filled could be dots
    if (fill && fill !== 'none' && d.length < 100) {
      return true;
    }
  }

  // Use elements could reference dot symbols
  if (tagName === 'use') {
    const href = element.getAttribute('href') || element.getAttribute('xlink:href') || '';
    if (href.toLowerCase().includes('dot') || href.toLowerCase().includes('point')) {
      return true;
    }
    // Generic use elements - check if they're small
    return true;
  }

  return false;
}

/**
 * Parse SVG string and extract dots and stars
 */
export function parseSVG(svgString: string): ParsedSVG {
  const parser = new DOMParser();
  const doc = parser.parseFromString(svgString, 'image/svg+xml');
  const svg = doc.querySelector('svg');

  if (!svg) {
    throw new Error('Invalid SVG: No SVG element found');
  }

  // Get dimensions
  const viewBox = svg.getAttribute('viewBox');
  let width = parseFloat(svg.getAttribute('width') || '800');
  let height = parseFloat(svg.getAttribute('height') || '600');

  if (viewBox) {
    const parts = viewBox.split(/[\s,]+/).map(Number);
    if (parts.length >= 4) {
      width = parts[2];
      height = parts[3];
    }
  }

  const dots = new Map<string, Dot>();
  const lines: Line[] = [];
  let dotIndex = 0;
  let starIndex = 0;

  // Find all potential dot and star elements
  const allElements = svg.querySelectorAll('*');

  allElements.forEach((element) => {
    const tagName = element.tagName.toLowerCase();

    // Skip structural/grouping elements
    if (['svg', 'g', 'defs', 'symbol', 'clippath', 'mask', 'pattern', 'lineargradient', 'radialgradient', 'stop', 'title', 'desc'].includes(tagName)) {
      return;
    }

    // Skip line elements (we'll extract them separately)
    if (['line', 'polyline'].includes(tagName)) {
      return;
    }

    // Check if it's a star first
    if (isStarElement(element)) {
      const center = getElementCenter(element);
      if (center) {
        const id = element.getAttribute('id') || `star-${starIndex++}`;
        dots.set(id, {
          id,
          x: center.x,
          y: center.y,
          radius: getElementRadius(element),
          isStar: true,
          element,
        });
      }
      return;
    }

    // Check if it's a dot
    if (isDotElement(element)) {
      const center = getElementCenter(element);
      if (center) {
        const id = element.getAttribute('id') || `dot-${dotIndex++}`;
        dots.set(id, {
          id,
          x: center.x,
          y: center.y,
          radius: getElementRadius(element),
          isStar: false,
          element,
        });
      }
    }
  });

  // Extract line elements for collision detection
  svg.querySelectorAll('line').forEach((line, index) => {
    lines.push({
      id: `line-${index}`,
      start: {
        x: parseFloat(line.getAttribute('x1') || '0'),
        y: parseFloat(line.getAttribute('y1') || '0'),
      },
      end: {
        x: parseFloat(line.getAttribute('x2') || '0'),
        y: parseFloat(line.getAttribute('y2') || '0'),
      },
      element: line,
    });
  });

  svg.querySelectorAll('polyline').forEach((polyline, index) => {
    const points = polyline.getAttribute('points') || '';
    const coords = points.trim().split(/[\s,]+/).filter(s => s).map(Number);

    for (let i = 0; i < coords.length - 3; i += 2) {
      lines.push({
        id: `polyline-${index}-${i}`,
        start: { x: coords[i], y: coords[i + 1] },
        end: { x: coords[i + 2], y: coords[i + 3] },
        element: polyline,
      });
    }
  });

  return {
    dots,
    lines,
    width,
    height,
    originalSVG: svgString,
  };
}

/**
 * Calculate local density around a point
 */
function calculateDensity(point: Point, allDots: Map<string, Dot>, radius = 50): number {
  let count = 0;
  allDots.forEach(dot => {
    if (distance(point, dot) <= radius) {
      count++;
    }
  });
  return count;
}

/**
 * Build paths through dots using nearest-neighbor, ending at stars
 */
function buildPaths(dots: Map<string, Dot>): Dot[][] {
  const paths: Dot[][] = [];
  const visited = new Set<string>();

  // Separate stars and regular dots
  const stars: Dot[] = [];
  const regularDots: Dot[] = [];

  dots.forEach(dot => {
    if (dot.isStar) {
      stars.push(dot);
    } else {
      regularDots.push(dot);
    }
  });

  // If no structure info, use nearest-neighbor starting from dots furthest from stars
  // Sort regular dots by distance to nearest star (furthest first)
  regularDots.sort((a, b) => {
    const distA = stars.length > 0 ? Math.min(...stars.map(s => distance(a, s))) : 0;
    const distB = stars.length > 0 ? Math.min(...stars.map(s => distance(b, s))) : 0;
    return distB - distA;
  });

  // Build paths using nearest-neighbor
  for (const startDot of regularDots) {
    if (visited.has(startDot.id)) continue;

    const path: Dot[] = [];
    let current: Dot | null = startDot;

    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      path.push(current);

      // If we hit a star, end the path
      if (current.isStar) break;

      // Find nearest unvisited dot or star
      let nearest: Dot | null = null;
      let nearestDist = Infinity;

      dots.forEach(dot => {
        if (!visited.has(dot.id)) {
          const dist = distance(current!, dot);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearest = dot;
          }
        }
      });

      // Only continue if the nearest is reasonably close
      // Use adaptive threshold based on average spacing
      const maxJump = 100; // Maximum distance to jump
      if (nearest && nearestDist < maxJump) {
        current = nearest;
      } else {
        current = null;
      }
    }

    if (path.length > 0) {
      paths.push(path);
    }
  }

  // Add any remaining unvisited dots (including stars)
  dots.forEach(dot => {
    if (!visited.has(dot.id)) {
      visited.add(dot.id);
      paths.push([dot]);
    }
  });

  return paths;
}

/**
 * Calculate appropriate font size based on local density
 */
function calculateFontSize(dot: Dot, allDots: Map<string, Dot>): number {
  const density = calculateDensity(dot, allDots, 30);

  if (density > 6) {
    return MIN_FONT_SIZE;
  } else if (density > 4) {
    return MIN_FONT_SIZE + 1;
  } else if (density > 2) {
    return MIN_FONT_SIZE + 2;
  }

  return DEFAULT_FONT_SIZE;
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
  let param = lenSq !== 0 ? dot / lenSq : -1;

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

  return distance(point, { x: xx, y: yy });
}

/**
 * Find the best position for a number label
 */
function findNumberPosition(
  dot: Dot,
  allDots: Map<string, Dot>,
  lines: Line[],
  existingPlacements: NumberPlacement[],
  fontSize: number
): Point {
  const labelWidth = fontSize * (dot.number && dot.number >= 100 ? 2.5 : dot.number && dot.number >= 10 ? 1.8 : 1.2);
  const labelHeight = fontSize;
  const baseDistance = dot.radius + NUMBER_PADDING + fontSize / 2;

  // Try 16 positions around the dot
  const angles: number[] = [];
  for (let i = 0; i < 16; i++) {
    angles.push((i * Math.PI * 2) / 16);
  }

  let bestPosition: Point = { x: dot.x + baseDistance, y: dot.y - baseDistance };
  let bestScore = -Infinity;

  for (const angle of angles) {
    for (let distMult = 1; distMult <= 2.5; distMult += 0.5) {
      const testDist = baseDistance * distMult;
      const testPos: Point = {
        x: dot.x + Math.cos(angle) * testDist,
        y: dot.y + Math.sin(angle) * testDist,
      };

      let score = 100;

      // Penalize collision with other dots
      allDots.forEach(otherDot => {
        if (otherDot.id === dot.id) return;
        const dist = distance(testPos, otherDot);
        if (dist < otherDot.radius + labelWidth / 2 + 2) {
          score -= 100;
        } else if (dist < otherDot.radius + labelWidth) {
          score -= 30;
        }
      });

      // Penalize collision with lines
      lines.forEach(line => {
        const lineDist = pointToLineDistance(testPos, line.start, line.end);
        if (lineDist < labelHeight / 2 + 2) {
          score -= 80;
        } else if (lineDist < labelHeight) {
          score -= 20;
        }
      });

      // Penalize collision with existing number placements
      existingPlacements.forEach(placement => {
        const dist = distance(testPos, placement.position);
        const minDist = (labelWidth + placement.fontSize * 1.5) / 2 + 2;
        if (dist < minDist) {
          score -= 120;
        } else if (dist < minDist * 1.5) {
          score -= 40;
        }
      });

      // Prefer top-right, top, top-left positions
      if (angle >= -Math.PI && angle <= 0) {
        score += 10;
      }

      // Slight preference for closer positions
      score -= distMult * 3;

      if (score > bestScore) {
        bestScore = score;
        bestPosition = testPos;
      }
    }
  }

  return bestPosition;
}

/**
 * Number all dots in the puzzle
 */
export function numberDots(parsed: ParsedSVG): NumberPlacement[] {
  const placements: NumberPlacement[] = [];

  if (parsed.dots.size === 0) {
    return placements;
  }

  // Build paths through the dots
  const paths = buildPaths(parsed.dots);

  // Sort paths: longer paths first, then by starting point density
  paths.sort((a, b) => {
    if (b.length !== a.length) {
      return b.length - a.length;
    }
    const densityA = a.length > 0 ? calculateDensity(a[0], parsed.dots) : 0;
    const densityB = b.length > 0 ? calculateDensity(b[0], parsed.dots) : 0;
    return densityB - densityA;
  });

  let currentNumber = 1;

  // Number dots along each path
  paths.forEach(path => {
    path.forEach(dot => {
      // Skip if already numbered (shouldn't happen, but safety check)
      if (dot.number !== undefined) return;

      const fontSize = calculateFontSize(dot, parsed.dots);

      // Temporarily assign number for position calculation
      dot.number = currentNumber;

      const position = findNumberPosition(
        dot,
        parsed.dots,
        parsed.lines,
        placements,
        fontSize
      );

      placements.push({
        dotId: dot.id,
        number: currentNumber,
        position,
        fontSize,
      });

      dot.numberPosition = position;
      dot.fontSize = fontSize;
      currentNumber++;
    });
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

  // Remove any existing puzzle-numbers group
  const existingNumbers = svg.querySelector('#puzzle-numbers');
  if (existingNumbers) {
    existingNumbers.remove();
  }

  // Add a group for numbers
  const numbersGroup = doc.createElementNS('http://www.w3.org/2000/svg', 'g');
  numbersGroup.setAttribute('id', 'puzzle-numbers');
  numbersGroup.setAttribute('font-family', 'Arial, Helvetica, sans-serif');
  numbersGroup.setAttribute('font-weight', 'bold');

  placements.forEach(placement => {
    const text = doc.createElementNS('http://www.w3.org/2000/svg', 'text');
    text.setAttribute('x', placement.position.x.toFixed(1));
    text.setAttribute('y', placement.position.y.toFixed(1));
    text.setAttribute('font-size', placement.fontSize.toFixed(1));
    text.setAttribute('text-anchor', 'middle');
    text.setAttribute('dominant-baseline', 'central');
    text.setAttribute('fill', '#000');
    text.setAttribute('data-dot-id', placement.dotId);
    text.textContent = placement.number.toString();

    numbersGroup.appendChild(text);
  });

  svg.appendChild(numbersGroup);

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

  const serializer = new XMLSerializer();
  return serializer.serializeToString(svg);
}

/**
 * Find connected chains based on explicit line connections
 */
export function findChains(dots: Map<string, Dot>): Dot[][] {
  return buildPaths(dots);
}

/**
 * Create a sample connect-the-dots SVG for testing
 */
export function createSampleSVG(): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">
  <rect width="600" height="400" fill="#fff"/>

  <!-- Simple house with dots and a star at top -->
  <circle cx="100" cy="300" r="4" fill="#333"/>
  <circle cx="200" cy="300" r="4" fill="#333"/>
  <circle cx="200" cy="200" r="4" fill="#333"/>
  <circle cx="150" cy="150" r="4" fill="#333"/>
  <circle cx="100" cy="200" r="4" fill="#333"/>

  <!-- Star at roof peak -->
  <text x="150" y="100" font-size="16" text-anchor="middle">★</text>

  <!-- Guide lines (will be removed in final) -->
  <line x1="100" y1="300" x2="200" y2="300" stroke="#ccc" stroke-width="1"/>
  <line x1="200" y1="300" x2="200" y2="200" stroke="#ccc" stroke-width="1"/>
  <line x1="200" y1="200" x2="150" y2="150" stroke="#ccc" stroke-width="1"/>
  <line x1="150" y1="150" x2="150" y2="100" stroke="#ccc" stroke-width="1"/>
  <line x1="150" y1="150" x2="100" y2="200" stroke="#ccc" stroke-width="1"/>
  <line x1="100" y1="200" x2="100" y2="300" stroke="#ccc" stroke-width="1"/>

  <!-- Second shape - simple triangle tree -->
  <circle cx="400" cy="320" r="4" fill="#333"/>
  <circle cx="400" cy="250" r="4" fill="#333"/>
  <circle cx="350" cy="200" r="4" fill="#333"/>
  <circle cx="450" cy="200" r="4" fill="#333"/>
  <text x="400" y="150" font-size="16" text-anchor="middle">★</text>

  <line x1="400" y1="320" x2="400" y2="250" stroke="#ccc" stroke-width="1"/>
  <line x1="400" y1="250" x2="350" y2="200" stroke="#ccc" stroke-width="1"/>
  <line x1="400" y1="250" x2="450" y2="200" stroke="#ccc" stroke-width="1"/>
  <line x1="350" y1="200" x2="400" y2="150" stroke="#ccc" stroke-width="1"/>
  <line x1="450" y1="200" x2="400" y2="150" stroke="#ccc" stroke-width="1"/>
</svg>`;
}
