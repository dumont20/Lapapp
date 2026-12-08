import { db } from './db'
import { codeEspece } from './especes'
import { lireReglages } from './reglages'

export function formatDate(iso) {
  return new Date(iso).toLocaleString('fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  })
}

export function formatJour(jour) {
  return new Date(jour + 'T12:00:00').toLocaleDateString('fr-FR')
}

export function ajouterJours(jour, n) {
  const d = new Date(jour + 'T12:00:00')
  d.setDate(d.getDate() + n)
  return d.toLocaleDateString('en-CA')
}

export function statsPortee(p) {
  const morts = (p.morts || []).reduce((somme, m) => somme + m.nombre, 0)
  const vivants = p.nes - morts
  const taux = p.nes ? Math.round((morts / p.nes) * 1000) / 10 : 0
  return { morts, vivants, taux }
}

export function libelle(o) {
  if (!o) return '?'
  if (o.matricule && o.nom) return `${o.matricule} · ${o.nom}`
  return o.matricule || o.nom || '?'
}

export function relation(a, b, objets) {
  if (!a || !b) return null
  if (
    a.mereId === b.id ||
    a.pereId === b.id ||
    b.mereId === a.id ||
    b.pereId === a.id
  ) {
    return 'parent / enfant'
  }
  if (a.porteeId && a.porteeId === b.porteeId) {
    return 'frère / sœur (même portée)'
  }
  const memeMere = a.mereId && a.mereId === b.mereId
  const memePere = a.pereId && a.pereId === b.pereId
  if (memeMere && memePere) return 'frère / sœur'
  if (memeMere || memePere) return 'demi-frère / demi-sœur'
  const parentsDe = (x) =>
    [x.mereId, x.pereId]
      .filter(Boolean)
      .map((i) => objets.find((o) => o.id === i))
      .filter(Boolean)
  const grandsParentsDe = (x) =>
    parentsDe(x)
      .flatMap((p) => [p.mereId, p.pereId])
      .filter(Boolean)
  if (
    grandsParentsDe(a).includes(b.id) ||
    grandsParentsDe(b).includes(a.id)
  ) {
    return 'grand-parent / petit-enfant'
  }
  return null
}

function lireMatricule(m) {
  const r = /^.+-([A-Z]+)-(\d+)$/.exec(m || '')
  return r ? { code: r[1], numero: parseInt(r[2], 10) } : null
}

function maxParCode(objets) {
  const max = {}
  objets.forEach((o) => {
    const l = lireMatricule(o.matricule)
    if (l) max[l.code] = Math.max(max[l.code] || 0, l.numero)
  })
  return max
}

function formater(code, numero) {
  return `${lireReglages().prefixe}-${code}-${String(numero).padStart(3, '0')}`
}

export async function genererMatricule(type) {
  const objets = await db.objects.toArray()
  const code = codeEspece(type)
  const max = maxParCode(objets)
  return formater(code, (max[code] || 0) + 1)
}

let enCours = null

export function attribuerMatricules() {
  if (!enCours) {
    enCours = (async () => {
      const objets = await db.objects.orderBy('id').toArray()
      const max = maxParCode(objets)
      for (const o of objets) {
        if (!o.matricule) {
          const code = codeEspece(o.type)
          max[code] = (max[code] || 0) + 1
          await db.objects.update(o.id, {
            matricule: formater(code, max[code]),
          })
        }
      }
    })().finally(() => {
      enCours = null
    })
  }
  return enCours
}

export async function calculerLignee(porteeId) {
  const p = await db.portees.get(porteeId)
  if (!p) return null
  const mere = await db.objects.get(p.mereId)
  const soeurs = (
    await db.portees.where('mereId').equals(p.mereId).toArray()
  ).sort(
    (a, b) => a.dateNaissance.localeCompare(b.dateNaissance) || a.id - b.id
  )
  const rangPortee = soeurs.findIndex((x) => x.id === p.id) + 1
  const dejaNes = (await db.objects.toArray()).filter(
    (o) => o.porteeId === porteeId
  ).length
  return `${mere?.matricule || '?'}/P${rangPortee}-${dejaNes + 1}`
}