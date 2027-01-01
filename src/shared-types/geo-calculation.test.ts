import { EnumGeoCalculationType } from './geo-calculation'
import {
  InstanceConfigSettingsOptionsDtoGeoCalculationTypeEnum,
  InstanceConfigSettingsDtoGeoCalculationTypeEnum,
  InstanceConfigSettingsAdminInputGeoCalculationTypeEnum,
} from '../backend-admin-sdk/src/models'

describe('Geo Calculation Type Enums', () => {
  it('EnumGeoCalculationType.OSRM carries the wire value "OSRM"', () => {
    // Verify OSRM enum member is defined with exact string value expected by backend API
    expect(EnumGeoCalculationType.OSRM).toBe('OSRM')
  })

  it('SDK options enum values all belong to EnumGeoCalculationType', () => {
    const apiOptions = Object.values(
      InstanceConfigSettingsOptionsDtoGeoCalculationTypeEnum
    )
    const enumValues = Object.values(EnumGeoCalculationType)

    apiOptions.forEach((option) => {
      expect(enumValues).toContain(option)
    })
  })

  it('SDK read DTO and write input enums accept OSRM', () => {
    // Ensure read DTO and write input DTO both include Osrm wire value 'OSRM' for round-tripping
    expect(InstanceConfigSettingsDtoGeoCalculationTypeEnum.Osrm).toBe('OSRM')
    expect(InstanceConfigSettingsAdminInputGeoCalculationTypeEnum.Osrm).toBe(
      'OSRM'
    )
  })
})
