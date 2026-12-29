import type { Id } from '../../model/people.ts';

/**
 * The people of the story: simulated like all others, and picked because their maternal lines take the ways that history
 * says are the most common ones where they live. They always have a line in lines.bin. If the data or HISTORY changes,
 * others have to be picked (story.test.ts notices).
 */

/** A woman in India. Her line stays there for tens of thousands of years. */
export const PRIYANKA: Id = { c: 12, k: 204, i: 34_594_981 };
/** A woman in Peru. Hers stays in the Americas until the first people there, and then leads to Siberia. */
export const ROSA: Id = { c: 33, k: 202, i: 3_491_584 };
/** A man in Brazil. His mother's line crosses the Atlantic at the time of the slave trade. */
export const JOAO: Id = { c: 35, k: 202, i: 18_537_173 };

export const STORY_PEOPLE: Id[] = [PRIYANKA, ROSA, JOAO];
