import { REGLES, PREFIXE } from './especes'

const CLE = 'lapapp-reglages'

const DEFAUTS = {
  nomElevage: '',
  prefixe: PREFIXE,
  seuilPoids: 10,
  joursRappel: 7,
  regles: {},
}

const REGLES_PAR_DEFAUT = JSON.parse(JSON.stringify(REGLES))

export function lireReglages() {
  try {
    const brut = localStorage.getItem(CLE)
    return { ...DEFAUTS, ...(brut ? JSON.parse(brut) : {}) }
  } catch {
    return { ...DEFAUTS }
  }
}

export function ecrireReglages(r) {
  try {
    localStorage.setItem(CLE, JSON.stringify(r))
  } catch {
    // stockage indisponible : les réglages ne seront pas conservés
  }
}

export function appliquerReglages(r) {
  const types = new Set([
    ...Object.keys(REGLES_PAR_DEFAUT),
    ...Object.keys(r.regles || {}),
  ])
  types.forEach((t) => {
    REGLES[t] = { ...(REGLES_PAR_DEFAUT[t] || {}), ...(r.regles?.[t] || {}) }
  })
}

appliquerReglages(lireReglages())