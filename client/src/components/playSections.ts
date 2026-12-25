export const playSections = ['Actions', 'Checks & log', 'Effects', 'Gear', 'Story'] as const;
export type PlaySection = typeof playSections[number];
