import { EnumDeliveryDurationCalculationType } from './delivery-duration'
import {
  InstanceConfigSettingsOptionsDtoDeliveryDurationCalculationTypeEnum,
  InstanceConfigSettingsDtoDeliveryDurationCalculationTypeEnum,
  InstanceConfigSettingsAdminInputDeliveryDurationCalculationTypeEnum,
} from '../backend-admin-sdk/src/models'

describe('Delivery Duration Calculation Type Enums', () => {
  it('EnumDeliveryDurationCalculationType.OSRM carries the wire value "OSRM"', () => {
    // Verify OSRM enum member is defined with exact string value expected by backend API
    expect(EnumDeliveryDurationCalculationType.OSRM).toBe('OSRM')
  })

  it('SDK options enum values all belong to EnumDeliveryDurationCalculationType', () => {
    const apiOptions = Object.values(
      InstanceConfigSettingsOptionsDtoDeliveryDurationCalculationTypeEnum
    )
    const enumValues = Object.values(EnumDeliveryDurationCalculationType)

    apiOptions.forEach((option) => {
      expect(enumValues).toContain(option)
    })
  })

  it('SDK read DTO and write input enums accept OSRM', () => {
    // Ensure read DTO and write input DTO both include Osrm wire value 'OSRM' for round-tripping
    expect(
      InstanceConfigSettingsDtoDeliveryDurationCalculationTypeEnum.Osrm
    ).toBe('OSRM')
    expect(
      InstanceConfigSettingsAdminInputDeliveryDurationCalculationTypeEnum.Osrm
    ).toBe('OSRM')
  })
})
