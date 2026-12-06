const EDITION_PATTERNS: Array<{ pattern: RegExp; tag: string }> = [
  { pattern: /\bgame of the year(?: edition)?\b/gi, tag: 'GOTY' },
  { pattern: /\bgoty(?: edition)?\b/gi, tag: 'GOTY' },
  { pattern: /\bdefinitive(?: edition)?\b/gi, tag: 'Definitive' },
  { pattern: /\bdeluxe(?: edition)?\b/gi, tag: 'Deluxe' },
  { pattern: /\bultimate(?: edition)?\b/gi, tag: 'Ultimate' },
  { pattern: /\bspecial(?: edition)?\b/gi, tag: 'Special' },
  { pattern: /\bcomplete(?: edition)?\b/gi, tag: 'Complete' },
  { pattern: /\bcollector'?s(?: edition)?\b/gi, tag: 'Collectors' },
  { pattern: /\bdirector'?s cut\b/gi, tag: 'DirectorsCut' },
  { pattern: /\bremastered\b/gi, tag: 'Remastered' },
  { pattern: /\bremake\b/gi, tag: 'Remake' },
  { pattern: /\bhd\b/gi, tag: 'HD' },
  { pattern: /\banniversary(?: edition)?\b/gi, tag: 'Anniversary' },
  { pattern: /\bsoundtrack\b|\bost\b/gi, tag: 'Soundtrack' },
  { pattern: /\bseason pass\b|\bdlc\b|\bexpansion\b/gi, tag: 'DLC' },
];

export interface NormalizedTitleResult {
  baseNormalized: string;
  fullNormalized: string;
  editionTag: string | null;
  yearTag: string | null;
}

export function normalizeTitle(rawTitle: string): NormalizedTitleResult {
  let working = rawTitle
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[™®©]/g, '')
    .replace(/&/g, ' and ')
    .trim();

  const yearMatch = working.match(/\((19\d{2}|20\d{2})\)/);
  const yearTag = yearMatch ? yearMatch[1] : null;
  if (yearMatch) {
    working = working.replace(yearMatch[0], ' ');
  }

  const foundTags: string[] = [];
  let baseWorking = working;
  for (const { pattern, tag } of EDITION_PATTERNS) {
    if (pattern.test(baseWorking)) {
      foundTags.push(tag);
      baseWorking = baseWorking.replace(pattern, ' ');
    }
  }

  // Convert common Roman numerals at end of titles (II -> 2, III -> 3, IV -> 4)
  const cleanTokens = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\bii\b/g, '2')
      .replace(/\biii\b/g, '3')
      .replace(/\biv\b/g, '4')
      .replace(/\bedition\b/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const baseNormalized = cleanTokens(baseWorking);
  const fullNormalized = cleanTokens(rawTitle);
  const editionParts = [...new Set(foundTags)];
  if (yearTag) editionParts.push(yearTag);

  return {
    baseNormalized: baseNormalized || fullNormalized,
    fullNormalized,
    editionTag: editionParts.length > 0 ? editionParts.join('+') : null,
    yearTag,
  };
}

export function titleSimilarity(a: string, b: string): number {
  const s1 = a.trim().toLowerCase();
  const s2 = b.trim().toLowerCase();
  if (!s1 || !s2) return 0;
  if (s1 === s2) return 1;

  const tokens1 = new Set(s1.split(/\s+/));
  const tokens2 = new Set(s2.split(/\s+/));
  const intersection = [...tokens1].filter((t) => tokens2.has(t)).length;
  const union = new Set([...tokens1, ...tokens2]).size;
  const jaccard = union === 0 ? 0 : intersection / union;

  // Levenshtein ratio
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const lev = 1 - dp[m][n] / Math.max(m, n);

  return Number((jaccard * 0.45 + lev * 0.55).toFixed(3));
}
