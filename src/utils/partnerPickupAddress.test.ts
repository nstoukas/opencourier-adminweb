import {
  buildPickupFormattedAddress,
  formatPickupAddressForDisplay,
  mapLocationToPickupFormValues,
} from './partnerPickupAddress'
import type { LocationAdminDto } from '../backend-admin-sdk/src/models'

// Fixture matching opencourier-backend/scripts/seedPartnerPickupLocation.ts
const volosFixtureLocation = {
  id: 'loc_volos_1',
  street: 'Ermou',
  houseNumber: '120',
  city: 'Volos',
  state: 'Thessaly',
  zipCode: '38221',
  countryCode: 'GR' as any,
  latitude: 39.3628,
  longitude: 22.9435,
  formattedAddress: 'Ermou 120, Volos, Thessaly, 38221 GR',
  createdAt: new Date('2026-01-01T00:00:00Z'),
  stateCode: null,
} as unknown as LocationAdminDto

describe('partnerPickupAddress utilities', () => {
  describe('buildPickupFormattedAddress', () => {
    it('formats a complete address input into a formatted address string matching request-web format', () => {
      const formatted = buildPickupFormattedAddress({
        street: 'Ermou',
        houseNumber: '120',
        city: 'Volos',
        state: 'Thessaly',
        zipCode: '38221',
        countryCode: 'GR',
      })

      // Assert literal match with opencourier-request-web buildManualRequestFormattedAddress
      expect(formatted).toBe('Ermou 120, Volos, Thessaly, 38221 GR')
    })

    it('keeps the house number even when the street text already holds it', () => {
      const formatted = buildPickupFormattedAddress({
        street: '120 Ermou',
        houseNumber: '120',
        city: 'Volos',
        state: 'Thessaly',
        zipCode: '38221',
        countryCode: 'GR',
      })

      expect(formatted).toBe('120 Ermou 120, Volos, Thessaly, 38221 GR')
    })

    // Row 280, the operator's rule: a house number is never dropped, showing it twice is better than missing.
    // it.each runs the same test once per row of the table.
    it.each([
      ['28ης Οκτωβρίου', '2', '28ης Οκτωβρίου 2'],
      ['25 Μαρτίου', '25', '25 Μαρτίου 25'],
      ['Ερμού', '12Α', 'Ερμού 12Α'],
      ['3α Παρόδου', '3Α', '3α Παρόδου 3Α'],
      ['Πάροδος 3', '3', 'Πάροδος 3 3'],
      ['  28ης Οκτωβρίου ', ' 2 ', '28ης Οκτωβρίου 2'],
    ])('street %j with number %j gives "%s" before the town', (street, houseNumber, streetLine) => {
      const formatted = buildPickupFormattedAddress({
        street,
        houseNumber,
        city: 'Βόλος',
        state: 'Θεσσαλία',
        zipCode: '38221',
        countryCode: 'GR',
      })

      expect(formatted).toBe(`${streetLine}, Βόλος, Θεσσαλία, 38221 GR`)
    })

    it.each([undefined, null, '', '   '])('shows the street alone, with no trailing space, when the number is %j', (houseNumber) => {
      expect(buildPickupFormattedAddress({ street: '25 Μαρτίου', houseNumber, city: 'Βόλος' })).toBe('25 Μαρτίου, Βόλος')
    })

    it.each([undefined, null, '', '   '])('shows the number alone when the street is %j', (street) => {
      expect(buildPickupFormattedAddress({ street, houseNumber: '12Α', city: 'Βόλος' })).toBe('12Α, Βόλος')
    })

    it('handles missing state and zipCode cleanly without dangling commas', () => {
      const formatted = buildPickupFormattedAddress({
        street: 'Ermou',
        houseNumber: '120',
        city: 'Volos',
        state: null,
        zipCode: '',
        countryCode: 'GR',
      })

      expect(formatted).toBe('Ermou 120, Volos, GR')
    })
  })

  describe('formatPickupAddressForDisplay', () => {
    it('returns stored formattedAddress verbatim when set', () => {
      const customLocation: LocationAdminDto = {
        ...volosFixtureLocation,
        formattedAddress: 'Custom Stored Address Line',
      }

      expect(formatPickupAddressForDisplay(customLocation)).toBe('Custom Stored Address Line')
    })

    it.each([null, '   '])('builds the line with its house number when the stored full address is %j', (formattedAddress) => {
      const location = {
        ...volosFixtureLocation,
        street: '28ης Οκτωβρίου',
        houseNumber: '2',
        formattedAddress,
      } as LocationAdminDto

      expect(formatPickupAddressForDisplay(location)).toBe('28ης Οκτωβρίου 2, Volos, Thessaly, 38221 GR')
    })

    it('returns em dash "—" when location is null or empty', () => {
      expect(formatPickupAddressForDisplay(null)).toBe('—')
    })
  })

  describe('mapLocationToPickupFormValues', () => {
    it('maps location DTO fields to string form values without precision loss', () => {
      const formValues = mapLocationToPickupFormValues(volosFixtureLocation)

      // Single toEqual asserting exact string values for all form fields
      expect(formValues).toEqual({
        street: 'Ermou',
        houseNumber: '120',
        city: 'Volos',
        state: 'Thessaly',
        zipCode: '38221',
        countryCode: 'GR',
        latitude: '39.3628',
        longitude: '22.9435',
      })
    })

    it('returns default empty string fields and countryCode "GR" when location is null', () => {
      // Form must hold countryCode: 'GR' when location is null so form value matches dropdown display
      const formValues = mapLocationToPickupFormValues(null)

      expect(formValues).toEqual({
        street: '',
        houseNumber: '',
        city: '',
        state: '',
        zipCode: '',
        countryCode: 'GR',
        latitude: '',
        longitude: '',
      })
    })

    it('preserves non-GR countryCode verbatim from stored location', () => {
      // Proves removing redundant nullish coalesce does not hard-code GR for existing non-GR locations
      const usLocation = {
        ...volosFixtureLocation,
        countryCode: 'US' as any,
      }
      const formValues = mapLocationToPickupFormValues(usLocation)

      expect(formValues.countryCode).toBe('US')
    })
  })
})
