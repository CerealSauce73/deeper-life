import type { Gender } from './types'
import type { Rng } from './rng'

const FIRST: Record<Gender, string[]> = {
  male: ['James', 'Liam', 'Noah', 'Mateo', 'Elijah', 'Lucas', 'Henry', 'Theo', 'Marcus', 'Diego', 'Owen', 'Caleb', 'Isaac', 'Andre', 'Kai', 'Samuel'],
  female: ['Olivia', 'Emma', 'Ava', 'Sofia', 'Mia', 'Isabella', 'Amara', 'Chloe', 'Layla', 'Nora', 'Zoe', 'Grace', 'Maya', 'Elena', 'Hazel', 'Leah'],
}

const LAST = ['Silva', 'Johnson', 'Garcia', 'Nguyen', 'Brown', 'Okafor', 'Miller', 'Patel', 'Rossi', 'Kim', 'Walker', 'Lopez', 'Bennett', 'Murphy', 'Reyes', 'Hughes']

export function randomFirstName(rng: Rng, gender: Gender): string {
  return rng.pick(FIRST[gender])
}

export function randomLastName(rng: Rng): string {
  return rng.pick(LAST)
}
