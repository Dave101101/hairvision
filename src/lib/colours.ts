export interface HairColour {
  id: string;
  name: string;
  hex: string;
  swatch: string; // CSS background for the swatch
}

export const HAIR_COLOURS: HairColour[] = [
  { id: 'natural-black', name: 'Natural black', hex: '#1b1512', swatch: 'linear-gradient(135deg,#3a2e28,#0e0a08)' },
  { id: 'brown', name: 'Chocolate brown', hex: '#5a3a24', swatch: 'linear-gradient(135deg,#8a5d3b,#3b2416)' },
  { id: 'blonde', name: 'Honey blonde', hex: '#d6a85c', swatch: 'linear-gradient(135deg,#f2d08b,#b98634)' },
  { id: 'burgundy', name: 'Burgundy', hex: '#6d1a2e', swatch: 'linear-gradient(135deg,#9c2945,#4a0f1e)' },
  { id: 'red', name: 'Ginger red', hex: '#b5431f', swatch: 'linear-gradient(135deg,#e0663a,#8a2c12)' },
  { id: 'grey', name: 'Salt & pepper grey', hex: '#8d8b88', swatch: 'linear-gradient(135deg,#bdbab6,#5a5856)' },
  { id: 'silver', name: 'Silver', hex: '#c9ccd1', swatch: 'linear-gradient(135deg,#eef0f3,#9ba0a8)' },
  { id: 'platinum', name: 'Platinum blonde', hex: '#ece3cf', swatch: 'linear-gradient(135deg,#fffaf0,#d8ccb2)' },
  { id: 'copper', name: 'Copper', hex: '#b8642e', swatch: 'linear-gradient(135deg,#e08a4c,#8c4519)' },
];
