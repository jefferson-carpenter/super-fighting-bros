// Five island worlds, ten levels each. One enemy type per world.
export const WORLDS = [
  { id: 1, name: 'Coral Isles', region: 'Pacific', enemyType: 'Shadow Pirate', bossName: 'Kraken Captain',
    islands: ['Tidepool Cay', 'Pearl Atoll', 'Reef Hollow', 'Driftwood Key', 'Conch Shoal', 'Lagoon Rock', 'Anemone Point', 'Sunken Palms', 'Barnacle Bay', 'Kraken Reef'],
    palette: { sky: '#7fd8ff', sea: '#1b8fb8', ground: '#f0d890' } },
  { id: 2, name: 'Ember Isles', region: 'volcanic', enemyType: 'Lava Golem', bossName: 'Magma Titan',
    islands: ['Cinder Cove', 'Ashfall Ridge', 'Obsidian Beach', 'Smoke Hollow', 'Sulfur Springs', 'Basalt Spire', 'Ember Crater', 'Pumice Point', 'Fumarole Flats', 'Magma Heart'],
    palette: { sky: '#6b2a2a', sea: '#3a1a1a', ground: '#4a3a38' } },
  { id: 3, name: 'Frost Isles', region: 'Arctic', enemyType: 'Ice Wolf', bossName: 'Frost Giant',
    islands: ['Floe Landing', 'Glacier Bay', 'Snowdrift Shelf', 'Icicle Strait', 'Whiteout Ridge', 'Polar Perch', 'Aurora Point', 'Frozen Fjord', 'Blizzard Rock', 'Giant\'s Throne'],
    palette: { sky: '#cfe9f7', sea: '#4f86b5', ground: '#eef6fb' } },
  { id: 4, name: 'Jungle Isles', region: 'Caribbean', enemyType: 'Vine Ninja', bossName: 'Idol of Ruin',
    islands: ['Parrot Landing', 'Mango Grove', 'Vine Canyon', 'Hidden Cenote', 'Orchid Ridge', 'Mudslide Marsh', 'Temple Steps', 'Canopy Walk', 'Serpent Falls', 'Ruined Idol'],
    palette: { sky: '#9be3a4', sea: '#1f8a8a', ground: '#4f8a3a' } },
  { id: 5, name: 'Storm Fortress', region: 'Atlantic', enemyType: 'Drone', bossName: 'Dark Overlord',
    islands: ['Gale Outpost', 'Thunder Dock', 'Rust Platform', 'Lightning Rod', 'Radar Deck', 'Cannon Ridge', 'Reactor Rim', 'Storm Bridge', 'Black Hangar', 'Overlord Spire'],
    palette: { sky: '#2a2f45', sea: '#161a2b', ground: '#5a5f78' } },
];
