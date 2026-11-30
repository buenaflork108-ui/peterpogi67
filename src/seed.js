// Sample data loaded the first time the app starts with an empty database.
// Photos are from Wikimedia Commons and are free to use with credit (shown under each photo).
const { nowPH, addDays, isSunday } = require('./schedule');

const commons = (file, width = 500) => `https://upload.wikimedia.org/wikipedia/commons/thumb/${file}/${width}px-${file.split('/').pop()}`;

const hairstyles = [
  {
    name: 'Inverted Bob', category: 'Women', price: 450, duration: 1,
    description: 'Shorter at the back, longer in front. Easy to style daily.',
    photo: commons('0/07/Inverted_bob_haircut.jpg'),
    credit: 'Thirteen Of Clubs, CC BY-SA 2.0',
  },
  {
    name: 'Pixie Cut', category: 'Women', price: 400, duration: 1,
    description: 'Very short cut, textured on top.',
    photo: commons('0/0f/Pixie_Cut_%28Unsplash%29.jpg'),
    credit: 'Janko Ferlic, CC0',
  },
  {
    name: 'Layered Bob with Highlights', category: 'Women', price: 1800, duration: 3,
    description: 'Chin-length layers plus foil highlights.',
    photo: commons('a/a2/Short_blonde_hair_with_highlights.jpg'),
    credit: 'Denise Mahoney, CC BY 2.0',
  },
  {
    name: 'Long Layers', category: 'Women', price: 500, duration: 1,
    description: 'Keeps the length, adds movement. Includes blow-dry.',
    photo: commons('1/1b/Woman_with_long_wavy_brown_hair_from_behind.jpg'),
    credit: 'Alex Neman, CC BY-SA 4.0',
  },
  {
    name: 'Braids', category: 'Women', price: 600, duration: 2,
    description: 'Cornrows or box braids. Price is for shoulder-length hair.',
    photo: commons('8/84/Young_female_braided_hair.jpg'),
    credit: 'Peter van der Sluijs, CC BY-SA 3.0',
  },
  {
    name: 'Fade', category: 'Men', price: 250, duration: 1,
    description: 'Skin or low fade on the sides, scissor cut on top.',
    photo: commons('0/09/Fade_Hair_Cut.jpg'),
    credit: 'Truth678, CC BY-SA 4.0',
  },
  {
    name: 'High Taper', category: 'Men', price: 250, duration: 1,
    description: 'Tapered sides and back, longer textured top.',
    photo: commons('c/cb/High_Tapered_Cut.jpg'),
    credit: 'Bekham.o, CC BY 4.0',
  },
  {
    name: 'Crew Cut', category: 'Men', price: 200, duration: 1,
    description: 'Short and neat, slightly longer in front.',
    photo: commons('4/4f/Crew_Cut%2C_Semi_Short_Taper.jpg'),
    credit: 'U.S. Marine Corps, public domain',
  },
  {
    name: 'Buzz Cut', category: 'Men', price: 150, duration: 1,
    description: 'Clipper cut, one length all over.',
    photo: commons('e/e3/Photo_of_buzz_cut.jpg'),
    credit: 'Absock, CC0',
  },
  {
    name: 'Red Color', category: 'Color', price: 1500, duration: 2,
    description: 'Full color for short hair. Longer hair costs more.',
    photo: commons('b/b4/Red_pixie_cut.jpg'),
    credit: 'Zoe from New York, CC BY 2.0',
  },
  {
    name: 'Pastel Ombre', category: 'Color', price: 3200, duration: 3,
    description: 'Bleach and pastel tone from mid-length to ends.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/c/cc/37-brown-hair-with-pastel-purple-ombre-highlights.jpg',
    credit: 'nikoretro, CC BY-SA 2.0',
  },
  {
    name: 'Hair Rebond', category: 'Treatment', price: 2500, duration: 3,
    description: 'Straightening treatment. Shoulder to mid-back length.',
    photo: commons('4/44/Hair_rebonding.jpg'),
    credit: 'SekhonSalonAcademy, CC BY-SA 4.0',
  },
  {
    name: 'Body Perm', category: 'Treatment', price: 1800, duration: 3,
    description: 'Soft curls that last around 3 months.',
    photo: commons('8/81/Smiling_senior_woman_with_curly_hair_portrait.jpg'),
    credit: 'Shixart1985, CC BY 2.0',
  },
];

// K-pop idol inspired looks. Photos are CC BY licensed from Wikimedia Commons.
// The salon is not affiliated with these artists; the photos only show the hairstyle.
const kpopStyles = [
  {
    name: 'Gehlee Copper Long Straight', category: 'K-Pop', price: 2800, duration: 3, featured: true,
    description: 'Gehlee Dangca (UNIS) inspired. Copper-orange color, sleek long hair, center part.',
    photo: '/img/gehlee-dangca.jpg',
    credit: 'TV10, CC BY 3.0 (cropped from a UNIS group photo)',
  },
  {
    name: 'Jungkook Long Fringe Cut', category: 'K-Pop', price: 350, duration: 1,
    description: 'Jungkook (BTS) inspired. Long, piecey bangs with a two-block cut.',
    photo: commons('f/f6/Jung_Kook_of_BTS%2C_February_12%2C_2026_%281%29.png'),
    credit: 'K-POPIT, CC BY 4.0',
  },
  {
    name: 'V Textured Wavy Fringe', category: 'K-Pop', price: 1500, duration: 2,
    description: 'V (BTS) inspired. Messy texture with soft waves. Includes a light perm.',
    photo: commons('d/d4/BTS%27s_V_20251004_04.jpg'),
    credit: 'TV10, CC BY 3.0',
  },
  {
    name: 'Jimin Soft Mullet', category: 'K-Pop', price: 400, duration: 1,
    description: 'Jimin (BTS) inspired. Full fringe with a longer back at the nape.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/3/33/Jimin_on_the_way_to_SBS_Radio%2C_31_March_2023_%282%29.jpg',
    credit: 'K-POPIT / TV10, CC BY 3.0',
  },
  {
    name: 'Nayeon Half-Up Layers', category: 'K-Pop', price: 650, duration: 1,
    description: 'Nayeon (TWICE) inspired. Long face-framing layers, styled half-up.',
    photo: commons('7/72/Nayeon_251120_1.jpg'),
    credit: 'TV10, CC BY 4.0',
  },
  {
    name: 'Tzuyu Sleek Long Straight', category: 'K-Pop', price: 2500, duration: 3,
    description: 'Tzuyu (TWICE) inspired. Glossy jet-black straightening, waist length.',
    photo: commons('1/19/Twice_in_Seattle_2026_-_TWICE._Tzuyu_%2855045325500%29_%28cropped%29.jpg'),
    credit: 'David Lee, CC BY 4.0',
  },
  {
    name: 'Sana Brown Soft Waves', category: 'K-Pop', price: 2200, duration: 3,
    description: 'Sana (TWICE) inspired. Warm brown color with loose, bouncy waves.',
    photo: commons('3/38/Sana_Minatozaki_in_April_2026.png'),
    credit: 'TV10, CC BY 4.0',
  },
  {
    name: 'Momo Wispy Bangs & Bun', category: 'K-Pop', price: 450, duration: 1,
    description: 'Momo (TWICE) inspired. See-through bangs cut plus a messy top bun.',
    photo: commons('0/08/TWICE_MOMO_April_2024.jpg'),
    credit: 'TV10, CC BY 3.0',
  },
];

// [hairstyle name, customer, mobile, stylist, day offset, time]
const bookings = [
  ['Fade', 'Paolo Villanueva', '09171234567', 'Marco Dizon', 0, '10:00'],
  ['Hair Rebond', 'Kristine Aquino', '09281112233', 'Jen Mercado', 0, '13:00'],
  ['Inverted Bob', 'Maricel Gonzales', '09195550142', 'Bea Santiago', 0, '15:00'],
  ['Buzz Cut', 'Jomar Pascual', '09062223344', 'Marco Dizon', 1, '09:00'],
  ['Red Color', 'Andrea Lim', '09778889900', 'Bea Santiago', 1, '11:00'],
];

function workday(offset) {
  let date = addDays(nowPH().date, offset);
  while (isSunday(date)) date = addDays(date, 1);
  return date;
}

// Adds any K-pop looks that an older database doesn't have yet. Returns how many were added.
async function addMissingStyles({ findHairstyleByName, addHairstyle }) {
  let added = 0;
  for (const h of kpopStyles) {
    if (!(await findHairstyleByName(h.name))) {
      await addHairstyle(h);
      added++;
    }
  }
  return added;
}

module.exports = async function seed({ addHairstyle, createBooking }) {
  const saved = {};
  for (const h of [...kpopStyles, ...hairstyles]) saved[h.name] = await addHairstyle(h);

  for (const [style, customer, mobile, stylist, offset, time] of bookings) {
    const h = saved[style];
    await createBooking({
      customer, mobile, stylist, time,
      date: workday(offset),
      hairstyleId: h.id,
      hairstyle: h.name,
      price: h.price,
      duration: h.duration,
      notes: '',
      photo: '',
    });
  }
};
module.exports.addMissingStyles = addMissingStyles;
