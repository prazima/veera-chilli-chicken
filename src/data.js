export const MENU = [
  { id: 'chilli-100', name: 'Chilli Chicken', detail: '100 g', price: 60, category: 'Chicken', popular: true },
  { id: 'chilli-250', name: 'Chilli Chicken', detail: '250 g', price: 150, category: 'Chicken', popular: true },
  { id: 'chilli-500', name: 'Chilli Chicken', detail: '500 g', price: 300, category: 'Chicken' },
  { id: 'lolly-pop', name: 'Lolly Pop', detail: '2 pieces', price: 50, category: 'Chicken' },
  { id: 'leg-piece', name: 'Leg Piece', detail: '1 piece', price: 60, category: 'Chicken' },
  { id: 'quail', name: 'காடை', detail: '1 piece', price: 80, category: 'Special' },
  { id: 'dragon', name: 'Dragon Chicken', detail: '100 g', price: 70, category: 'Chicken', popular: true }
];

export const money = (amount) => new Intl.NumberFormat('en-IN', {
  style: 'currency', currency: 'INR', maximumFractionDigits: 0
}).format(amount);
