/**
 * The classic 28×31 Pac-Man maze as data, plus tile helpers.
 *
 * Characters: '#' wall · '.' dot · 'o' power pellet · ' ' walkable empty ·
 * '=' ghost-pen door (scripted ghost paths only, never tile-walkable) ·
 * 'X' void (outside the maze on short rows, blocked).
 *
 * Layout invariants (equal row lengths, 240 dots + 4 pellets, mirror
 * symmetry, every dot reachable) are enforced by tests/pac-man-logic.test.ts.
 */

export const COLS = 28;
export const ROWS = 31;

export const WALL = '#';
export const DOT = '.';
export const PELLET = 'o';
export const EMPTY = ' ';
export const DOOR = '=';
export const VOID = 'X';

// prettier-ignore
export const LAYOUT: readonly string[] = [
  '############################', // 0
  '#............##............#', // 1
  '#.####.#####.##.#####.####.#', // 2
  '#o####.#####.##.#####.####o#', // 3
  '#.####.#####.##.#####.####.#', // 4
  '#..........................#', // 5
  '#.####.##.########.##.####.#', // 6
  '#.####.##.########.##.####.#', // 7
  '#......##....##....##......#', // 8
  '######.##### ## #####.######', // 9
  'XXXXX#.##### ## #####.#XXXXX', // 10
  'XXXXX#.##          ##.#XXXXX', // 11
  'XXXXX#.## ###==### ##.#XXXXX', // 12  ← pen door at cols 13–14
  '######.## #      # ##.######', // 13
  '      .   #      #   .      ', // 14  ← tunnel row (wraps left↔right)
  '######.## #      # ##.######', // 15
  'XXXXX#.## ######## ##.#XXXXX', // 16
  'XXXXX#.##          ##.#XXXXX', // 17
  'XXXXX#.## ######## ##.#XXXXX', // 18
  '######.## ######## ##.######', // 19
  '#............##............#', // 20
  '#.####.#####.##.#####.####.#', // 21
  '#.####.#####.##.#####.####.#', // 22
  '#o..##.......  .......##..o#', // 23  ← Pac-Man spawn at col 13
  '###.##.##.########.##.##.###', // 24
  '###.##.##.########.##.##.###', // 25
  '#......##....##....##......#', // 26
  '#.##########.##.##########.#', // 27
  '#.##########.##.##########.#', // 28
  '#..........................#', // 29
  '############################', // 30
];

export const PACMAN_SPAWN = { col: 13, row: 23 } as const;
/** Blinky starts outside the pen, just above the door. */
export const BLINKY_SPAWN = { col: 13, row: 11 } as const;
/** Tile above the pen door — eaten ghosts' eyes navigate here. */
export const DOOR_ENTRY = { col: 13, row: 11 } as const;
/** The pen's interior row (also the tunnel row — pen walls separate them). */
export const PEN_ROW = 14;
/** Column the scripted pen exit/enter paths travel through (under the door). */
export const PEN_DOOR_COL = 13;
/** Resting x-position (column) inside the pen, per ghost. */
export const PEN_HOME_COL = { blinky: 13, pinky: 13, inky: 11, clyde: 15 } as const;
export const TUNNEL_ROW = 14;
/** Tunnel legs (ghosts slow down here): row 14, outside the central block. */
export function isTunnel(col: number, row: number): boolean {
  return row === TUNNEL_ROW && (col <= 5 || col >= 22);
}

export function wrapCol(col: number): number {
  return ((col % COLS) + COLS) % COLS;
}

export function tileChar(col: number, row: number): string {
  if (row < 0 || row >= ROWS) return VOID;
  return LAYOUT[row][wrapCol(col)];
}

export function tileIndex(col: number, row: number): number {
  return row * COLS + col;
}

/** Doors are walkable only via scripted pen paths, never for tile-walkers. */
export function isWalkable(col: number, row: number): boolean {
  const ch = tileChar(col, row);
  return ch === DOT || ch === PELLET || ch === EMPTY;
}

/** Tile indices of every dot and power pellet in the layout. */
export function collectDots(): { dots: Set<number>; pellets: Set<number> } {
  const dots = new Set<number>();
  const pellets = new Set<number>();
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const ch = LAYOUT[r][c];
      if (ch === DOT) dots.add(tileIndex(c, r));
      else if (ch === PELLET) pellets.add(tileIndex(c, r));
    }
  }
  return { dots, pellets };
}
