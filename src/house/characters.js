// The 42 characters of the house party version. One pool: anyone can be anyone.
// Captions are made up for fun, not about the real people.

export const BUTTERFLY = 'butterfly';
export const CHILL = 'chill';
export const TRAITS = [BUTTERFLY, CHILL];
export const TRAIT_ICON = { butterfly: '🦋', chill: '🌿' };
export const TRAIT_NAME = { butterfly: 'Social butterfly', chill: 'Chill' };
export const TRAIT_MOVE = { butterfly: 'Go to the busiest room', chill: 'Go to the quietest room' };

const b = (id, name, caption) => ({ id, name, trait: BUTTERFLY, caption });
const c = (id, name, caption) => ({ id, name, trait: CHILL, caption });

export const CHARACTERS = [
  { ...b('maria', 'Maria', 'Has hugged everyone twice'), gold: true },
  b('anusha', 'Anusha', "Knows the host's cat by name"),
  b('bea', 'Bea', 'Brought her own disco ball'),
  b('antonio', 'Antonio', 'Opened every window in the house'),
  b('cristiana', 'Cristiana', 'Here for the plot'),
  b('ghada', 'Ghada', 'Is 80% selfie'),
  b('rachel', 'Rachel', 'Arrived during dessert'),
  b('antonia', 'Antonia', 'Dared the DJ'),
  b('wyatt', 'Wyatt', 'Wingman for hire'),
  b('paolo', 'Paolo', 'Thinks the punch is water'),
  b('elie', 'Elie', 'Somehow has a key'),
  b('ahmed', 'Ahmed', 'Collecting phone numbers'),
  b('margot', 'Margot', 'Never left the dance floor'),
  b('roi', 'ROI', 'Battery at 100%'),
  b('alex', 'Alex', 'Starts every conga line'),
  b('nelle', 'Nelle', 'Controls the playlist'),
  b('gilda', 'Gilda', 'Already planned your wedding'),
  b('ken', 'Ken', "Has finished everyone's drink"),
  b('john', 'John', 'Knock knock'),
  b('anya', 'Anya', 'Your card was the seven of hearts'),
  b('sid', 'Sid', 'Came for 10 minutes, stayed till 6'),
  c('eren', 'Eren', 'Guarding the crisps'),
  c('jim', 'Jim', 'Third plate, nobody counted'),
  c('wilmen', 'Wilmen', 'Brought soup'),
  c('mario', 'Mario', 'Hydrated and smug'),
  c('arijit', 'Arijit', 'Explaining tides to a plant'),
  c('richi', 'Richi', 'Has headphones on'),
  c('bassam', 'Bassam', 'Checking the guest list'),
  c('noe', 'Noe', 'Just vibing'),
  c('michalis', 'Michalis', 'Bet on the last pizza slice'),
  c('cleve', 'Cleve', 'Swapping hats with strangers'),
  c('karen', 'Karen', 'Found the balcony'),
  c('paul', 'Paul', 'Sparkling water, two limes'),
  c('betty', 'Betty', 'Pizza diplomat'),
  c('edoardo', 'Edoardo', "Won't leave the grill"),
  c('amelia', 'Amelia', 'Reorganised the fridge'),
  c('jake', 'Jake', 'Two of everything'),
  c('adrian', 'Adrian', 'Napping in the coat pile'),
  c('georgos', 'Georgos', 'Counting the chairs'),
  c('ale', 'Ale', 'Tells the same story, louder'),
  c('valeria', 'Valeria', "Wearing someone else's jacket"),
  c('enrico', 'Enrico', 'The cutest potato on the couch'),
];

const BY_ID = new Map(CHARACTERS.map((x) => [x.id, x]));
export const characterById = (id) => BY_ID.get(id) ?? null;
