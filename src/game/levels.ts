import { Brick, BrickPaletteKey, CANVAS_WIDTH, LevelDefinition } from './types';

export function getLevelBonus(levelNumber: number): number {
  return (Math.floor((levelNumber - 1) / 10) + 1) * 100;
}

const ARCHETYPE_NAMES = [
  'Başlangıç Duvarı',
  'Piramit Geçidi',
  'Patlayıcı Kale',
  'Çift Koridor',
  'Elmas Çekirdek',
  'Satranç Matrisi',
  'Kalkan Hattı',
  'Zikzak Kanyon',
  'Kristal Kemer',
  'Titanyum Zirve',
];

const HANDCRAFTED_FIRST_FIVE: Omit<LevelDefinition, 'levelBonus'>[] = [
  {
    number: 1,
    name: 'Başlangıç Duvarı',
    subtitle: '4 Sıra · Klasik Giriş',
    rows: 4,
    cols: 11,
    ballSpeed: 430,
    layout: ['11111111111', '22222222222', '333.333.333', '44444444444'],
  },
  {
    number: 2,
    name: 'Piramit Geçidi',
    subtitle: '5 Sıra · Zırhlı Kanatlar',
    rows: 5,
    cols: 11,
    ballSpeed: 445,
    layout: ['11111111111', '.222222222.', '..333E333..', '.A4444444A.', 'A.5555555.A'],
  },
  {
    number: 3,
    name: 'Patlayıcı Kale',
    subtitle: '6 Sıra · Zincirleme Çekirdek',
    rows: 6,
    cols: 11,
    ballSpeed: 460,
    layout: [
      'AA.11111.AA',
      '11.2E2E2.11',
      '22333333322',
      '33.4E4E4.33',
      'AA5555555AA',
      '.444.A.444.',
    ],
  },
  {
    number: 4,
    name: 'Çift Koridor',
    subtitle: '7 Sıra · Çelik Savunma',
    rows: 7,
    cols: 11,
    ballSpeed: 475,
    layout: [
      '111.SSS.111',
      '2E2.444.2E2',
      '333.5E5.333',
      'AAA.222.AAA',
      '444.3E3.444',
      '5E5.444.5E5',
      'AA..111..AA',
    ],
  },
  {
    number: 5,
    name: 'Elmas Çekirdek',
    subtitle: '8 Sıra · Zirve Mozaik',
    rows: 8,
    cols: 11,
    ballSpeed: 490,
    layout: [
      '....1S1....',
      '...22E22...',
      '..33A4A33..',
      '.44E555E44.',
      '55S11E11S55',
      '.AA22222AA.',
      '..33E4E33..',
      '...55S55...',
    ],
  },
];

function generateLevelLayout(levelNumber: number, rows: number, cols: number): string[] {
  const tier = Math.floor((levelNumber - 1) / 10); // 0..9
  const patternType = (levelNumber - 1) % 10;
  const centerCol = Math.floor(cols / 2);
  const centerRow = (rows - 1) / 2;
  const layout: string[] = [];

  for (let r = 0; r < rows; r++) {
    let rowStr = '';
    for (let c = 0; c < cols; c++) {
      const distX = Math.abs(c - centerCol);
      const distY = Math.abs(r - centerRow);
      let present = true;

      switch (patternType) {
        case 0: // Duvar + küçük geçitler
          present = !(r === rows - 1 && distX === 2);
          break;
        case 1: // Piramit
          present = distX <= Math.min(centerCol, r + 1 + Math.floor(rows / 3));
          break;
        case 2: // Kale (sütunlu boşluklar)
          present = !(distX === 3 && r > 0 && r < rows - 1);
          break;
        case 3: // Çift koridor
          present = distX !== 2 || r === 0;
          break;
        case 4: // Elmas
          present = distX + distY <= Math.max(centerCol, Math.ceil(rows * 0.72));
          break;
        case 5: // Satranç
          present = (r + c + levelNumber) % 2 === 0 || r === 0;
          break;
        case 6: // Kalkan / Ters Piramit
          present = distX >= Math.max(0, r - (rows - 3)) || r < 2;
          break;
        case 7: // Zikzak
          present = (r + distX) % 3 !== 2;
          break;
        case 8: // Kemer
          present = !(distX <= 1 && r >= rows - 2);
          break;
        case 9: // Yoğun Çekirdek
        default:
          present = !(r === Math.floor(centerRow) && distX === 4);
          break;
      }

      if (!present) {
        rowStr += '.';
        continue;
      }

      // Determine brick material based on tier and symmetrical position
      const hash = (levelNumber * 17 + r * 31 + distX * 13) % 100;
      const explosiveThreshold = Math.min(16, 5 + tier);
      const superArmorThreshold = explosiveThreshold + Math.min(24, tier * 3);
      const armorThreshold = superArmorThreshold + Math.min(28, 6 + tier * 2);

      if (hash < explosiveThreshold && (r > 0 || rows <= 4)) {
        rowStr += 'E';
      } else if (tier >= 1 && hash < superArmorThreshold && (r === 0 || r === rows - 1 || distX === 0)) {
        rowStr += 'S';
      } else if (hash < armorThreshold && (r === rows - 1 || distX === centerCol || (r + distX) % 4 === 0)) {
        rowStr += 'A';
      } else {
        const colorIdx = ((r + Math.floor(levelNumber / 2)) % 5) + 1;
        rowStr += String(colorIdx);
      }
    }

    // Guarantee row isn't accidentally completely empty
    if (rowStr.replace(/\./g, '').length === 0) {
      rowStr = '11111111111'.slice(0, cols);
    }
    layout.push(rowStr);
  }

  return layout;
}

function createAllLevels(): LevelDefinition[] {
  const levels: LevelDefinition[] = [];

  for (let num = 1; num <= 100; num++) {
    const levelBonus = getLevelBonus(num);

    if (num <= HANDCRAFTED_FIRST_FIVE.length) {
      const base = HANDCRAFTED_FIRST_FIVE[num - 1];
      levels.push({ ...base, levelBonus });
      continue;
    }

    // Vary row count between 4 and 8 continuously across levels
    const rowCycle = [4, 5, 6, 7, 8, 5, 7, 6, 8, 5];
    const rows = rowCycle[(num - 1) % rowCycle.length];
    const cols = 11;
    const archetypeName = ARCHETYPE_NAMES[(num - 1) % ARCHETYPE_NAMES.length];
    const ballSpeed = Math.min(650, Math.round(430 + (num - 1) * 2.2));

    levels.push({
      number: num,
      name: `${archetypeName} ${num}`,
      subtitle: `${rows} Sıra · +${levelBonus} Bölüm Bonusu`,
      rows,
      cols,
      ballSpeed,
      levelBonus,
      layout: generateLevelLayout(num, rows, cols),
    });
  }

  return levels;
}

export const LEVELS: LevelDefinition[] = createAllLevels();

const STANDARD_PALETTE: Record<string, { color: string; highlight: string }> = {
  '1': { color: '#EF4444', highlight: '#FCA5A5' },
  '2': { color: '#F59E0B', highlight: '#FCD34D' },
  '3': { color: '#10B981', highlight: '#6EE7B7' },
  '4': { color: '#38BDF8', highlight: '#BAE6FD' },
  '5': { color: '#6366F1', highlight: '#A5B4FC' },
};

export function buildLevelBricks(level: LevelDefinition): Brick[] {
  const bricks: Brick[] = [];
  const horizontalMargin = 48;
  const topOffset = 64;
  const gapX = 6;
  const gapY = 7;

  const usableWidth = CANVAS_WIDTH - horizontalMargin * 2;
  const brickWidth = (usableWidth - gapX * (level.cols - 1)) / level.cols;
  const brickHeight = level.rows >= 7 ? 22 : 26;

  let nextId = 1;

  for (let r = 0; r < level.layout.length; r++) {
    const rowPattern = level.layout[r];
    for (let c = 0; c < level.cols; c++) {
      const code = rowPattern[c] ?? '.';
      if (code === '.') continue;

      const x = horizontalMargin + c * (brickWidth + gapX);
      const y = topOffset + r * (brickHeight + gapY);

      if (code === 'A') {
        bricks.push({
          id: nextId++,
          row: r,
          col: c,
          x,
          y,
          width: brickWidth,
          height: brickHeight,
          type: 'armored',
          paletteKey: 'A',
          hp: 2,
          maxHp: 2,
          color: '#64748B',
          highlightColor: '#CBD5E1',
          hitFlash: 0,
        });
      } else if (code === 'S') {
        bricks.push({
          id: nextId++,
          row: r,
          col: c,
          x,
          y,
          width: brickWidth,
          height: brickHeight,
          type: 'armored',
          paletteKey: 'S',
          hp: 3,
          maxHp: 3,
          color: '#475569',
          highlightColor: '#E2E8F0',
          hitFlash: 0,
        });
      } else if (code === 'E') {
        bricks.push({
          id: nextId++,
          row: r,
          col: c,
          x,
          y,
          width: brickWidth,
          height: brickHeight,
          type: 'explosive',
          paletteKey: 'E',
          hp: 1,
          maxHp: 1,
          color: '#DC2626',
          highlightColor: '#FDE047',
          hitFlash: 0,
        });
      } else {
        const key = (['1', '2', '3', '4', '5'].includes(code) ? code : '1') as BrickPaletteKey;
        const swatch = STANDARD_PALETTE[key] ?? STANDARD_PALETTE['1'];
        bricks.push({
          id: nextId++,
          row: r,
          col: c,
          x,
          y,
          width: brickWidth,
          height: brickHeight,
          type: 'standard',
          paletteKey: key,
          hp: 1,
          maxHp: 1,
          color: swatch.color,
          highlightColor: swatch.highlight,
          hitFlash: 0,
        });
      }
    }
  }

  return bricks;
}
