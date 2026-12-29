import type { Property } from './types'

/** Suites or floors one of your companies rents in your building, at market rent: its head office, or a second office. */
export interface CompanyUse {
  businessId: string
  suites: number
  /** A second office: the head office is somewhere else. */
  office?: boolean
}

/** Every company of yours with space in this building. */
export const usesOf = (p: Property): CompanyUse[] => p.companies ?? []
export const companySuites = (p: Property) => usesOf(p).reduce((sum, u) => sum + u.suites, 0)
/** Suites a company's head office takes here. */
export const suitesFor = (p: Property, businessId: string) => usesOf(p).find((u) => u.businessId === businessId && !u.office)?.suites ?? 0
/** Suites a company's second office takes here. */
export const officeSuitesFor = (p: Property, businessId: string) => usesOf(p).find((u) => u.businessId === businessId && u.office)?.suites ?? 0

/** Sets (or with 0, removes) a company's head office space, or its second office, in a building. */
export function setSuites(p: Property, businessId: string, suites: number, office = false) {
  const rest = usesOf(p).filter((u) => u.businessId !== businessId || !!u.office !== office)
  const next = suites > 0 ? [...rest, office ? { businessId, suites, office } : { businessId, suites }] : rest
  p.companies = next.length ? next : undefined
}

/** Older saves kept one company per building. */
export function upgradeCompanyUse(p: Property & { companyUse?: CompanyUse }) {
  if (p.companyUse) {
    p.companies = [p.companyUse]
    delete p.companyUse
  }
}
