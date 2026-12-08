export const PREFIXE = 'GRA'

export const GROUPES = {
  'Petit élevage': ['Lapin', 'Aulacode', 'Cobaye'],
  Volailles: ['Poule', 'Canard', 'Pintade', 'Dinde', 'Oie', 'Pigeon', 'Caille'],
  Bétail: ['Chèvre', 'Mouton', 'Porc', 'Bovin', 'Âne', 'Cheval'],
  Compagnie: ['Chien', 'Chat'],
  Autre: ['Autre'],
}

export const SEXES = ['Inconnu', 'Femelle', 'Mâle']

export const CODES = {
  Lapin: 'LAP',
  Aulacode: 'AUL',
  Cobaye: 'COB',
  Poule: 'POU',
  Canard: 'CAN',
  Pintade: 'PIN',
  Dinde: 'DIN',
  Oie: 'OIE',
  Pigeon: 'PIG',
  Caille: 'CAI',
  Chèvre: 'CHE',
  Mouton: 'MOU',
  Porc: 'POR',
  Bovin: 'BOV',
  Âne: 'ANE',
  Cheval: 'CHV',
  Chien: 'CHI',
  Chat: 'CHA',
  Autre: 'AUT',
}

export function codeEspece(type) {
  return CODES[type] || 'AUT'
}

// Règles générales INDICATIVES, en jours. À faire confirmer par un
// vétérinaire ou un technicien. Tu peux changer les nombres ci-dessous.
// gestation : saillie -> mise bas
// palpation : saillie -> contrôle de gestation
// sevrage   : mise bas -> sevrage
// remise    : mise bas -> prochaine saillie conseillée
// ageMin    : âge minimum pour la première saillie
// cycle     : durée entre deux chaleurs (retour en chaleur à contrôler)
export const REGLES = {
  Lapin: { gestation: 31, palpation: 14, sevrage: 35, remise: 14, ageMin: 150 },
  Aulacode: { gestation: 150 },
  Cobaye: { gestation: 65, sevrage: 21 },
  Chèvre: { gestation: 150, cycle: 21 },
  Mouton: { gestation: 150, cycle: 17 },
  Porc: { gestation: 114, sevrage: 28, cycle: 21 },
  Bovin: { gestation: 283, cycle: 21 },
  Âne: { gestation: 365 },
  Cheval: { gestation: 340, cycle: 21 },
  Chien: { gestation: 63 },
  Chat: { gestation: 65 },
}