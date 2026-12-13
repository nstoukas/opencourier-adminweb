// Spec 0077 (row 271, adminweb half), AC-6: every map credits OpenStreetMap's contributors and Protomaps,
// each linked, after Leaflet's own prefix (which Leaflet adds itself).
import { COOP_MAP_ATTRIBUTION } from './mapAttribution'

describe('mapAttribution (spec 0077, AC-6)', () => {
  it('reads "© OpenStreetMap contributors · Protomaps", each linked to its page', () => {
    const holder = document.createElement('div')
    holder.innerHTML = COOP_MAP_ATTRIBUTION

    const links = Array.from(holder.querySelectorAll('a'))
    expect(links).toHaveLength(2)
    expect(links[0]?.textContent).toBe('© OpenStreetMap contributors')
    expect(links[0]?.getAttribute('href')).toBe('https://www.openstreetmap.org/copyright')
    expect(links[1]?.textContent).toBe('Protomaps')
    expect(links[1]?.getAttribute('href')).toBe('https://protomaps.com')
    expect(holder.textContent).toBe('© OpenStreetMap contributors · Protomaps')
  })

  it('does not repeat Leaflet own prefix (Leaflet adds it before this credit)', () => {
    expect(COOP_MAP_ATTRIBUTION).not.toMatch(/Leaflet/)
  })
})
