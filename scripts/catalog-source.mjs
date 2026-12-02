// Single source of truth for the seed hairstyle catalogue.
// `npm run seed:sql` turns this into:
//   - supabase/migrations/20261202000200_seed_catalog.sql  (the database seed)
//   - src/data/catalog.json                               (offline fallback for browsing)
// After seeding, the database is authoritative: admins add/edit styles in the admin dashboard.
//
// Row format: [name, length, texture, maintenance, tags, suitsFaceShapes, description, region?]
// length: short | medium | long | very_long
// texture: straight | wavy | curly | coily | any
// maintenance: low | medium | high
// face shapes: oval round square rectangle heart diamond triangle

const ALL = ['oval', 'round', 'square', 'rectangle', 'heart', 'diamond', 'triangle'];

export const categories = [
  // ── Men ──
  { slug: 'fades', name: 'Fades', catalog: 'men', description: 'Clean gradients from skin to length — the backbone of modern barbering.' },
  { slug: 'tapers', name: 'Tapers', catalog: 'men', description: 'Subtle, gradual reductions around the ears and neckline.' },
  { slug: 'classic-cuts', name: 'Classic Cuts', catalog: 'men', description: 'Timeless shapes every barber knows by name.' },
  { slug: 'textured', name: 'Textured', catalog: 'men', description: 'Waves, twists and curls that celebrate natural texture.' },
  { slug: 'mens-braids', name: 'Braids & Twists', catalog: 'men', description: 'Cornrows, stitch braids and twists, styled for men.' },
  { slug: 'african-barbering', name: 'Nigerian & African Barbering', catalog: 'men', description: 'Cuts made famous in Lagos, Accra, Nairobi and Johannesburg barbershops.' },
  // ── Women ──
  { slug: 'braids', name: 'Braids', catalog: 'women', description: 'Protective braided styles — from Ghana weaving to knotless.' },
  { slug: 'twists', name: 'Twists & Faux Locs', catalog: 'women', description: 'Rope-like twists and locs with movement and volume.' },
  { slug: 'wigs', name: 'Wigs & Installs', catalog: 'women', description: 'Bone straight, body wave and frontal looks.' },
  { slug: 'natural', name: 'Natural Hair', catalog: 'women', description: 'Afros, coils and twist-outs that celebrate 4A–4C hair.' },
  { slug: 'nigerian-traditional', name: 'Nigerian Traditional', catalog: 'women', description: 'Threading, Shuku, Koroba and heritage styles from across Nigeria.' },
  { slug: 'short-cuts', name: 'Short Cuts', catalog: 'women', description: 'Bold, low-maintenance short styles and pixies.' },
  { slug: 'updos', name: 'Updos & Occasion', catalog: 'women', description: 'Buns, ponytails and bridal styles for owambe and beyond.' },
  // ── Unisex ──
  { slug: 'locs', name: 'Locs', catalog: 'unisex', description: 'Starter to long locs, barrel twists and loc styles for everyone.' },
];

const s = (category, catalog, rows) => rows.map(([name, length, texture, maintenance, tags, faces, description, region]) => ({
  name, category, catalog, length, texture, maintenance, tags, suits: faces, description, region: region ?? null,
}));

export const styles = [
  ...s('fades', 'men', [
    ['Low Fade', 'short', 'any', 'medium', ['fade', 'clean', 'office'], ['oval', 'round', 'heart', 'diamond'], 'Gradient that starts just above the ears, keeping more weight on the sides for a subtle, professional finish.'],
    ['Mid Fade', 'short', 'any', 'medium', ['fade', 'versatile'], ALL, 'Fade starting at the temple line — the most versatile fade, balancing contrast and weight.'],
    ['High Fade', 'short', 'any', 'medium', ['fade', 'bold', 'contrast'], ['oval', 'round', 'square'], 'Gradient that starts high near the crown line for strong contrast against the top.'],
    ['Skin Fade', 'short', 'any', 'high', ['fade', 'bald fade', 'sharp'], ['oval', 'square', 'round'], 'Fades all the way down to bare skin for the cleanest, sharpest transition.'],
    ['Drop Fade', 'short', 'any', 'medium', ['fade', 'curved'], ['oval', 'round', 'diamond'], 'Fade line that drops behind the ear, following the natural curve of the head.'],
    ['Burst Fade', 'short', 'coily', 'medium', ['fade', 'mohawk', 'curved'], ['oval', 'round', 'heart'], 'Semi-circular fade that bursts around the ear, leaving length at the back and top.'],
    ['Temple Fade', 'short', 'any', 'medium', ['fade', 'temp fade', 'shape-up'], ['oval', 'square', 'rectangle'], 'Fade concentrated at the temples and sideburns with a crisp shape-up.'],
    ['Fade With Hard Part', 'short', 'any', 'high', ['fade', 'part', 'design'], ['oval', 'round', 'square'], 'Mid fade with a razor-cut part line for a defined, styled look.'],
  ]),
  ...s('tapers', 'men', [
    ['Low Taper', 'short', 'any', 'low', ['taper', 'subtle', 'office'], ALL, 'Gentle reduction at the sideburns and nape only — tidy and understated.'],
    ['Mid Taper', 'short', 'any', 'low', ['taper', 'balanced'], ALL, 'Taper that rises to mid-head for a clean outline with natural fullness on top.'],
    ['High Taper', 'short', 'any', 'medium', ['taper', 'sharp'], ['oval', 'round', 'square'], 'Taper climbing high on the sides, emphasising the top.'],
    ['Afro Taper', 'medium', 'coily', 'medium', ['taper', 'afro', 'natural'], ['oval', 'rectangle', 'diamond', 'heart'], 'Rounded, picked-out afro on top with a tapered neckline and temples.'],
    ['Curly Taper', 'medium', 'curly', 'medium', ['taper', 'curls'], ['oval', 'square', 'rectangle', 'heart'], 'Defined curls on top with a soft taper around the edges.'],
    ['Taper With Beard Blend', 'short', 'any', 'medium', ['taper', 'beard'], ['round', 'oval', 'triangle'], 'Taper that flows seamlessly into a groomed beard.'],
  ]),
  ...s('classic-cuts', 'men', [
    ['Low Cut', 'short', 'coily', 'low', ['low cut', 'naija', 'clean'], ALL, 'Evenly cut, very short all over — the default fresh cut in barbershops across Nigeria.', 'Nigeria'],
    ['Caesar Cut', 'short', 'any', 'low', ['caesar', 'fringe'], ['oval', 'rectangle', 'diamond', 'square'], 'Short, even length with a straight, short fringe brushed forward.'],
    ['Crew Cut', 'short', 'straight', 'low', ['crew', 'military'], ['oval', 'square', 'diamond'], 'Short tapered sides with slightly longer top — clean and classic.'],
    ['Flat Top', 'short', 'coily', 'high', ['flat top', 'retro', '90s'], ['oval', 'round', 'diamond'], 'Hair cut flat and level across the top with tight sides — a sculpted retro look.'],
    ['High-Top Fade', 'medium', 'coily', 'high', ['high top', 'retro', '90s', 'fade'], ['oval', 'round'], 'Tall, squared-off top over a fade — an iconic 80s/90s silhouette.'],
    ['Buzz Cut', 'short', 'any', 'low', ['buzz', 'minimal'], ['oval', 'square', 'diamond'], 'One-guard clipper cut all over for an effortless, bold minimal look.'],
    ['Bald / Clean Shave', 'short', 'any', 'medium', ['bald', 'shaved', 'minimal'], ['oval', 'square', 'diamond'], 'Fully shaved head with a smooth finish.'],
    ['Ivy League', 'short', 'straight', 'medium', ['ivy league', 'side part'], ['oval', 'square', 'rectangle'], 'Longer crew cut with enough length on top for a neat side part.'],
  ]),
  ...s('textured', 'men', [
    ['360 Waves', 'short', 'coily', 'high', ['waves', '360', 'brush'], ALL, 'Short hair brushed and durag-trained into rippling 360° wave patterns.'],
    ['Sponge Twists', 'short', 'coily', 'low', ['twists', 'sponge', 'natural'], ['oval', 'round', 'heart', 'diamond'], 'Small coiled twists created with a twist sponge on short-to-medium natural hair.'],
    ['Curly Afro', 'medium', 'curly', 'medium', ['afro', 'curls', 'volume'], ['oval', 'rectangle', 'heart', 'diamond'], 'Rounded afro with defined, springy curls.'],
    ['Textured Crop', 'short', 'wavy', 'low', ['crop', 'fringe', 'texture'], ['oval', 'round', 'square', 'diamond'], 'Choppy, textured top with a short fringe over faded sides.'],
    ['Short Afro', 'short', 'coily', 'low', ['afro', 'natural'], ['oval', 'rectangle', 'heart', 'diamond'], 'Even, rounded short afro shaped with a pick and edge-up.'],
    ['Freeform Twists', 'medium', 'coily', 'low', ['twists', 'freeform'], ['oval', 'round', 'heart'], 'Loose, organic twists left to form naturally on top.'],
    ['Curly Top Mohawk', 'medium', 'curly', 'medium', ['mohawk', 'curls'], ['oval', 'round', 'square'], 'Curls concentrated through the centre with shaved or faded sides.'],
  ]),
  ...s('mens-braids', 'men', [
    ['Straight-Back Cornrows', 'medium', 'coily', 'medium', ['cornrows', 'all back', 'protective'], ['oval', 'diamond', 'heart'], 'Neat cornrows running straight from the hairline to the nape.'],
    ['Stitch Braids (Men)', 'medium', 'coily', 'medium', ['stitch', 'cornrows'], ['oval', 'diamond', 'square'], 'Cornrows with crisp horizontal "stitch" sections for a sharp, graphic finish.'],
    ['Two-Strand Twists', 'medium', 'coily', 'low', ['twists', 'natural', 'protective'], ALL, 'Hair split in two and twisted from root to tip — easy and protective.'],
    ['Short Box Braids (Men)', 'medium', 'coily', 'medium', ['box braids', 'short'], ['oval', 'round', 'diamond'], 'Short individual box braids, often paired with a taper.'],
    ['Zig-Zag Cornrows', 'medium', 'coily', 'high', ['cornrows', 'design', 'zigzag'], ['oval', 'square'], 'Cornrows braided in zig-zag patterns for a bold, artistic statement.'],
    ['Braids With Fade', 'medium', 'coily', 'medium', ['braids', 'fade'], ['oval', 'round', 'square'], 'Cornrows or plaits on top paired with a clean skin or mid fade.'],
  ]),
  ...s('african-barbering', 'men', [
    ['Gentle Man Cut', 'short', 'coily', 'low', ['naija', 'low cut', 'shape-up'], ALL, 'Classic Nigerian low cut with a precise shape-up and lined beard — clean and corporate.', 'Nigeria'],
    ['Punk / Mohawk Fade', 'short', 'coily', 'medium', ['punk', 'mohawk', 'naija'], ['oval', 'round', 'square'], 'Strip of hair left down the centre over faded sides — a Lagos street favourite.', 'Nigeria'],
    ['Davido Cut', 'short', 'coily', 'medium', ['afrobeats', 'fade', 'naija'], ['oval', 'round', 'heart'], 'Low cut with a soft fade and sharp lining, popularised by Afrobeats stars.', 'Nigeria'],
    ['Wizkid Twist Top', 'medium', 'coily', 'medium', ['twists', 'afrobeats', 'fade'], ['oval', 'diamond', 'heart'], 'Twists or sponge curls on top with a tight fade — a modern Afrobeats look.', 'Nigeria'],
    ['Line Design Cut', 'short', 'coily', 'high', ['design', 'part', 'art'], ['oval', 'round', 'square'], 'Short cut with razor-carved lines and patterns on the sides.', 'Pan-African'],
    ['Edge-Up Low Cut', 'short', 'coily', 'medium', ['edge up', 'line up'], ALL, 'Even low cut defined by an ultra-crisp hairline edge-up.', 'Pan-African'],
    ['Accra Taper Twist', 'short', 'coily', 'medium', ['ghana', 'twists', 'taper'], ['oval', 'heart', 'diamond'], 'Short coils on top with a tapered back, popular in Accra barbershops.', 'Ghana'],
    ['Amapiano Fade', 'short', 'coily', 'medium', ['south africa', 'fade', 'dye'], ['oval', 'round', 'diamond'], 'Skin fade with a dyed blonde or coloured top — a Johannesburg trend.', 'South Africa'],
    ['Chiskop', 'short', 'any', 'medium', ['south africa', 'bald', 'shaved'], ['oval', 'square', 'diamond'], 'Clean-shaven head, a timeless South African classic.', 'South Africa'],
  ]),
  ...s('braids', 'women', [
    ['Ghana Weaving', 'long', 'coily', 'medium', ['ghana weaving', 'cornrows', 'naija', 'protective'], ['oval', 'heart', 'diamond', 'round'], 'Feed-in cornrows that start thin and grow thicker, creating sleek raised lines.', 'Nigeria / Ghana'],
    ['All-Back', 'long', 'coily', 'medium', ['all back', 'cornrows', 'naija'], ['oval', 'heart', 'diamond'], 'Cornrows or Ghana weaving braided straight back from the forehead to the nape.', 'Nigeria'],
    ['Shuku', 'medium', 'coily', 'medium', ['shuku', 'suku', 'yoruba', 'traditional', 'naija'], ['oval', 'round', 'heart'], 'Cornrows braided upward to meet in a crown or bun at the top of the head — a Yoruba classic.', 'Nigeria'],
    ['Knotless Braids', 'very_long', 'coily', 'medium', ['knotless', 'box braids', 'protective'], ALL, 'Box braids started with your natural hair and fed in gradually — flat, light and tension-free.'],
    ['Box Braids', 'very_long', 'coily', 'medium', ['box braids', 'protective', 'classic'], ALL, 'Square-parted individual braids — a versatile protective classic.'],
    ['Fulani Braids', 'long', 'coily', 'medium', ['fulani', 'tribal', 'beads'], ['oval', 'heart', 'diamond', 'rectangle'], 'Centre cornrow with side braids curving toward the face, decorated with beads and cuffs.', 'West Africa'],
    ['Boho Braids', 'very_long', 'curly', 'high', ['boho', 'knotless', 'curls'], ALL, 'Knotless braids with loose curly strands left out for a soft, romantic finish.'],
    ['Goddess Braids', 'long', 'curly', 'medium', ['goddess', 'curly ends'], ALL, 'Thick braids or cornrows finished with curly, flowing ends.'],
    ['Lemonade Braids', 'very_long', 'coily', 'medium', ['lemonade', 'side cornrows'], ['oval', 'heart', 'diamond', 'round'], 'Long cornrows swept to one side, made famous by Beyoncé’s Lemonade.'],
    ['Stitch Braids', 'long', 'coily', 'medium', ['stitch', 'cornrows', 'feed-in'], ['oval', 'heart', 'diamond'], 'Feed-in cornrows with precise horizontal stitch lines.'],
    ['Tribal Braids', 'long', 'coily', 'medium', ['tribal', 'beads', 'pattern'], ['oval', 'heart', 'diamond', 'round'], 'Mixed cornrow patterns and box braids with beads and cuffs.', 'West Africa'],
    ['Feed-In Ponytail', 'very_long', 'coily', 'medium', ['ponytail', 'feed-in'], ['oval', 'heart', 'diamond'], 'Feed-in cornrows gathered into a long, sleek braided ponytail.'],
    ['Bob Box Braids', 'medium', 'coily', 'low', ['box braids', 'bob', 'short'], ['oval', 'heart', 'rectangle', 'diamond'], 'Chin-to-shoulder length box braids for a light, chic finish.'],
    ['Jumbo Box Braids', 'very_long', 'coily', 'low', ['jumbo', 'box braids'], ['oval', 'round', 'square'], 'Large-section box braids — quick to install with bold presence.'],
    ['French Curl Braids', 'very_long', 'wavy', 'high', ['french curl', 'braids'], ALL, 'Braids finished with long, loose French curl ends.'],
    ['Micro Braids', 'very_long', 'coily', 'high', ['micro', 'braids'], ALL, 'Very fine individual braids that move like loose hair.'],
    ['Cornrow Updo', 'medium', 'coily', 'medium', ['cornrows', 'updo'], ['oval', 'heart', 'diamond', 'round'], 'Cornrows braided upward into an elegant bun or crown.'],
  ]),
  ...s('twists', 'women', [
    ['Senegalese Twists', 'very_long', 'straight', 'medium', ['senegalese', 'rope twists'], ALL, 'Smooth, rope-like two-strand twists with a sleek sheen.', 'Senegal'],
    ['Passion Twists', 'long', 'wavy', 'medium', ['passion twists', 'boho'], ALL, 'Bohemian twists made with water-wave hair for a soft, textured finish.'],
    ['Faux Locs', 'very_long', 'coily', 'medium', ['faux locs', 'locs', 'protective'], ALL, 'Wrapped extensions that mimic mature locs without the commitment.'],
    ['Marley Twists', 'long', 'coily', 'medium', ['marley', 'twists'], ALL, 'Chunky twists with kinky Marley hair for a natural-looking texture.'],
    ['Spring Twists', 'medium', 'coily', 'low', ['spring twists', 'short'], ['oval', 'heart', 'diamond'], 'Bouncy, coiled short twists that are quick to install.'],
    ['Butterfly Locs', 'long', 'curly', 'medium', ['butterfly locs', 'distressed'], ALL, 'Distressed, looped faux locs with a carefree, boho texture.'],
    ['Kinky Twists', 'long', 'coily', 'medium', ['kinky', 'twists'], ALL, 'Twists using textured hair that blends with 4C natural hair.'],
    ['Island Twists', 'long', 'curly', 'medium', ['island twists', 'curly'], ALL, 'Small, soft twists with curly ends for a beachy feel.'],
  ]),
  ...s('wigs', 'women', [
    ['Bone Straight', 'very_long', 'straight', 'medium', ['bone straight', 'wig', 'sleek', 'naija'], ['round', 'square', 'heart', 'oval'], 'Ultra-sleek, poker-straight hair with a glassy shine — a Lagos favourite.', 'Nigeria'],
    ['Body Wave', 'long', 'wavy', 'medium', ['body wave', 'wig'], ALL, 'Soft, voluminous S-shaped waves with natural movement.'],
    ['Water Wave', 'long', 'wavy', 'high', ['water wave', 'wig'], ['oval', 'heart', 'rectangle', 'diamond'], 'Wet-look wavy pattern with defined, tight ripples.'],
    ['Deep Wave', 'long', 'curly', 'high', ['deep wave', 'wig'], ['oval', 'heart', 'rectangle', 'diamond'], 'Dense, deep curl pattern with lots of volume.'],
    ['Pixie Cut Wig', 'short', 'straight', 'low', ['pixie', 'wig', 'short'], ['oval', 'heart', 'diamond'], 'Short, cropped pixie with tapered sides and soft top layers.'],
    ['Bob Wig', 'medium', 'straight', 'low', ['bob', 'wig', 'chic'], ['oval', 'heart', 'rectangle', 'diamond'], 'Sleek chin-length bob with a blunt or slightly angled cut.'],
    ['Curly Bob', 'medium', 'curly', 'medium', ['bob', 'curly', 'wig'], ['oval', 'heart', 'rectangle', 'diamond'], 'Bouncy, defined curls cut into a playful bob.'],
    ['Frontal Middle Part', 'very_long', 'straight', 'high', ['frontal', 'lace', 'middle part'], ['oval', 'heart', 'diamond', 'round'], 'HD lace frontal installed with a crisp middle part and laid edges.'],
    ['Frontal Side Part', 'very_long', 'wavy', 'high', ['frontal', 'lace', 'side part'], ALL, 'Frontal install with a deep side part and swooping waves.'],
    ['Frontal Ponytail', 'very_long', 'straight', 'high', ['frontal', 'ponytail', 'sleek'], ['oval', 'heart', 'diamond'], 'Frontal unit pulled into a high, sleek genie ponytail.'],
    ['Closure Wig With Bangs', 'long', 'straight', 'medium', ['bangs', 'fringe', 'wig'], ['rectangle', 'heart', 'oval'], 'Straight unit with a full, blunt fringe.'],
    ['Kinky Straight', 'long', 'straight', 'medium', ['kinky straight', 'blowout', 'wig'], ALL, 'Straight hair with a natural blown-out texture that blends with relaxed or natural hair.'],
    ['Layered Blowout', 'long', 'wavy', 'medium', ['layers', 'blowout', 'volume'], ALL, 'Bouncy layered blowout with face-framing volume.'],
    ['Pixie Curls', 'short', 'curly', 'low', ['pixie', 'curls'], ['oval', 'heart', 'diamond'], 'Short tapered sides with tight curls on top.'],
  ]),
  ...s('natural', 'women', [
    ['Afro', 'medium', 'coily', 'medium', ['afro', 'natural', 'volume'], ['oval', 'rectangle', 'heart', 'diamond'], 'Full, rounded, picked-out afro that celebrates natural volume.'],
    ['Bantu Knots', 'short', 'coily', 'medium', ['bantu knots', 'zulu knots', 'protective'], ['oval', 'heart', 'diamond'], 'Sectioned hair twisted and wrapped into small knots across the head.', 'Southern Africa'],
    ['Twist-Out', 'medium', 'coily', 'medium', ['twist out', 'defined'], ALL, 'Defined, fluffy curls created by unravelling set two-strand twists.'],
    ['Wash-and-Go Curls', 'medium', 'curly', 'low', ['wash and go', 'curls'], ALL, 'Natural curls defined with gel or cream and left to air-dry.'],
    ['Natural Cornrows', 'medium', 'coily', 'medium', ['cornrows', 'natural', 'no extensions'], ['oval', 'heart', 'diamond'], 'Cornrows using only your natural hair, no extensions.'],
    ['Finger Coils', 'short', 'coily', 'high', ['finger coils', 'defined'], ['oval', 'heart', 'diamond', 'round'], 'Individually coiled ringlets formed around the finger for maximum definition.'],
    ['Puff', 'medium', 'coily', 'low', ['puff', 'afro puff'], ALL, 'Natural hair gathered into a single high afro puff.'],
    ['Double Puffs', 'medium', 'coily', 'low', ['puffs', 'playful'], ['oval', 'heart', 'rectangle'], 'Two playful afro puffs on either side of a centre part.'],
    ['Braid-Out', 'medium', 'coily', 'medium', ['braid out', 'waves'], ALL, 'Crimped, voluminous waves created by unravelling set braids.'],
    ['Flat Twists', 'medium', 'coily', 'medium', ['flat twists', 'protective'], ['oval', 'heart', 'diamond'], 'Twists lying flat against the scalp like cornrows, but softer.'],
    ['Tapered Natural Cut', 'short', 'coily', 'low', ['tapered', 'twa', 'short'], ['oval', 'heart', 'diamond'], 'Natural coils left fuller on top with a tapered back and sides.'],
    ['Silk Press', 'long', 'straight', 'high', ['silk press', 'straight', 'natural'], ALL, 'Natural hair professionally straightened to a silky, swinging finish without chemicals.'],
  ]),
  ...s('nigerian-traditional', 'women', [
    ['African Threading (Irun Kiko)', 'medium', 'coily', 'medium', ['threading', 'irun kiko', 'yoruba', 'heritage'], ['oval', 'heart', 'diamond'], 'Sections wrapped tightly with black thread into sculpted, stretched shapes.', 'Nigeria (Yoruba)'],
    ['Koroba', 'medium', 'coily', 'medium', ['koroba', 'yoruba', 'heritage'], ['oval', 'heart', 'round'], 'Cornrows braided from all sides to meet at the crown, shaped like an upturned bowl.', 'Nigeria (Yoruba)'],
    ['Panumo', 'medium', 'coily', 'medium', ['panumo', 'yoruba', 'heritage'], ['oval', 'heart', 'diamond'], 'Two sets of cornrows meeting in a ridge across the top of the head.', 'Nigeria (Yoruba)'],
    ['Kolese', 'medium', 'coily', 'low', ['kolese', 'cornrows', 'heritage'], ['oval', 'heart', 'diamond', 'round'], 'Simple straight-back cornrows ending at the nape — a staple school style.', 'Nigeria'],
    ['Ipako Elede', 'medium', 'coily', 'medium', ['ipako elede', 'yoruba', 'heritage'], ['oval', 'heart', 'diamond'], 'Cornrows braided from the front down toward the nape, gathered at the back.', 'Nigeria (Yoruba)'],
    ['Eko Bridge', 'medium', 'coily', 'medium', ['eko bridge', 'lagos', 'heritage'], ['oval', 'heart', 'diamond'], 'Cornrows arching from both sides over the top like a bridge — named after Lagos’ Eko Bridge.', 'Nigeria (Lagos)'],
    ['Didi', 'medium', 'coily', 'low', ['didi', 'hausa', 'heritage'], ['oval', 'heart', 'round'], 'Classic Nigerian plaiting pattern in neat rows, often finished with thread or beads.', 'Nigeria'],
    ['Patewo', 'medium', 'coily', 'medium', ['patewo', 'yoruba', 'heritage'], ['oval', 'heart', 'diamond'], 'Cornrows from front and back meeting in the middle, resembling clapping hands.', 'Nigeria (Yoruba)'],
    ['Ojompeti', 'medium', 'coily', 'medium', ['ojompeti', 'yoruba', 'heritage'], ['oval', 'heart'], 'Decorative cornrows that sweep in curved patterns, traditionally worn for celebrations.', 'Nigeria (Yoruba)'],
    ['Suku Ologede', 'medium', 'coily', 'medium', ['suku', 'banana', 'heritage'], ['oval', 'heart', 'diamond'], 'Shuku variant where the crown braids form a raised "banana" shape.', 'Nigeria (Yoruba)'],
    ['Igbo Isi Owu Threading', 'medium', 'coily', 'high', ['threading', 'igbo', 'heritage'], ['oval', 'heart', 'diamond'], 'Thread-wrapped sculptural spikes and arches from Igbo tradition.', 'Nigeria (Igbo)'],
    ['Hausa Kitso Plaits', 'long', 'coily', 'medium', ['kitso', 'hausa', 'plaits'], ['oval', 'heart', 'diamond', 'round'], 'Fine plaits and cornrows in Northern Nigerian kitso style, often with a centre part.', 'Nigeria (Hausa)'],
    ['Zulu Knots Crown', 'short', 'coily', 'medium', ['zulu', 'knots', 'heritage'], ['oval', 'heart', 'diamond'], 'Bantu-style knots arranged into a structured crown.', 'South Africa'],
    ['Himba-Inspired Plaits', 'long', 'coily', 'high', ['himba', 'plaits', 'heritage'], ['oval', 'heart', 'diamond'], 'Thick rope plaits with an ochre-red tone inspired by Himba tradition.', 'Namibia'],
  ]),
  ...s('short-cuts', 'women', [
    ['TWA (Teeny Weeny Afro)', 'short', 'coily', 'low', ['twa', 'big chop', 'natural'], ['oval', 'heart', 'diamond'], 'Short, even afro after the big chop — bold and fuss-free.'],
    ['Low Cut (Women)', 'short', 'coily', 'low', ['low cut', 'naija', 'minimal'], ['oval', 'heart', 'diamond', 'square'], 'Very short even cut, popular with Nigerian students and minimalists.', 'Nigeria'],
    ['Finger Wave Pixie', 'short', 'straight', 'high', ['finger waves', 'pixie', 'vintage'], ['oval', 'heart', 'diamond'], 'Sleek sculpted S-waves pressed close to the head — vintage glamour.'],
    ['Coloured Buzz Cut', 'short', 'coily', 'low', ['buzz', 'colour', 'bold'], ['oval', 'heart', 'diamond'], 'Close buzz cut with a bold blonde, platinum or pastel dye.'],
    ['Tapered Pixie', 'short', 'straight', 'medium', ['pixie', 'tapered'], ['oval', 'heart', 'diamond'], 'Soft pixie with short tapered sides and textured top.'],
    ['Undercut Curls', 'medium', 'curly', 'medium', ['undercut', 'curls', 'edgy'], ['oval', 'round', 'square'], 'Shaved side or nape undercut paired with longer curls.'],
  ]),
  ...s('updos', 'women', [
    ['Sleek Bun', 'medium', 'straight', 'low', ['bun', 'sleek', 'office'], ['oval', 'heart', 'diamond'], 'Hair slicked back into a polished low or high bun.'],
    ['Packing Gel Ponytail', 'medium', 'coily', 'low', ['packing gel', 'ponytail', 'naija'], ['oval', 'heart', 'diamond'], 'Natural hair packed with gel into a sleek ponytail with laid edges.', 'Nigeria'],
    ['Bridal Updo', 'long', 'wavy', 'high', ['bridal', 'wedding', 'owambe'], ALL, 'Elegant pinned updo with soft curls — ideal under a veil or for owambe.'],
    ['Gele-Ready Low Bun', 'medium', 'any', 'low', ['gele', 'owambe', 'bun'], ALL, 'Low, flat bun designed to sit comfortably under a gele head-tie.', 'Nigeria'],
    ['Braided Crown', 'medium', 'coily', 'medium', ['crown', 'halo', 'braids'], ['oval', 'heart', 'rectangle', 'diamond'], 'A braid wrapped around the head like a halo crown.'],
    ['High Puff With Bangs', 'medium', 'coily', 'medium', ['puff', 'bangs'], ['rectangle', 'oval', 'heart'], 'Natural high puff with a swoop or curly fringe at the front.'],
  ]),
  ...s('locs', 'unisex', [
    ['Starter Locs', 'short', 'coily', 'medium', ['locs', 'starter', 'comb coils'], ALL, 'Early-stage locs started with comb coils or two-strand twists.'],
    ['Short Locs', 'short', 'coily', 'medium', ['locs', 'short'], ALL, 'Neat locs just past the ears, often worn with a taper.'],
    ['Medium Locs', 'medium', 'coily', 'medium', ['locs', 'medium'], ALL, 'Shoulder-length mature locs with versatile styling options.'],
    ['Long Locs', 'very_long', 'coily', 'medium', ['locs', 'long'], ALL, 'Long, mature locs reaching mid-back or beyond.'],
    ['Barrel Twists', 'medium', 'coily', 'medium', ['barrel twists', 'locs'], ['oval', 'round', 'diamond', 'heart'], 'Locs twisted together into thick, rope-like barrels.'],
    ['Sisterlocks / Microlocs', 'long', 'coily', 'high', ['microlocs', 'sisterlocks'], ALL, 'Very small, uniform locs that style almost like loose hair.'],
    ['Freeform Locs', 'long', 'coily', 'low', ['freeform', 'locs'], ALL, 'Locs left to form naturally with minimal manipulation.'],
    ['Loc Retwist With Taper', 'short', 'coily', 'medium', ['locs', 'taper', 'retwist'], ['oval', 'round', 'square'], 'Freshly retwisted short locs over a clean taper.'],
    ['Loc Updo', 'long', 'coily', 'medium', ['locs', 'updo', 'bun'], ALL, 'Mature locs styled into a high bun, pineapple or crown.'],
    ['Coloured Loc Tips', 'medium', 'coily', 'medium', ['locs', 'colour', 'dyed tips'], ALL, 'Locs with dyed blonde, copper or burgundy ends.'],
  ]),
];
