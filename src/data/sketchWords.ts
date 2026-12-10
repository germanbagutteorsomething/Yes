import type { SketchWordPack } from '../types/sketch';

export const SKETCH_PACK_LABELS: { id: SketchWordPack; label: string; description: string }[] = [
  { id: 'mixed', label: 'All Packs', description: 'Balanced mix of every category' },
  { id: 'classic', label: 'Classic', description: 'Everyday landmarks, scenes & actions' },
  { id: 'animals', label: 'Animals', description: 'Wildlife, pets & sea creatures' },
  { id: 'food', label: 'Food & Drink', description: 'Snacks, meals & sweet treats' },
  { id: 'sports', label: 'Sports & Games', description: 'Athletics, gear & stadium action' },
  { id: 'objects', label: 'Objects & Tech', description: 'Gadgets, tools & inventions' },
];

export const SKETCH_WORDS_BY_PACK: Record<Exclude<SketchWordPack, 'mixed'>, string[]> = {
  classic: [
    'lighthouse', 'rainbow', 'volcano', 'castle', 'pirate ship', 'waterfall',
    'treehouse', 'campfire', 'windmill', 'treasure map', 'submarine', 'hot air balloon',
    'astronaut', 'boomerang', 'tornado', 'compass', 'hourglass', 'parachute',
    'snowman', 'rollercoaster', 'telescope', 'anchor', 'island', 'bridge',
    'comet', 'pyramid', 'igloo', 'wizard hat', 'crown', 'lantern',
    'scarecrow', 'kite', 'mermaid', 'dragon', 'ghost', 'spaceship',
    'hammock', 'ferris wheel', 'sunset', 'lightning',
  ],
  animals: [
    'penguin', 'giraffe', 'octopus', 'flamingo', 'hedgehog', 'kangaroo',
    'chameleon', 'peacock', 'walrus', 'jellyfish', 'narwhal', 'platypus',
    'cheetah', 'koala', 'crocodile', 'butterfly', 'ladybug', 'seahorse',
    'dolphin', 'elephant', 'owl', 'racoon', 'toucan', 'lobster',
    'bee', 'scorpion', 'panda', 'turtle', 'rhino', 'llama',
    'hammerhead', 'beaver', 'camel', 'sloth', 'squirrel', 'dragonfly',
  ],
  food: [
    'pizza', 'croissant', 'pancakes', 'pineapple', 'watermelon', 'sushi',
    'ice cream', 'taco', 'donut', 'burger', 'spaghetti', 'avocado',
    'cupcake', 'pretzel', 'popcorn', 'strawberry', 'banana split', 'waffle',
    'lemonade', 'ramen', 'sandwich', 'milkshake', 'cheese', 'cherry pie',
    'cinnamon roll', 'gingerbread', 'french fries', 'grapes', 'hot dog', 'mushroom',
    'espresso', 'birthday cake', 'coconut', 'bagel', 'corn on the cob', 'chili pepper',
  ],
  sports: [
    'skateboard', 'basketball', 'soccer goal', 'tennis', 'surfboard', 'boxing glove',
    'bowling', 'archery', 'ski jump', 'bicycle', 'golf', 'baseball bat',
    'ice hockey', 'trophy', 'whistle', 'ping pong', 'gymnastics', 'kayak',
    'penalty kick', 'finish line', 'snorkel', 'volleyball', 'fencing', 'helmet',
    'billiards', 'chessboard', 'dartboard', 'weights', 'stopwatch', 'snowboard',
    'karate', 'marathon', 'stadium', 'goalkeeper',
  ],
  objects: [
    'saxophone', 'headphones', 'typewriter', 'microscope', 'umbrella', 'alarm clock',
    'camera', 'flashlight', 'backpack', 'sunglasses', 'guitar', 'scissors',
    'microphone', 'keyboard', 'magnet', 'keyhole', 'megaphone', 'suitcase',
    'binoculars', 'violin', 'robot', 'battery', 'paintbrush', 'envelope',
    'sewing machine', 'calculator', 'paper plane', 'wristwatch', 'vacuum', 'compass',
    'trophy cup', 'lamp', 'bookcase', 'padlock', 'drone', 'headphones',
  ],
};

export function getWordsForPack(pack: SketchWordPack): string[] {
  if (pack === 'mixed') {
    return Array.from(
      new Set([
        ...SKETCH_WORDS_BY_PACK.classic,
        ...SKETCH_WORDS_BY_PACK.animals,
        ...SKETCH_WORDS_BY_PACK.food,
        ...SKETCH_WORDS_BY_PACK.sports,
        ...SKETCH_WORDS_BY_PACK.objects,
      ])
    );
  }
  return SKETCH_WORDS_BY_PACK[pack];
}

export function pickThreeWordChoices(pack: SketchWordPack, recentlyUsed: string[] = []): string[] {
  const pool = getWordsForPack(pack);
  const recentSet = new Set(recentlyUsed.map((w) => w.toLowerCase()));
  let candidates = pool.filter((w) => !recentSet.has(w.toLowerCase()));
  if (candidates.length < 3) {
    candidates = [...pool];
  }
  const copy = [...candidates];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, 3);
}

export function normalizeSketchWord(word: string): string {
  return word.trim().toLowerCase().replace(/\s+/g, ' ');
}

export function buildWordBlankMask(word: string, revealedIndices: number[] = []): string {
  const revealed = new Set(revealedIndices);
  return word
    .split('')
    .map((ch, idx) => {
      if (ch === ' ') return '  ';
      if (ch === '-' || ch === "'") return ch;
      return revealed.has(idx) ? ch.toUpperCase() : '_';
    })
    .join(' ');
}

export function pickNextHintIndex(word: string, revealedIndices: number[]): number | null {
  const revealed = new Set(revealedIndices);
  const eligible: number[] = [];
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    if (ch !== ' ' && ch !== '-' && ch !== "'" && !revealed.has(i)) {
      eligible.push(i);
    }
  }
  if (eligible.length === 0) return null;
  return eligible[Math.floor(Math.random() * eligible.length)];
}

export async function hashSketchWord(roomId: string, word: string): Promise<string> {
  const normalized = `${roomId.toUpperCase()}:${normalizeSketchWord(word)}`;
  if (typeof crypto !== 'undefined' && crypto.subtle && typeof TextEncoder !== 'undefined') {
    const bytes = new TextEncoder().encode(normalized);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Deterministic fallback hash
  let h1 = 2166136261;
  let h2 = 33554467;
  for (let i = 0; i < normalized.length; i++) {
    const c = normalized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 16777619);
    h2 ^= c + i;
    h2 = Math.imul(h2, 16777619);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}
