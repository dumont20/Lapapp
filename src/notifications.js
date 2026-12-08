import { db } from './db'
import { libelle } from './utils'
import { lireReglages } from './reglages'

const CLE = 'lapapp-notifs'

function lireVus() {
  try {
    return new Set(JSON.parse(localStorage.getItem(CLE) || '[]'))
  } catch {
    return new Set()
  }
}

function ecrireVus(ensemble) {
  try {
    localStorage.setItem(CLE, JSON.stringify([...ensemble].slice(-500)))
  } catch {
    // stockage indisponible
  }
}

export function reinitialiserRappels() {
  try {
    localStorage.removeItem(CLE)
  } catch {
    // stockage indisponible
  }
}

export function etatNotifications() {
  if (typeof Notification === 'undefined') return 'indisponible'
  return Notification.permission
}

export async function demanderAutorisation() {
  if (typeof Notification === 'undefined') return 'indisponible'
  return await Notification.requestPermission()
}

async function afficherNotification(titre, corps, tag) {
  if (etatNotifications() !== 'granted') return false
  const options = { body: corps, tag, icon: '/pwa-192x192.png' }
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    if (reg && reg.showNotification) {
      await reg.showNotification(titre, options)
      return true
    }
  } catch {
    // on essaie la méthode simple
  }
  try {
    new Notification(titre, options)
    return true
  } catch {
    return false
  }
}

export function envoyerTest() {
  return afficherNotification(
    'Lapapp',
    'Test : les notifications fonctionnent.',
    'lapapp-test'
  )
}

function joursAvant(jour) {
  const aujourdhui = new Date(
    new Date().toLocaleDateString('en-CA') + 'T12:00:00'
  )
  const cible = new Date(jour + 'T12:00:00')
  return Math.round((cible - aujourdhui) / 86400000)
}

async function calculer() {
  const r = lireReglages()
  if (!r.notifications || etatNotifications() !== 'granted') return 0

  const vus = lireVus()
  const objets = await db.objects.toArray()
  const nouveaux = []

  const evenements = await db.events.where('statut').equals('à faire').toArray()
  for (const ev of evenements) {
    const j = joursAvant(ev.datePrevue)
    let etape = null
    if (j < 0) etape = 'retard'
    else if (j === 0) etape = 'jour-j'
    else if (j === 1) etape = 'j-1'
    else if (j <= 7) etape = 'j-7'
    if (!etape) continue

    const cle = `ev:${ev.id}:${etape}`
    if (vus.has(cle)) continue

    const nom = libelle(objets.find((o) => o.id === ev.objectId))
    let quand = `dans ${j} jours`
    if (etape === 'retard') quand = `en retard de ${-j} jour(s)`
    if (etape === 'jour-j') quand = "aujourd'hui"
    if (etape === 'j-1') quand = 'demain'
    nouveaux.push({ cle, texte: `${ev.kind} – ${nom} (${quand})` })
  }

  for (const o of objets) {
    const p = await db.entries
      .where('objectId')
      .equals(o.id)
      .filter((e) => e.kind === 'poids')
      .sortBy('recordedAt')
    if (p.length >= 2) {
      const dernier = p[p.length - 1]
      const precedent = p[p.length - 2]
      const baisse =
        ((precedent.valeurNum - dernier.valeurNum) / precedent.valeurNum) * 100
      if (baisse > r.seuilPoids) {
        const cle = `poids:${o.id}:${dernier.id}`
        if (!vus.has(cle)) {
          nouveaux.push({
            cle,
            texte: `Perte de poids de ${Math.round(baisse)} % – ${libelle(o)}`,
          })
        }
      }
    }
  }

  if (nouveaux.length === 0) return 0

  const titre =
    nouveaux.length === 1
      ? 'Lapapp : 1 rappel'
      : `Lapapp : ${nouveaux.length} rappels`
  const corps =
    nouveaux
      .slice(0, 4)
      .map((n) => n.texte)
      .join('\n') +
    (nouveaux.length > 4 ? `\n… et ${nouveaux.length - 4} autre(s)` : '')

  const ok = await afficherNotification(titre, corps, 'lapapp-rappels')
  if (!ok) return 0
  nouveaux.forEach((n) => vus.add(n.cle))
  ecrireVus(vus)
  return nouveaux.length
}

let enCours = null

export function verifierRappels() {
  if (!enCours) {
    enCours = calculer().finally(() => {
      enCours = null
    })
  }
  return enCours
}