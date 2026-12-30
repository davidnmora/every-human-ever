/**
 * "Y-chromosomal Adam", in whom all lines of fathers meet. He lived before our simulated people begin, so this is all
 * there is of him. Studies differ a lot: the range is what pictures show as a band (190,000 to 307,000 years ago), and the dot is
 * the estimate of Karmin 2015.
 */
export const ADAM_BORN = { from: -305_000, to: -188_000, dot: -252_000 };
/** Where the simulated paternal lines end, on the hexagon map. Nobody knows where he lived. A test compares it with fathers.bin. */
export const ADAM_SPOT: [number, number] = [-25.98, -9];

/**
 * Our people begin 150,000 BC, and a few paternal lines have not met by then. Where they go on is a sketch, with dates from
 * today's Y chromosomes: A1a parted from the others about 159,000 years ago and A0 about 190,000 (Poznik 2016), and
 * A00, the last, meets them in Adam.
 */
export const DEEP_SPLITS = [-157_000, -188_000];
