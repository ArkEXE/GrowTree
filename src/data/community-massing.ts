export const communityRoutes = {
  'Science Station': {
    buy: ['Toxic Waste Barrel', 'Military Radio'],
    note: 'Players report buying both immediate ingredients to skip the intermediate grows and breaks. Compare both seed asks before committing.',
    source: 'https://www.reddit.com/r/growtopia/comments/1xi5gmy/science_station_mass_production/',
  },
  'Display Block': {
    buy: [
      'Blueberry',
      'Bricks',
      'Red Block',
      'Dungeon Door',
      'Death Spikes',
      'Bathtub',
      'Painting: Dink Duck',
      'Olde Timey Radio',
      'Glass Block',
    ],
    note: 'One player bought these inputs and spliced both main branches, including Steel Block and Display Box. Buying Steel Block seeds is another shortcut if breaking that branch takes too long.',
    source: 'https://www.reddit.com/r/growtopia/comments/1ogcp44/',
  },
  'Surg-E': {
    buy: ['Outie Block', 'Evil Bricks', 'Wooden Chair'],
    note: 'A player bought Outie Block and Evil Bricks to make Puzzle Brick, skipping the Pastel Aqua branch. They bought chair seeds and spliced the Hospital Bed branch.',
    source:
      'https://www.reddit.com/r/growtopia/comments/1x9trul/can_i_start_buy_n_selling_w_my_capital_10dl/',
  },
} satisfies Record<string, { buy: string[]; note: string; source: string }>;
