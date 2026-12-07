// The 44 characters of the house party version. One pool: anyone can be anyone.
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
  b('paolo', 'Paolo', 'Thinks the punch is water'),
  b('elie', 'Elie', 'Somehow has a key'),
  b('margot', 'Margot', 'Never left the dance floor'),
  b('nelle', 'Nelle', 'Controls the playlist'),
  b('gilda', 'Gilda', 'Already planned your wedding'),
  b('john', 'John', 'Knock knock'),
  b('sid', 'Sid', 'Came for 10 minutes, stayed till 6'),
  b('wilmen', 'Wilmen', 'Brought soup'),
  b('bassam', 'Bassam', 'Checking the guest list'),
  b('noe', 'Noe', 'Just vibing'),
  b('michalis', 'Michalis', 'Bet on the last pizza slice'),
  b('cleve', 'Cleve', 'Swapping hats with strangers'),
  b('edoardo', 'Edoardo', "Won't leave the grill"),
  b('adrian', 'Adrian', 'Napping in the coat pile'),
  b('georgos', 'Georgos', 'Counting the chairs'),
  b('ale', 'Ale', 'Tells the same story, louder'),
  b('valeria', 'Valeria', "Wearing someone else's jacket"),
  c('ghada', 'Ghada', 'Is 80% selfie'),
  c('rachel', 'Rachel', 'Arrived during dessert'),
  c('antonia', 'Antonia', 'Dared the DJ'),
  c('wyatt', 'Wyatt', 'Wingman for hire'),
  c('ahmed', 'Ahmed', 'Collecting phone numbers'),
  c('roi', 'ROI', 'Battery at 100%'),
  c('alex', 'Alex', 'Starts every conga line'),
  c('ken', 'Ken', "Has finished everyone's drink"),
  c('anya', 'Anya', 'Your card was the seven of hearts'),
  c('eren', 'Eren', 'Guarding the crisps'),
  c('jim', 'Jim', 'Third plate, nobody counted'),
  c('mario', 'Mario', 'Hydrated and smug'),
  c('arijit', 'Arijit', 'Explaining tides to a plant'),
  c('richi', 'Richi', 'Has headphones on'),
  c('karen', 'Karen', 'Found the balcony'),
  c('paul', 'Paul', 'Sparkling water, two limes'),
  c('betty', 'Betty', 'Pizza diplomat'),
  c('jake', 'Jake', 'Two of everything'),
  c('amelia', 'Amelia', 'Reorganised the fridge'),
  c('silvia', 'Silvia', "Reading the host's bookshelf"),
  c('yashwant', 'Yashwant', 'Petting the dog in the hallway'),
  c('enrico', 'Enrico', 'The cutest potato on the couch'),
];

const BY_ID = new Map(CHARACTERS.map((x) => [x.id, x]));
export const characterById = (id) => BY_ID.get(id) ?? null;
