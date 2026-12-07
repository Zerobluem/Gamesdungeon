import { normalizeTitle, titleSimilarity } from '../../../utils/title-normalizer.js';

export interface TitleMatchScore {
  score: number;
  method: 'normalized_title' | 'fuzzy_title';
  reason: string;
}

/**
 * Scores how likely a provider candidate is the same game as ours.
 * A different edition is deliberately treated as uncertain (review), never
 * auto-accepted, because editions can carry different prices.
 */
export function scoreTitleMatch(
  ourTitle: string,
  ourEditionTag: string | null,
  candidateTitle: string
): TitleMatchScore {
  const ours = normalizeTitle(ourTitle);
  const theirs = normalizeTitle(candidateTitle);

  if (!ours.baseNormalized || !theirs.baseNormalized) {
    return { score: 0, method: 'fuzzy_title', reason: 'empty normalized title' };
  }

  if (ours.baseNormalized === theirs.baseNormalized) {
    const ourEdition = ourEditionTag || ours.editionTag || '';
    const theirEdition = theirs.editionTag || '';
    if (ourEdition === theirEdition) {
      return { score: 0.99, method: 'normalized_title', reason: 'exact normalized title' };
    }
    return {
      score: 0.72,
      method: 'fuzzy_title',
      reason: `edition mismatch (${ourEdition || 'none'} vs ${theirEdition || 'none'})`,
    };
  }

  const similarity = titleSimilarity(ours.baseNormalized, theirs.baseNormalized);
  return {
    score: Number(similarity.toFixed(3)),
    method: 'fuzzy_title',
    reason: `title similarity ${similarity.toFixed(3)}`,
  };
}

export function isConfidentMatch(score: number, minConfidence: number): boolean {
  return score >= minConfidence;
}
