import {
  InstanceConfigSettingsAdminInputFromJSON,
  InstanceConfigSettingsAdminInputToJSON,
} from './InstanceConfigSettingsAdminInput'
import {
  InstanceConfigSettingsDtoFromJSON,
  InstanceConfigSettingsDtoToJSON,
} from './InstanceConfigSettingsDto'
import {
  DeliveryAdminDtoFromJSON,
  DeliveryAdminDtoToJSON,
} from './DeliveryAdminDto'
import {
  DeliveryEventAdminDtoFromJSON,
  DeliveryEventAdminDtoToJSON,
} from './DeliveryEventAdminDto'

describe('InstanceConfigSettings SDK serialization guards', () => {
  describe('InstanceConfigSettingsAdminInput (request payload whitelist guard - AC-5)', () => {
    it('preserves quoteRatePerDistanceUnit, quoteBaseFee, and reassignment payout fields in ToJSON serialization', () => {
      // Load-bearing test guard: InstanceConfigSettingsAdminInputToJSON must copy these fields
      // so they are not silently dropped when building HTTP POST request bodies.
      const input = {
        quoteRatePerDistanceUnit: 150,
        quoteBaseFee: 200,
        reassignmentPayoutPolicies: { FULL_COMPENSATION: 100, HALF_COMPENSATION: 50 },
        reassignmentPayoutDefaultPolicy: 'FULL_COMPENSATION',
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)

      expect(json).toBeDefined()
      expect(json.quoteRatePerDistanceUnit).toBe(150)
      expect(json.quoteBaseFee).toBe(200)
      expect(json.reassignmentPayoutPolicies).toEqual({
        FULL_COMPENSATION: 100,
        HALF_COMPENSATION: 50,
      })
      expect(json.reassignmentPayoutDefaultPolicy).toBe('FULL_COMPENSATION')
    })

    it('carries quoteBaseFee (0 stays 0) and does not serialize defaultMinimumCourierPay (AC-5)', () => {
      const inputWithZero = {
        quoteBaseFee: 0,
      } as any

      const json = InstanceConfigSettingsAdminInputToJSON(inputWithZero)
      expect(json.quoteBaseFee).toBe(0)
      expect(json).not.toHaveProperty('defaultMinimumCourierPay')
    })

    it('round-trips quoteRatePerDistanceUnit and quoteBaseFee through FromJSON and ToJSON', () => {
      const originalJson = {
        quoteRatePerDistanceUnit: 200,
        quoteBaseFee: 200,
        reassignmentPayoutPolicies: { CUSTOM_POLICY: 75 },
        reassignmentPayoutDefaultPolicy: 'CUSTOM_POLICY',
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.quoteRatePerDistanceUnit).toBe(200)
      expect(model.quoteBaseFee).toBe(200)
      expect(model.reassignmentPayoutPolicies).toEqual({ CUSTOM_POLICY: 75 })
      expect(model.reassignmentPayoutDefaultPolicy).toBe('CUSTOM_POLICY')

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.quoteRatePerDistanceUnit).toBe(200)
      expect(serialized.quoteBaseFee).toBe(200)
      expect(serialized.reassignmentPayoutPolicies).toEqual({ CUSTOM_POLICY: 75 })
      expect(serialized.reassignmentPayoutDefaultPolicy).toBe('CUSTOM_POLICY')
      expect(serialized).not.toHaveProperty('defaultMinimumCourierPay')
    })

    it('preserves offerExpiryEnabled, offerExpirySeconds, and noCourierRetrySeconds in ToJSON (AC-10)', () => {
      // Load-bearing test guard: without these fields in ToJSON, the SDK silently drops them
      // and the save reports success for a change never sent.
      const input = {
        offerExpiryEnabled: true,
        offerExpirySeconds: 60,
        noCourierRetrySeconds: 30,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.offerExpiryEnabled).toBe(true)
      expect(json.offerExpirySeconds).toBe(60)
      expect(json.noCourierRetrySeconds).toBe(30)

      // Ensure false is also preserved and not dropped
      const inputDisabled = {
        offerExpiryEnabled: false,
        offerExpirySeconds: 120,
        noCourierRetrySeconds: 45,
      }
      const jsonDisabled = InstanceConfigSettingsAdminInputToJSON(inputDisabled)
      expect(jsonDisabled.offerExpiryEnabled).toBe(false)
      expect(jsonDisabled.offerExpirySeconds).toBe(120)
      expect(jsonDisabled.noCourierRetrySeconds).toBe(45)
    })

    it('round-trips offer expiry settings through FromJSON and ToJSON (AC-10)', () => {
      const originalJson = {
        offerExpiryEnabled: true,
        offerExpirySeconds: 90,
        noCourierRetrySeconds: 20,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.offerExpiryEnabled).toBe(true)
      expect(model.offerExpirySeconds).toBe(90)
      expect(model.noCourierRetrySeconds).toBe(20)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.offerExpiryEnabled).toBe(true)
      expect(serialized.offerExpirySeconds).toBe(90)
      expect(serialized.noCourierRetrySeconds).toBe(20)
    })

    it('preserves offerTimingEnabled, offerLeadMinutes, and offerTimingCandidates in ToJSON (spec 0031, AC-1)', () => {
      // Load-bearing test guard: without these fields in ToJSON, the SDK silently drops them
      // and the save reports success for a change never sent.
      const input = {
        offerTimingEnabled: true,
        offerLeadMinutes: 3,
        offerTimingCandidates: 5,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.offerTimingEnabled).toBe(true)
      expect(json.offerLeadMinutes).toBe(3)
      expect(json.offerTimingCandidates).toBe(5)

      // Ensure false and 0 (valid min for lead minutes) are preserved and not dropped as falsy
      const inputDisabled = {
        offerTimingEnabled: false,
        offerLeadMinutes: 0,
        offerTimingCandidates: 1,
      }
      const jsonDisabled = InstanceConfigSettingsAdminInputToJSON(inputDisabled)
      expect(jsonDisabled.offerTimingEnabled).toBe(false)
      expect(jsonDisabled.offerLeadMinutes).toBe(0)
      expect(jsonDisabled.offerTimingCandidates).toBe(1)

      // Also verify upper range limits: 30 minutes lead time, 20 candidates
      const inputUpper = {
        offerTimingEnabled: true,
        offerLeadMinutes: 30,
        offerTimingCandidates: 20,
      }
      const jsonUpper = InstanceConfigSettingsAdminInputToJSON(inputUpper)
      expect(jsonUpper.offerTimingEnabled).toBe(true)
      expect(jsonUpper.offerLeadMinutes).toBe(30)
      expect(jsonUpper.offerTimingCandidates).toBe(20)
    })

    it('round-trips timed offers settings through FromJSON and ToJSON (spec 0031, AC-1)', () => {
      const originalJson = {
        offerTimingEnabled: true,
        offerLeadMinutes: 10,
        offerTimingCandidates: 8,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.offerTimingEnabled).toBe(true)
      expect(model.offerLeadMinutes).toBe(10)
      expect(model.offerTimingCandidates).toBe(8)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.offerTimingEnabled).toBe(true)
      expect(serialized.offerLeadMinutes).toBe(10)
      expect(serialized.offerTimingCandidates).toBe(8)

      // Round-trip with false and 0
      const zeroJson = {
        offerTimingEnabled: false,
        offerLeadMinutes: 0,
        offerTimingCandidates: 1,
      }
      const zeroModel = InstanceConfigSettingsAdminInputFromJSON(zeroJson)
      expect(zeroModel.offerTimingEnabled).toBe(false)
      expect(zeroModel.offerLeadMinutes).toBe(0)
      expect(zeroModel.offerTimingCandidates).toBe(1)

      const zeroSerialized = InstanceConfigSettingsAdminInputToJSON(zeroModel)
      expect(zeroSerialized.offerTimingEnabled).toBe(false)
      expect(zeroSerialized.offerLeadMinutes).toBe(0)
      expect(zeroSerialized.offerTimingCandidates).toBe(1)
    })

    it('handles undefined timed offers settings in FromJSON and ToJSON (spec 0031, AC-1)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.offerTimingEnabled).toBeUndefined()
      expect(model.offerLeadMinutes).toBeUndefined()
      expect(model.offerTimingCandidates).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.offerTimingEnabled).toBeUndefined()
      expect(serialized.offerLeadMinutes).toBeUndefined()
      expect(serialized.offerTimingCandidates).toBeUndefined()
    })

    it('preserves waitPayEnabled, waitPayFreeMinutes, waitPayCentsPerMinute, and waitLimitMinutes in ToJSON (spec 0033, AC-1)', () => {
      // Load-bearing test guard: without these fields in ToJSON, the SDK silently drops them
      // and the save reports success for a change never sent.
      const input = {
        waitPayEnabled: true,
        waitPayFreeMinutes: 5,
        waitPayCentsPerMinute: 10,
        waitLimitMinutes: 10,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.waitPayEnabled).toBe(true)
      expect(json.waitPayFreeMinutes).toBe(5)
      expect(json.waitPayCentsPerMinute).toBe(10)
      expect(json.waitLimitMinutes).toBe(10)

      // Ensure false and 0 (valid min for free minutes and cents per minute) are preserved and not dropped as falsy
      const inputDisabled = {
        waitPayEnabled: false,
        waitPayFreeMinutes: 0,
        waitPayCentsPerMinute: 0,
        waitLimitMinutes: 1,
      }
      const jsonDisabled = InstanceConfigSettingsAdminInputToJSON(inputDisabled)
      expect(jsonDisabled.waitPayEnabled).toBe(false)
      expect(jsonDisabled.waitPayFreeMinutes).toBe(0)
      expect(jsonDisabled.waitPayCentsPerMinute).toBe(0)
      expect(jsonDisabled.waitLimitMinutes).toBe(1)

      // Also verify upper range limits: 60 free minutes, 200 cents per minute, 60 wait limit minutes
      const inputUpper = {
        waitPayEnabled: true,
        waitPayFreeMinutes: 60,
        waitPayCentsPerMinute: 200,
        waitLimitMinutes: 60,
      }
      const jsonUpper = InstanceConfigSettingsAdminInputToJSON(inputUpper)
      expect(jsonUpper.waitPayEnabled).toBe(true)
      expect(jsonUpper.waitPayFreeMinutes).toBe(60)
      expect(jsonUpper.waitPayCentsPerMinute).toBe(200)
      expect(jsonUpper.waitLimitMinutes).toBe(60)
    })

    it('round-trips restaurant delay settings through FromJSON and ToJSON (spec 0033, AC-1)', () => {
      const originalJson = {
        waitPayEnabled: true,
        waitPayFreeMinutes: 5,
        waitPayCentsPerMinute: 15,
        waitLimitMinutes: 12,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.waitPayEnabled).toBe(true)
      expect(model.waitPayFreeMinutes).toBe(5)
      expect(model.waitPayCentsPerMinute).toBe(15)
      expect(model.waitLimitMinutes).toBe(12)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.waitPayEnabled).toBe(true)
      expect(serialized.waitPayFreeMinutes).toBe(5)
      expect(serialized.waitPayCentsPerMinute).toBe(15)
      expect(serialized.waitLimitMinutes).toBe(12)

      // Round-trip with false and 0
      const zeroJson = {
        waitPayEnabled: false,
        waitPayFreeMinutes: 0,
        waitPayCentsPerMinute: 0,
        waitLimitMinutes: 1,
      }
      const zeroModel = InstanceConfigSettingsAdminInputFromJSON(zeroJson)
      expect(zeroModel.waitPayEnabled).toBe(false)
      expect(zeroModel.waitPayFreeMinutes).toBe(0)
      expect(zeroModel.waitPayCentsPerMinute).toBe(0)
      expect(zeroModel.waitLimitMinutes).toBe(1)

      const zeroSerialized = InstanceConfigSettingsAdminInputToJSON(zeroModel)
      expect(zeroSerialized.waitPayEnabled).toBe(false)
      expect(zeroSerialized.waitPayFreeMinutes).toBe(0)
      expect(zeroSerialized.waitPayCentsPerMinute).toBe(0)
      expect(zeroSerialized.waitLimitMinutes).toBe(1)
    })

    it('handles undefined restaurant delay settings in FromJSON and ToJSON (spec 0033, AC-1)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.waitPayEnabled).toBeUndefined()
      expect(model.waitPayFreeMinutes).toBeUndefined()
      expect(model.waitPayCentsPerMinute).toBeUndefined()
      expect(model.waitLimitMinutes).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.waitPayEnabled).toBeUndefined()
      expect(serialized.waitPayFreeMinutes).toBeUndefined()
      expect(serialized.waitPayCentsPerMinute).toBeUndefined()
      expect(serialized.waitLimitMinutes).toBeUndefined()
    })

    it('preserves savedCustomerRetentionMonths in ToJSON serialization (spec 0005, AC-7)', () => {
      // Load-bearing test guard: without savedCustomerRetentionMonths in ToJSON, the SDK silently drops
      // it and the save reports success for a change never sent.
      const input = {
        savedCustomerRetentionMonths: 12,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.savedCustomerRetentionMonths).toBe(12)
    })

    it('round-trips savedCustomerRetentionMonths through FromJSON and ToJSON (spec 0005, AC-7)', () => {
      const originalJson = {
        savedCustomerRetentionMonths: 24,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.savedCustomerRetentionMonths).toBe(24)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.savedCustomerRetentionMonths).toBe(24)
    })

    it('preserves restaurantHistoryDays in ToJSON serialization (spec 0017, AC-1)', () => {
      // Load-bearing test guard: without restaurantHistoryDays in ToJSON, the SDK silently drops
      // it and the save reports success for a change never sent.
      const input = {
        restaurantHistoryDays: 30,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.restaurantHistoryDays).toBe(30)
    })

    it('round-trips restaurantHistoryDays through FromJSON and ToJSON (spec 0017, AC-1)', () => {
      const originalJson = {
        restaurantHistoryDays: 14,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.restaurantHistoryDays).toBe(14)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.restaurantHistoryDays).toBe(14)
    })

    it('handles undefined restaurantHistoryDays in FromJSON and ToJSON', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.restaurantHistoryDays).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.restaurantHistoryDays).toBeUndefined()
    })

    it('preserves handBackSeconds in ToJSON serialization, including 0 (spec 0020, AC-2)', () => {
      // Load-bearing test guard: without handBackSeconds in ToJSON, the SDK silently drops
      // it and the save reports success for a setting never sent to the backend.
      const input = {
        handBackSeconds: 60,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.handBackSeconds).toBe(60)

      // 0 is the off switch and must be preserved (not dropped as falsy)
      const inputZero = {
        handBackSeconds: 0,
      }

      const jsonZero = InstanceConfigSettingsAdminInputToJSON(inputZero)
      expect(jsonZero.handBackSeconds).toBe(0)
    })

    it('round-trips handBackSeconds through FromJSON and ToJSON (spec 0020, AC-2)', () => {
      const originalJson = {
        handBackSeconds: 45,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.handBackSeconds).toBe(45)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.handBackSeconds).toBe(45)

      const zeroModel = InstanceConfigSettingsAdminInputFromJSON({
        handBackSeconds: 0,
      })
      expect(zeroModel.handBackSeconds).toBe(0)

      const zeroSerialized = InstanceConfigSettingsAdminInputToJSON(zeroModel)
      expect(zeroSerialized.handBackSeconds).toBe(0)
    })

    it('handles undefined handBackSeconds in FromJSON and ToJSON (spec 0020, AC-2)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.handBackSeconds).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.handBackSeconds).toBeUndefined()
    })

    it('preserves offerSkipMinutes in ToJSON serialization (row 144)', () => {
      // Load-bearing test guard: without offerSkipMinutes in ToJSON, the SDK silently drops
      // it and the save reports success for a setting never sent to the backend.
      const input = {
        offerSkipMinutes: 20,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.offerSkipMinutes).toBe(20)
    })

    it('round-trips offerSkipMinutes through FromJSON and ToJSON (row 144)', () => {
      const originalJson = {
        offerSkipMinutes: 45,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.offerSkipMinutes).toBe(45)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.offerSkipMinutes).toBe(45)
    })

    it('handles undefined offerSkipMinutes in FromJSON and ToJSON (row 144)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.offerSkipMinutes).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.offerSkipMinutes).toBeUndefined()
    })

    it('preserves stackPairBlockMinutes in ToJSON serialization, including 0 (row 147)', () => {
      // Load-bearing test guard: without stackPairBlockMinutes in ToJSON, the SDK silently drops
      // it and the save reports success for a setting never sent to the backend.
      const input = {
        stackPairBlockMinutes: 20,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.stackPairBlockMinutes).toBe(20)

      const inputZero = {
        stackPairBlockMinutes: 0,
      }
      const jsonZero = InstanceConfigSettingsAdminInputToJSON(inputZero)
      expect(jsonZero.stackPairBlockMinutes).toBe(0)
    })

    it('round-trips stackPairBlockMinutes through FromJSON and ToJSON (row 147)', () => {
      const originalJson = {
        stackPairBlockMinutes: 45,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.stackPairBlockMinutes).toBe(45)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.stackPairBlockMinutes).toBe(45)
    })

    it('handles undefined stackPairBlockMinutes in FromJSON and ToJSON (row 147)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.stackPairBlockMinutes).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.stackPairBlockMinutes).toBeUndefined()
    })

    it('preserves arrivalRadiusMetres in ToJSON serialization, including 0 (spec 0021, AC-11)', () => {
      // Load-bearing test guard: without arrivalRadiusMetres in ToJSON, the SDK silently drops
      // it and the save reports success for a setting never sent to the backend.
      const input = {
        arrivalRadiusMetres: 80,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.arrivalRadiusMetres).toBe(80)

      // 0 is the off switch and must be preserved (not dropped as falsy)
      const inputZero = {
        arrivalRadiusMetres: 0,
      }

      const jsonZero = InstanceConfigSettingsAdminInputToJSON(inputZero)
      expect(jsonZero.arrivalRadiusMetres).toBe(0)
    })

    it('round-trips arrivalRadiusMetres through FromJSON and ToJSON (spec 0021, AC-11)', () => {
      const originalJson = {
        arrivalRadiusMetres: 50,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.arrivalRadiusMetres).toBe(50)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.arrivalRadiusMetres).toBe(50)

      const zeroModel = InstanceConfigSettingsAdminInputFromJSON({
        arrivalRadiusMetres: 0,
      })
      expect(zeroModel.arrivalRadiusMetres).toBe(0)

      const zeroSerialized = InstanceConfigSettingsAdminInputToJSON(zeroModel)
      expect(zeroSerialized.arrivalRadiusMetres).toBe(0)
    })

    it('preserves sosLocationRetentionDays in ToJSON serialization (spec 0022, AC-11)', () => {
      // Load-bearing test guard: without sosLocationRetentionDays in ToJSON, the SDK silently drops
      // it and the save reports success for a change never sent.
      const input = {
        sosLocationRetentionDays: 30,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.sosLocationRetentionDays).toBe(30)
    })

    it('round-trips sosLocationRetentionDays through FromJSON and ToJSON (spec 0022, AC-11)', () => {
      const originalJson = {
        sosLocationRetentionDays: 14,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.sosLocationRetentionDays).toBe(14)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.sosLocationRetentionDays).toBe(14)
    })

    it('handles undefined sosLocationRetentionDays in FromJSON and ToJSON (spec 0022, AC-11)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.sosLocationRetentionDays).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.sosLocationRetentionDays).toBeUndefined()
    })

    it('handles undefined arrivalRadiusMetres in FromJSON and ToJSON (spec 0021, AC-11)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.arrivalRadiusMetres).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.arrivalRadiusMetres).toBeUndefined()
    })

    it('preserves dispatchPhoneNumber in ToJSON serialization, including empty text (row 72)', () => {
      // Load-bearing test guard: without dispatchPhoneNumber in ToJSON, the SDK silently drops
      // it and the save reports success for a number never sent to the backend.
      const input = {
        dispatchPhoneNumber: '+30 24210 12345',
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.dispatchPhoneNumber).toBe('+30 24210 12345')

      // Empty string must also be preserved so clearing the dispatch line sends ''
      const inputEmpty = {
        dispatchPhoneNumber: '',
      }

      const jsonEmpty = InstanceConfigSettingsAdminInputToJSON(inputEmpty)
      expect(jsonEmpty).toBeDefined()
      expect(jsonEmpty.dispatchPhoneNumber).toBe('')
    })

    it('round-trips dispatchPhoneNumber through FromJSON and ToJSON (row 72)', () => {
      const originalJson = {
        dispatchPhoneNumber: '+302421012345',
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.dispatchPhoneNumber).toBe('+302421012345')

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.dispatchPhoneNumber).toBe('+302421012345')

      // Also round-trip empty string
      const emptyModel = InstanceConfigSettingsAdminInputFromJSON({
        dispatchPhoneNumber: '',
      })
      expect(emptyModel.dispatchPhoneNumber).toBe('')

      const emptySerialized = InstanceConfigSettingsAdminInputToJSON(emptyModel)
      expect(emptySerialized.dispatchPhoneNumber).toBe('')
    })

    it('preserves cancellationPayoutPolicy in ToJSON serialization (spec 0015, AC-4)', () => {
      // Load-bearing test guard: without cancellationPayoutPolicy in ToJSON, the SDK silently drops
      // it and the save reports success for a rule never sent to the backend.
      const input = {
        cancellationPayoutPolicy: 'FULL_COMPENSATION',
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.cancellationPayoutPolicy).toBe('FULL_COMPENSATION')

      const inputHalf = {
        cancellationPayoutPolicy: 'HALF_COMPENSATION',
      }
      const jsonHalf = InstanceConfigSettingsAdminInputToJSON(inputHalf)
      expect(jsonHalf.cancellationPayoutPolicy).toBe('HALF_COMPENSATION')
    })

    it('round-trips cancellationPayoutPolicy through FromJSON and ToJSON (spec 0015, AC-4)', () => {
      const originalJson = {
        cancellationPayoutPolicy: 'SEVENTY_PERCENT',
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.cancellationPayoutPolicy).toBe('SEVENTY_PERCENT')

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.cancellationPayoutPolicy).toBe('SEVENTY_PERCENT')
    })

    it('preserves feePercentageCeiling in ToJSON serialization, including 0 (spec 0041, AC-1)', () => {
      // Load-bearing test guard: without feePercentageCeiling in ToJSON, the SDK silently drops
      // it and the save reports success for a setting never sent to the backend.
      const input = {
        feePercentageCeiling: 25,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.feePercentageCeiling).toBe(25)

      // 0 is valid (0 to 100) and must be preserved (not dropped as falsy)
      const inputZero = {
        feePercentageCeiling: 0,
      }
      const jsonZero = InstanceConfigSettingsAdminInputToJSON(inputZero)
      expect(jsonZero.feePercentageCeiling).toBe(0)
    })

    it('round-trips feePercentageCeiling through FromJSON and ToJSON (spec 0041, AC-1)', () => {
      const originalJson = {
        feePercentageCeiling: 30,
      }

      const model = InstanceConfigSettingsAdminInputFromJSON(originalJson)
      expect(model.feePercentageCeiling).toBe(30)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.feePercentageCeiling).toBe(30)

      // Round-trip with 0
      const zeroModel = InstanceConfigSettingsAdminInputFromJSON({
        feePercentageCeiling: 0,
      })
      expect(zeroModel.feePercentageCeiling).toBe(0)

      const zeroSerialized = InstanceConfigSettingsAdminInputToJSON(zeroModel)
      expect(zeroSerialized.feePercentageCeiling).toBe(0)
    })

    it('handles undefined feePercentageCeiling in FromJSON and ToJSON (spec 0041, AC-1)', () => {
      const model = InstanceConfigSettingsAdminInputFromJSON({})
      expect(model.feePercentageCeiling).toBeUndefined()

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.feePercentageCeiling).toBeUndefined()
    })
  })

  describe('InstanceConfigSettingsDto (response deserialization guard - AC-5)', () => {
    it('deserializes quoteBaseFee as 0 when backend sends 0 (AC-5)', () => {
      const json = {
        courierMatcherType: 'NEAREST_COURIER',
        quoteCalculationType: 'BY_DISTANCE',
        geoCalculationType: 'HAVERSINE',
        deliveryDurationCalculationType: 'SIMPLE',
        courierCompensationCalculationType: 'FROM_QUOTE_FROM',
        defaultDietaryRestrictions: 'NONE',
        distanceUnit: 'KILOMETERS',
        currency: 'EUR',
        maxAssignmentDistance: 20,
        maxDriftDistance: 5,
        quoteExpirationMinutes: 15,
        feePercentageAmount: 10,
        quoteRatePerDistanceUnit: 0,
        quoteBaseFee: 0,
        defaultCourierPayRate: 250,
        defaultMaxWorkingHours: 8,
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.quoteBaseFee).toBe(0)
      expect(dto).not.toHaveProperty('defaultMinimumCourierPay')
    })

    it('deserializes quoteBaseFee as null when key is absent in backend response', () => {
      // 0 and null must not collapse: absent key means "no row configured" while 0 is a 0 base fee
      const json = {
        courierMatcherType: 'NEAREST_COURIER',
        quoteCalculationType: 'BY_DISTANCE',
        geoCalculationType: 'HAVERSINE',
        deliveryDurationCalculationType: 'SIMPLE',
        courierCompensationCalculationType: 'FROM_QUOTE_FROM',
        defaultDietaryRestrictions: 'NONE',
        distanceUnit: 'KILOMETERS',
        currency: 'EUR',
        maxAssignmentDistance: 20,
        maxDriftDistance: 5,
        quoteExpirationMinutes: 15,
        feePercentageAmount: 10,
        defaultCourierPayRate: 250,
        defaultMaxWorkingHours: 8,
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.quoteBaseFee).toBeNull()
      expect(dto).not.toHaveProperty('defaultMinimumCourierPay')
    })

    it('serializes DTO carrying quoteBaseFee back to JSON without defaultMinimumCourierPay', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        courierMatcherType: 'NEAREST_COURIER',
        quoteCalculationType: 'BY_DISTANCE',
        geoCalculationType: 'HAVERSINE',
        deliveryDurationCalculationType: 'SIMPLE',
        courierCompensationCalculationType: 'FROM_QUOTE_FROM',
        defaultDietaryRestrictions: 'NONE',
        distanceUnit: 'KILOMETERS',
        currency: 'EUR',
        maxAssignmentDistance: 20,
        maxDriftDistance: 5,
        quoteExpirationMinutes: 15,
        feePercentageAmount: 10,
        quoteRatePerDistanceUnit: 150,
        quoteBaseFee: 200,
        defaultCourierPayRate: 250,
        defaultMaxWorkingHours: 8,
        details: {},
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.quoteBaseFee).toBe(200)
      expect(json).not.toHaveProperty('defaultMinimumCourierPay')
    })

    it('deserializes offerExpiryEnabled, offerExpirySeconds, and noCourierRetrySeconds when present (AC-10)', () => {
      const json = {
        details: {},
        offerExpiryEnabled: true,
        offerExpirySeconds: 45,
        noCourierRetrySeconds: 25,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.offerExpiryEnabled).toBe(true)
      expect(dto.offerExpirySeconds).toBe(45)
      expect(dto.noCourierRetrySeconds).toBe(25)
    })

    it('deserializes offer expiry fields as null when keys are absent in backend response (AC-10)', () => {
      // Missing keys mean "not sent" (older backend) rather than false/0, so the page can distinguish
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.offerExpiryEnabled).toBeNull()
      expect(dto.offerExpirySeconds).toBeNull()
      expect(dto.noCourierRetrySeconds).toBeNull()
    })

    it('serializes DTO carrying offer expiry fields back to JSON (AC-10)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        offerExpiryEnabled: false,
        offerExpirySeconds: 60,
        noCourierRetrySeconds: 30,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.offerExpiryEnabled).toBe(false)
      expect(json.offerExpirySeconds).toBe(60)
      expect(json.noCourierRetrySeconds).toBe(30)
    })

    it('deserializes offerTimingEnabled, offerLeadMinutes, and offerTimingCandidates when present (spec 0031, AC-1)', () => {
      const json = {
        details: {},
        offerTimingEnabled: true,
        offerLeadMinutes: 3,
        offerTimingCandidates: 5,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.offerTimingEnabled).toBe(true)
      expect(dto.offerLeadMinutes).toBe(3)
      expect(dto.offerTimingCandidates).toBe(5)

      const jsonDisabled = {
        details: {},
        offerTimingEnabled: false,
        offerLeadMinutes: 0,
        offerTimingCandidates: 1,
      }

      const dtoDisabled = InstanceConfigSettingsDtoFromJSON(jsonDisabled)
      expect(dtoDisabled.offerTimingEnabled).toBe(false)
      expect(dtoDisabled.offerLeadMinutes).toBe(0)
      expect(dtoDisabled.offerTimingCandidates).toBe(1)
    })

    it('deserializes timed offers fields as null when keys are absent in backend response (spec 0031, AC-1)', () => {
      // Missing keys mean "not sent" (older backend) rather than false/0, so the page can distinguish
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.offerTimingEnabled).toBeNull()
      expect(dto.offerLeadMinutes).toBeNull()
      expect(dto.offerTimingCandidates).toBeNull()
    })

    it('serializes DTO carrying timed offers fields back to JSON (spec 0031, AC-1)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        offerTimingEnabled: false,
        offerLeadMinutes: 0,
        offerTimingCandidates: 5,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.offerTimingEnabled).toBe(false)
      expect(json.offerLeadMinutes).toBe(0)
      expect(json.offerTimingCandidates).toBe(5)
    })

    it('deserializes waitPayEnabled, waitPayFreeMinutes, waitPayCentsPerMinute, and waitLimitMinutes when present (spec 0033, AC-1)', () => {
      const json = {
        details: {},
        waitPayEnabled: true,
        waitPayFreeMinutes: 5,
        waitPayCentsPerMinute: 10,
        waitLimitMinutes: 10,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.waitPayEnabled).toBe(true)
      expect(dto.waitPayFreeMinutes).toBe(5)
      expect(dto.waitPayCentsPerMinute).toBe(10)
      expect(dto.waitLimitMinutes).toBe(10)

      const jsonDisabled = {
        details: {},
        waitPayEnabled: false,
        waitPayFreeMinutes: 0,
        waitPayCentsPerMinute: 0,
        waitLimitMinutes: 1,
      }

      const dtoDisabled = InstanceConfigSettingsDtoFromJSON(jsonDisabled)
      expect(dtoDisabled.waitPayEnabled).toBe(false)
      expect(dtoDisabled.waitPayFreeMinutes).toBe(0)
      expect(dtoDisabled.waitPayCentsPerMinute).toBe(0)
      expect(dtoDisabled.waitLimitMinutes).toBe(1)
    })

    it('deserializes restaurant delay fields as null when keys are absent in backend response (spec 0033, AC-1)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.waitPayEnabled).toBeNull()
      expect(dto.waitPayFreeMinutes).toBeNull()
      expect(dto.waitPayCentsPerMinute).toBeNull()
      expect(dto.waitLimitMinutes).toBeNull()
    })

    it('serializes DTO carrying restaurant delay fields back to JSON (spec 0033, AC-1)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        waitPayEnabled: false,
        waitPayFreeMinutes: 0,
        waitPayCentsPerMinute: 0,
        waitLimitMinutes: 1,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.waitPayEnabled).toBe(false)
      expect(json.waitPayFreeMinutes).toBe(0)
      expect(json.waitPayCentsPerMinute).toBe(0)
      expect(json.waitLimitMinutes).toBe(1)
    })

    it('deserializes savedCustomerRetentionMonths when present (spec 0005, AC-7)', () => {
      const json = {
        details: {},
        savedCustomerRetentionMonths: 18,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.savedCustomerRetentionMonths).toBe(18)
    })

    it('deserializes savedCustomerRetentionMonths as null when absent in backend response (spec 0005, AC-7)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.savedCustomerRetentionMonths).toBeNull()
    })

    it('serializes DTO carrying savedCustomerRetentionMonths back to JSON (spec 0005, AC-7)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        savedCustomerRetentionMonths: 12,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.savedCustomerRetentionMonths).toBe(12)
    })

    it('deserializes restaurantHistoryDays when present (spec 0017, AC-1)', () => {
      const json = {
        details: {},
        restaurantHistoryDays: 30,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.restaurantHistoryDays).toBe(30)
    })

    it('deserializes restaurantHistoryDays as null when absent in backend response (spec 0017, AC-1)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.restaurantHistoryDays).toBeNull()
    })

    it('serializes DTO carrying restaurantHistoryDays back to JSON (spec 0017, AC-1)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        restaurantHistoryDays: 7,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.restaurantHistoryDays).toBe(7)
    })

    it('deserializes handBackSeconds when present, including 0 (spec 0020, AC-2)', () => {
      const json = {
        details: {},
        handBackSeconds: 60,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.handBackSeconds).toBe(60)

      const jsonZero = {
        details: {},
        handBackSeconds: 0,
      }

      const dtoZero = InstanceConfigSettingsDtoFromJSON(jsonZero)
      expect(dtoZero.handBackSeconds).toBe(0)
    })

    it('deserializes handBackSeconds as null when absent in backend response (spec 0020, AC-2)', () => {
      // Missing key means absent in backend, mapped to null so the page can distinguish from 0
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.handBackSeconds).toBeNull()
    })

    it('serializes DTO carrying handBackSeconds back to JSON (spec 0020, AC-2)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        handBackSeconds: 60,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.handBackSeconds).toBe(60)
    })

    it('deserializes offerSkipMinutes when present (row 144)', () => {
      const json = {
        details: {},
        offerSkipMinutes: 20,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.offerSkipMinutes).toBe(20)
    })

    it('deserializes offerSkipMinutes as null when absent in backend response (row 144)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.offerSkipMinutes).toBeNull()
    })

    it('serializes DTO carrying offerSkipMinutes back to JSON (row 144)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        offerSkipMinutes: 20,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.offerSkipMinutes).toBe(20)
    })

    it('deserializes stackPairBlockMinutes when present, including 0 (row 147)', () => {
      const json = {
        details: {},
        stackPairBlockMinutes: 20,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.stackPairBlockMinutes).toBe(20)

      const jsonZero = {
        details: {},
        stackPairBlockMinutes: 0,
      }

      const dtoZero = InstanceConfigSettingsDtoFromJSON(jsonZero)
      expect(dtoZero.stackPairBlockMinutes).toBe(0)
    })

    it('deserializes stackPairBlockMinutes as null when absent in backend response (row 147)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.stackPairBlockMinutes).toBeNull()
    })

    it('serializes DTO carrying stackPairBlockMinutes back to JSON, including 0 (row 147)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        stackPairBlockMinutes: 20,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.stackPairBlockMinutes).toBe(20)

      const dtoZero = InstanceConfigSettingsDtoFromJSON({
        details: {},
        stackPairBlockMinutes: 0,
      })

      const jsonZero = InstanceConfigSettingsDtoToJSON(dtoZero)
      expect(jsonZero.stackPairBlockMinutes).toBe(0)
    })

    it('deserializes arrivalRadiusMetres when present, including 0 (spec 0021, AC-11)', () => {
      const json = {
        details: {},
        arrivalRadiusMetres: 50,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.arrivalRadiusMetres).toBe(50)

      const jsonZero = {
        details: {},
        arrivalRadiusMetres: 0,
      }

      const dtoZero = InstanceConfigSettingsDtoFromJSON(jsonZero)
      expect(dtoZero.arrivalRadiusMetres).toBe(0)
    })

    it('deserializes arrivalRadiusMetres as null when absent in backend response (spec 0021, AC-11)', () => {
      // Missing key means absent in backend, mapped to null
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.arrivalRadiusMetres).toBeNull()
    })

    it('serializes DTO carrying arrivalRadiusMetres back to JSON (spec 0021, AC-11)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        arrivalRadiusMetres: 50,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.arrivalRadiusMetres).toBe(50)
    })

    it('deserializes sosLocationRetentionDays when present (spec 0022, AC-11)', () => {
      const json = {
        details: {},
        sosLocationRetentionDays: 30,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.sosLocationRetentionDays).toBe(30)
    })

    it('deserializes sosLocationRetentionDays as null when absent in backend response (spec 0022, AC-11)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.sosLocationRetentionDays).toBeNull()
    })

    it('serializes DTO carrying sosLocationRetentionDays back to JSON (spec 0022, AC-11)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        sosLocationRetentionDays: 14,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.sosLocationRetentionDays).toBe(14)
    })

    it('deserializes dispatchPhoneNumber when present (row 72)', () => {
      const json = {
        details: {},
        dispatchPhoneNumber: '+302421012345',
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.dispatchPhoneNumber).toBe('+302421012345')
    })

    it('deserializes dispatchPhoneNumber as null when absent in backend response (row 72)', () => {
      // Absent key must read as null, so the page can show an empty input rather than undefined
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.dispatchPhoneNumber).toBeNull()
    })

    it('serializes DTO carrying dispatchPhoneNumber back to JSON (row 72)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        dispatchPhoneNumber: '+302421012345',
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.dispatchPhoneNumber).toBe('+302421012345')
    })

    it('deserializes cancellationPayoutPolicy when present (spec 0015, AC-4)', () => {
      const json = {
        details: {},
        cancellationPayoutPolicy: 'HALF_COMPENSATION',
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.cancellationPayoutPolicy).toBe('HALF_COMPENSATION')
    })

    it('deserializes cancellationPayoutPolicy as null when absent in backend response (spec 0015, AC-4)', () => {
      // Missing key means "no row configured" / "older backend", mapped to null so fallback logic applies
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.cancellationPayoutPolicy).toBeNull()
    })

    it('serializes DTO carrying cancellationPayoutPolicy back to JSON (spec 0015, AC-4)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        cancellationPayoutPolicy: 'FULL_COMPENSATION',
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.cancellationPayoutPolicy).toBe('FULL_COMPENSATION')
    })

    it('deserializes feePercentageCeiling when present, including 0 (spec 0041, AC-1)', () => {
      const json = {
        details: {},
        feePercentageCeiling: 25,
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.feePercentageCeiling).toBe(25)

      const jsonZero = {
        details: {},
        feePercentageCeiling: 0,
      }
      const dtoZero = InstanceConfigSettingsDtoFromJSON(jsonZero)
      expect(dtoZero.feePercentageCeiling).toBe(0)
    })

    it('deserializes feePercentageCeiling as null when absent in backend response (spec 0041, AC-1)', () => {
      const json = {
        details: {},
      }

      const dto = InstanceConfigSettingsDtoFromJSON(json)
      expect(dto.feePercentageCeiling).toBeNull()
    })

    it('serializes DTO carrying feePercentageCeiling back to JSON (spec 0041, AC-1)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        details: {},
        feePercentageCeiling: 30,
      })

      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.feePercentageCeiling).toBe(30)

      const dtoZero = InstanceConfigSettingsDtoFromJSON({
        details: {},
        feePercentageCeiling: 0,
      })
      const jsonZero = InstanceConfigSettingsDtoToJSON(dtoZero)
      expect(jsonZero.feePercentageCeiling).toBe(0)
    })
  })

  describe('DeliveryAdminDto (price breakdown field serializer guard - AC-7)', () => {
    it('keeps baseFee, distanceFee, feePercentage through FromJSON and ToJSON serialization', () => {
      const jsonInput = {
        id: 'del-123',
        status: 'DISPATCHED',
        currencyCode: 'EUR',
        orderTotalValue: 1000,
        totalCost: 338,
        fee: 31,
        totalCompensation: 307,
        baseFee: 200,
        distanceFee: 107,
        feePercentage: 10,
        pickupReadyAt: '2026-07-30T10:00:00Z',
        pickupDeadlineAt: '2026-07-30T10:30:00Z',
        dropoffReadyAt: '2026-07-30T10:15:00Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-07-30T10:45:00Z',
        createdAt: '2026-07-30T09:00:00Z',
        updatedAt: '2026-07-30T09:00:00Z',
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.baseFee).toBe(200)
      expect(dto.distanceFee).toBe(107)
      expect(dto.feePercentage).toBe(10)

      const serialized = DeliveryAdminDtoToJSON(dto)
      expect(serialized.baseFee).toBe(200)
      expect(serialized.distanceFee).toBe(107)
      expect(serialized.feePercentage).toBe(10)
    })

    it('reads missing baseFee, distanceFee, feePercentage keys as null', () => {
      const jsonInput = {
        id: 'del-123',
        status: 'CREATED',
        currencyCode: 'EUR',
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.baseFee).toBeNull()
      expect(dto.distanceFee).toBeNull()
      expect(dto.feePercentage).toBeNull()
    })

    it('keeps offeredAt, offerExpiresAt, matchedCourierName, waitingForCourierSince through FromJSON and ToJSON (AC-11)', () => {
      const jsonInput = {
        id: 'del-123',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
        orderTotalValue: 1000,
        totalCost: 338,
        fee: 31,
        totalCompensation: 307,
        pickupReadyAt: '2026-10-26T10:00:00.000Z',
        pickupDeadlineAt: '2026-10-26T10:30:00.000Z',
        dropoffReadyAt: '2026-10-26T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-10-26T10:45:00.000Z',
        createdAt: '2026-10-26T10:00:00.000Z',
        updatedAt: '2026-10-26T10:00:00.000Z',
        offeredAt: '2026-10-26T10:01:00.000Z',
        offerExpiresAt: '2026-10-26T10:02:00.000Z',
        matchedCourierName: 'Ana Papadopoulou',
        waitingForCourierSince: '2026-10-26T10:00:30.000Z',
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.offeredAt).toEqual(new Date('2026-10-26T10:01:00.000Z'))
      expect(dto.offerExpiresAt).toEqual(new Date('2026-10-26T10:02:00.000Z'))
      expect(dto.matchedCourierName).toBe('Ana Papadopoulou')
      expect(dto.waitingForCourierSince).toEqual(new Date('2026-10-26T10:00:30.000Z'))

      const serialized = DeliveryAdminDtoToJSON(dto)
      expect(serialized.offeredAt).toBe('2026-10-26T10:01:00.000Z')
      expect(serialized.offerExpiresAt).toBe('2026-10-26T10:02:00.000Z')
      expect(serialized.matchedCourierName).toBe('Ana Papadopoulou')
      expect(serialized.waitingForCourierSince).toBe('2026-10-26T10:00:30.000Z')
    })

    it('reads missing offer fields as null (never Invalid Date or 1970)', () => {
      const jsonInput = {
        id: 'del-123',
        status: 'CREATED',
        currencyCode: 'EUR',
        pickupReadyAt: '2026-10-26T10:00:00.000Z',
        pickupDeadlineAt: '2026-10-26T10:30:00.000Z',
        dropoffReadyAt: '2026-10-26T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-10-26T10:45:00.000Z',
        createdAt: '2026-10-26T10:00:00.000Z',
        updatedAt: '2026-10-26T10:00:00.000Z',
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.offeredAt).toBeNull()
      expect(dto.offerExpiresAt).toBeNull()
      expect(dto.matchedCourierName).toBeNull()
      expect(dto.waitingForCourierSince).toBeNull()

      const serialized = DeliveryAdminDtoToJSON(dto)
      expect(serialized.offeredAt).toBeNull()
      expect(serialized.offerExpiresAt).toBeNull()
      expect(serialized.matchedCourierName).toBeNull()
      expect(serialized.waitingForCourierSince).toBeNull()
    })

    it('tolerates undefined dates in DeliveryAdminDtoToJSON (e.g. fixtures created without offer dates - F4)', () => {
      // Regression guard (F4): DeliveryAdminDtoToJSON uses `== null` so undefined dates serialize
      // to null instead of throwing TypeError: Cannot read properties of undefined (reading 'toISOString')
      const baseDto = DeliveryAdminDtoFromJSON({
        id: 'del-undef',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
        orderTotalValue: 1000,
        totalCost: 338,
        fee: 31,
        totalCompensation: 307,
        pickupReadyAt: '2026-10-26T10:00:00.000Z',
        pickupDeadlineAt: '2026-10-26T10:30:00.000Z',
        dropoffReadyAt: '2026-10-26T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-10-26T10:45:00.000Z',
        createdAt: '2026-10-26T10:00:00.000Z',
        updatedAt: '2026-10-26T10:00:00.000Z',
      })

      const dtoWithUndefinedDates = {
        ...baseDto,
        offeredAt: undefined as any,
        offerExpiresAt: undefined as any,
        waitingForCourierSince: undefined as any,
      }

      expect(() => DeliveryAdminDtoToJSON(dtoWithUndefinedDates)).not.toThrow()
      const json = DeliveryAdminDtoToJSON(dtoWithUndefinedDates)
      expect(json.offeredAt).toBeNull()
      expect(json.offerExpiresAt).toBeNull()
      expect(json.waitingForCourierSince).toBeNull()
    })

    it('keeps cancellation fields and partnerCharge through FromJSON and ToJSON serialization (spec 0015, AC-13)', () => {
      const jsonInput = {
        id: 'del-cancelled-1',
        status: 'CANCELED',
        currencyCode: 'EUR',
        orderTotalValue: 1000,
        totalCost: 500,
        fee: 30,
        totalCompensation: 350,
        pickupReadyAt: '2026-11-01T10:00:00.000Z',
        pickupDeadlineAt: '2026-11-01T10:30:00.000Z',
        dropoffReadyAt: '2026-11-01T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-11-01T10:45:00.000Z',
        createdAt: '2026-11-01T09:00:00.000Z',
        updatedAt: '2026-11-01T09:00:00.000Z',
        cancelledBy: 'RESTAURANT',
        cancelledFromStatus: 'PICKED_UP',
        cancelledAt: '2026-11-01T10:00:00.000Z',
        foodOutcome: 'RETURNED',
        foodOutcomeAt: '2026-11-01T10:15:00.000Z',
        partnerCharge: {
          amount: 500,
          currencyCode: 'EUR',
          createdAt: '2026-11-01T10:00:05.000Z',
        },
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.cancelledBy).toBe('RESTAURANT')
      expect(dto.cancelledFromStatus).toBe('PICKED_UP')
      expect(dto.cancelledAt).toEqual(new Date('2026-11-01T10:00:00.000Z'))
      expect(dto.foodOutcome).toBe('RETURNED')
      expect(dto.foodOutcomeAt).toEqual(new Date('2026-11-01T10:15:00.000Z'))
      expect(dto.partnerCharge).toEqual({
        amount: 500,
        currencyCode: 'EUR',
        createdAt: '2026-11-01T10:00:05.000Z',
      })

      const serialized = DeliveryAdminDtoToJSON(dto)
      expect(serialized.cancelledBy).toBe('RESTAURANT')
      expect(serialized.cancelledFromStatus).toBe('PICKED_UP')
      expect(serialized.cancelledAt).toBe('2026-11-01T10:00:00.000Z')
      expect(serialized.foodOutcome).toBe('RETURNED')
      expect(serialized.foodOutcomeAt).toBe('2026-11-01T10:15:00.000Z')
      expect(serialized.partnerCharge).toEqual({
        amount: 500,
        currencyCode: 'EUR',
        createdAt: '2026-11-01T10:00:05.000Z',
      })
    })

    it('reads missing cancellation fields and partnerCharge as null (never undefined or invalid Date) (spec 0015, AC-13)', () => {
      const jsonInput = {
        id: 'del-active',
        status: 'DISPATCHED',
        currencyCode: 'EUR',
        pickupReadyAt: '2026-11-01T10:00:00.000Z',
        pickupDeadlineAt: '2026-11-01T10:30:00.000Z',
        dropoffReadyAt: '2026-11-01T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-11-01T10:45:00.000Z',
        createdAt: '2026-11-01T09:00:00.000Z',
        updatedAt: '2026-11-01T09:00:00.000Z',
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.cancelledBy).toBeNull()
      expect(dto.cancelledFromStatus).toBeNull()
      expect(dto.cancelledAt).toBeNull()
      expect(dto.foodOutcome).toBeNull()
      expect(dto.foodOutcomeAt).toBeNull()
      expect(dto.partnerCharge).toBeNull()

      const serialized = DeliveryAdminDtoToJSON(dto)
      expect(serialized.cancelledBy).toBeNull()
      expect(serialized.cancelledFromStatus).toBeNull()
      expect(serialized.cancelledAt).toBeNull()
      expect(serialized.foodOutcome).toBeNull()
      expect(serialized.foodOutcomeAt).toBeNull()
      expect(serialized.partnerCharge).toBeNull()
    })

    it('tolerates undefined cancellation dates in DeliveryAdminDtoToJSON', () => {
      const baseDto = DeliveryAdminDtoFromJSON({
        id: 'del-cancellation-undef',
        status: 'CANCELED',
        currencyCode: 'EUR',
        pickupReadyAt: '2026-11-01T10:00:00.000Z',
        pickupDeadlineAt: '2026-11-01T10:30:00.000Z',
        dropoffReadyAt: '2026-11-01T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-11-01T10:45:00.000Z',
        createdAt: '2026-11-01T09:00:00.000Z',
        updatedAt: '2026-11-01T09:00:00.000Z',
      })

      const dtoWithUndefinedDates = {
        ...baseDto,
        cancelledAt: undefined as any,
        foodOutcomeAt: undefined as any,
      }

      expect(() => DeliveryAdminDtoToJSON(dtoWithUndefinedDates)).not.toThrow()
      const json = DeliveryAdminDtoToJSON(dtoWithUndefinedDates)
      expect(json.cancelledAt).toBeNull()
      expect(json.foodOutcomeAt).toBeNull()
    })

    it('preserves addOn, addOnExtraKm, addOnExtraMinutes in DeliveryAdminDto FromJSON and ToJSON (spec 0048, row 81, AC-12)', () => {
      const jsonInput = {
        id: 'del-addon',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
        pickupReadyAt: '2026-11-22T10:00:00.000Z',
        pickupDeadlineAt: '2026-11-22T10:30:00.000Z',
        dropoffReadyAt: '2026-11-22T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-11-22T10:45:00.000Z',
        createdAt: '2026-11-22T10:00:00.000Z',
        updatedAt: '2026-11-22T10:00:00.000Z',
        addOn: true,
        addOnExtraKm: 2.1,
        addOnExtraMinutes: 7,
      }

      const dto = DeliveryAdminDtoFromJSON(jsonInput)
      expect(dto.addOn).toBe(true)
      expect(dto.addOnExtraKm).toBe(2.1)
      expect(dto.addOnExtraMinutes).toBe(7)

      const serialized = DeliveryAdminDtoToJSON(dto)
      expect(serialized.addOn).toBe(true)
      expect(serialized.addOnExtraKm).toBe(2.1)
      expect(serialized.addOnExtraMinutes).toBe(7)

      // When absent: addOn defaults to false, addOnExtraKm and addOnExtraMinutes default to null
      const missingDto = DeliveryAdminDtoFromJSON({
        id: 'del-plain',
        status: 'ASSIGNING_COURIER',
        currencyCode: 'EUR',
        pickupReadyAt: '2026-11-22T10:00:00.000Z',
        pickupDeadlineAt: '2026-11-22T10:30:00.000Z',
        dropoffReadyAt: '2026-11-22T10:15:00.000Z',
        dropoffEta: null,
        dropoffDeadlineAt: '2026-11-22T10:45:00.000Z',
        createdAt: '2026-11-22T10:00:00.000Z',
        updatedAt: '2026-11-22T10:00:00.000Z',
      })
      expect(missingDto.addOn).toBe(false)
      expect(missingDto.addOnExtraKm).toBeNull()
      expect(missingDto.addOnExtraMinutes).toBeNull()
    })
  })

  describe('DeliveryEventAdminDto (rider serializer guard - AC-11, Value 5)', () => {
    it('preserves courierId through FromJSON and ToJSON serialization', () => {
      const jsonInput = {
        id: 'ev-1',
        type: 'OFFERED',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: null,
        createdAt: '2026-10-26T10:00:00.000Z',
        courierId: 'courier-123',
      }

      const dto = DeliveryEventAdminDtoFromJSON(jsonInput)
      expect(dto.courierId).toBe('courier-123')

      const serialized = DeliveryEventAdminDtoToJSON(dto)
      expect(serialized.courierId).toBe('courier-123')
    })

    it('reads missing or null courierId as null without error', () => {
      const jsonWithoutCourier = {
        id: 'ev-2',
        type: 'NO_COURIER_AVAILABLE',
        actor: 'SYSTEM',
        eventSource: 'OPENCOURIER',
        oldStatus: 'ASSIGNING_COURIER',
        newStatus: 'ASSIGNING_COURIER',
        transitionSuccessful: true,
        message: null,
        createdAt: '2026-10-26T10:00:00.000Z',
      }

      const dto = DeliveryEventAdminDtoFromJSON(jsonWithoutCourier)
      expect(dto.courierId).toBeNull()

      const serialized = DeliveryEventAdminDtoToJSON(dto)
      expect(serialized.courierId).toBeNull()
    })
  })

  // Spec 0026 (row 77, AC-5): both shift settings, both ways. Without the ToJSON lines a save would drop
  // them before they left the browser.
  describe('Shift settings (spec 0026, AC-5)', () => {
    it('InstanceConfigSettingsAdminInputToJSON keeps shiftsEnabled (false included) and shiftDropNoticeHours (0 included)', () => {
      expect(InstanceConfigSettingsAdminInputToJSON({ shiftsEnabled: true, shiftDropNoticeHours: 24 })).toMatchObject({
        shiftsEnabled: true,
        shiftDropNoticeHours: 24,
      })
      const off = InstanceConfigSettingsAdminInputToJSON({ shiftsEnabled: false, shiftDropNoticeHours: 0 })
      expect(off.shiftsEnabled).toBe(false)
      expect(off.shiftDropNoticeHours).toBe(0)
    })

    it('InstanceConfigSettingsAdminInput round-trips both through FromJSON and ToJSON, and leaves them undefined when absent', () => {
      const parsed = InstanceConfigSettingsAdminInputFromJSON({ shiftsEnabled: true, shiftDropNoticeHours: 168 })
      expect(parsed.shiftsEnabled).toBe(true)
      expect(parsed.shiftDropNoticeHours).toBe(168)
      expect(InstanceConfigSettingsAdminInputToJSON(parsed)).toMatchObject({ shiftsEnabled: true, shiftDropNoticeHours: 168 })

      const empty = InstanceConfigSettingsAdminInputFromJSON({})
      expect(empty.shiftsEnabled).toBeUndefined()
      expect(empty.shiftDropNoticeHours).toBeUndefined()
    })

    it('InstanceConfigSettingsDtoFromJSON reads both (false and 0 kept) and null when absent', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({ shiftsEnabled: false, shiftDropNoticeHours: 0 })
      expect(dto.shiftsEnabled).toBe(false)
      expect(dto.shiftDropNoticeHours).toBe(0)

      const missing = InstanceConfigSettingsDtoFromJSON({})
      expect(missing.shiftsEnabled).toBeNull()
      expect(missing.shiftDropNoticeHours).toBeNull()
    })

    it('InstanceConfigSettingsDtoToJSON writes both back', () => {
      const json = InstanceConfigSettingsDtoToJSON(
        InstanceConfigSettingsDtoFromJSON({ shiftsEnabled: true, shiftDropNoticeHours: 12 })
      )
      expect(json.shiftsEnabled).toBe(true)
      expect(json.shiftDropNoticeHours).toBe(12)
    })
  })

  describe('Box model settings (spec 0043, AC-2, AC-8)', () => {
    it('InstanceConfigSettingsAdminInputToJSON preserves each of the four settings', () => {
      // Load-bearing test guard: without these four fields in ToJSON, a save drops them silently
      const input = {
        boxUnitsSmall: 30,
        boxUnitsMedium: 50,
        boxUnitsLarge: 100,
        boxDefaultSize: 'MEDIUM',
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.boxUnitsSmall).toBe(30)
      expect(json.boxUnitsMedium).toBe(50)
      expect(json.boxUnitsLarge).toBe(100)
      expect(json.boxDefaultSize).toBe('MEDIUM')
    })

    it('InstanceConfigSettingsDtoFromJSON reads each of the four settings and gives null when absent', () => {
      const raw = {
        boxUnitsSmall: 25,
        boxUnitsMedium: 55,
        boxUnitsLarge: 95,
        boxDefaultSize: 'LARGE',
      }
      const dto = InstanceConfigSettingsDtoFromJSON(raw)
      expect(dto.boxUnitsSmall).toBe(25)
      expect(dto.boxUnitsMedium).toBe(55)
      expect(dto.boxUnitsLarge).toBe(95)
      expect(dto.boxDefaultSize).toBe('LARGE')

      const missing = InstanceConfigSettingsDtoFromJSON({})
      expect(missing.boxUnitsSmall).toBeNull()
      expect(missing.boxUnitsMedium).toBeNull()
      expect(missing.boxUnitsLarge).toBeNull()
      expect(missing.boxDefaultSize).toBeNull()
    })

    it('InstanceConfigSettingsDtoToJSON serializes all four settings back', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        boxUnitsSmall: 30,
        boxUnitsMedium: 50,
        boxUnitsLarge: 100,
        boxDefaultSize: 'MEDIUM',
      })
      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.boxUnitsSmall).toBe(30)
      expect(json.boxUnitsMedium).toBe(50)
      expect(json.boxUnitsLarge).toBe(100)
      expect(json.boxDefaultSize).toBe('MEDIUM')
    })

    it('InstanceConfigSettingsAdminInput round-trips all four settings through FromJSON and ToJSON', () => {
      const original = {
        boxUnitsSmall: 20,
        boxUnitsMedium: 40,
        boxUnitsLarge: 80,
        boxDefaultSize: 'SMALL',
      }
      const parsed = InstanceConfigSettingsAdminInputFromJSON(original)
      expect(parsed.boxUnitsSmall).toBe(20)
      expect(parsed.boxUnitsMedium).toBe(40)
      expect(parsed.boxUnitsLarge).toBe(80)
      expect(parsed.boxDefaultSize).toBe('SMALL')

      const serialized = InstanceConfigSettingsAdminInputToJSON(parsed)
      expect(serialized.boxUnitsSmall).toBe(20)
      expect(serialized.boxUnitsMedium).toBe(40)
      expect(serialized.boxUnitsLarge).toBe(80)
      expect(serialized.boxDefaultSize).toBe('SMALL')
    })
  })

  describe('Fairness matcher settings (spec 0044, AC-5)', () => {
    it('InstanceConfigSettingsAdminInputToJSON preserves each of the five fairness settings', () => {
      // Load-bearing test guard: without these five fields in ToJSON, a save drops them silently
      const input = {
        fairnessWeightRoadTime: 50,
        fairnessWeightEarnings: 30,
        fairnessWeightWaiting: 20,
        fairnessCandidateLimit: 10,
        fairnessMinOnlineMinutes: 30,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.fairnessWeightRoadTime).toBe(50)
      expect(json.fairnessWeightEarnings).toBe(30)
      expect(json.fairnessWeightWaiting).toBe(20)
      expect(json.fairnessCandidateLimit).toBe(10)
      expect(json.fairnessMinOnlineMinutes).toBe(30)
    })

    it('InstanceConfigSettingsAdminInputToJSON preserves zero values for fairness weights', () => {
      const inputWithZeros = {
        fairnessWeightRoadTime: 0,
        fairnessWeightEarnings: 0,
        fairnessWeightWaiting: 0,
        fairnessMinOnlineMinutes: 0,
      }

      const json = InstanceConfigSettingsAdminInputToJSON(inputWithZeros)
      expect(json.fairnessWeightRoadTime).toBe(0)
      expect(json.fairnessWeightEarnings).toBe(0)
      expect(json.fairnessWeightWaiting).toBe(0)
      expect(json.fairnessMinOnlineMinutes).toBe(0)
    })

    it('InstanceConfigSettingsDtoFromJSON reads each of the five fairness settings and gives null when absent', () => {
      const raw = {
        fairnessWeightRoadTime: 40,
        fairnessWeightEarnings: 35,
        fairnessWeightWaiting: 25,
        fairnessCandidateLimit: 15,
        fairnessMinOnlineMinutes: 45,
      }
      const dto = InstanceConfigSettingsDtoFromJSON(raw)
      expect(dto.fairnessWeightRoadTime).toBe(40)
      expect(dto.fairnessWeightEarnings).toBe(35)
      expect(dto.fairnessWeightWaiting).toBe(25)
      expect(dto.fairnessCandidateLimit).toBe(15)
      expect(dto.fairnessMinOnlineMinutes).toBe(45)

      const missing = InstanceConfigSettingsDtoFromJSON({})
      expect(missing.fairnessWeightRoadTime).toBeNull()
      expect(missing.fairnessWeightEarnings).toBeNull()
      expect(missing.fairnessWeightWaiting).toBeNull()
      expect(missing.fairnessCandidateLimit).toBeNull()
      expect(missing.fairnessMinOnlineMinutes).toBeNull()
    })

    it('InstanceConfigSettingsDtoToJSON serializes all five fairness settings back', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        fairnessWeightRoadTime: 50,
        fairnessWeightEarnings: 30,
        fairnessWeightWaiting: 20,
        fairnessCandidateLimit: 10,
        fairnessMinOnlineMinutes: 30,
      })
      const json = InstanceConfigSettingsDtoToJSON(dto)
      expect(json.fairnessWeightRoadTime).toBe(50)
      expect(json.fairnessWeightEarnings).toBe(30)
      expect(json.fairnessWeightWaiting).toBe(20)
      expect(json.fairnessCandidateLimit).toBe(10)
      expect(json.fairnessMinOnlineMinutes).toBe(30)
    })

    it('InstanceConfigSettingsAdminInput round-trips all five fairness settings through FromJSON and ToJSON', () => {
      const original = {
        fairnessWeightRoadTime: 60,
        fairnessWeightEarnings: 20,
        fairnessWeightWaiting: 20,
        fairnessCandidateLimit: 12,
        fairnessMinOnlineMinutes: 15,
      }
      const parsed = InstanceConfigSettingsAdminInputFromJSON(original)
      expect(parsed.fairnessWeightRoadTime).toBe(60)
      expect(parsed.fairnessWeightEarnings).toBe(20)
      expect(parsed.fairnessWeightWaiting).toBe(20)
      expect(parsed.fairnessCandidateLimit).toBe(12)
      expect(parsed.fairnessMinOnlineMinutes).toBe(15)

      const serialized = InstanceConfigSettingsAdminInputToJSON(parsed)
      expect(serialized.fairnessWeightRoadTime).toBe(60)
      expect(serialized.fairnessWeightEarnings).toBe(20)
      expect(serialized.fairnessWeightWaiting).toBe(20)
      expect(serialized.fairnessCandidateLimit).toBe(12)
      expect(serialized.fairnessMinOnlineMinutes).toBe(15)
    })

    it('preserves addressNoteRetentionDays in InstanceConfigSettingsAdminInputToJSON (spec 0053, AC-6)', () => {
      // Load-bearing test guard: without addressNoteRetentionDays in ToJSON, the SDK silently drops it
      // when saving instance settings.
      const input = {
        addressNoteRetentionDays: 182,
      }
      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.addressNoteRetentionDays).toBe(182)

      const inputZero = {
        addressNoteRetentionDays: 0,
      }
      const jsonZero = InstanceConfigSettingsAdminInputToJSON(inputZero)
      expect(jsonZero.addressNoteRetentionDays).toBe(0)
    })

    it('round-trips addressNoteRetentionDays through InstanceConfigSettingsAdminInput FromJSON and ToJSON', () => {
      const original = { addressNoteRetentionDays: 200 }
      const model = InstanceConfigSettingsAdminInputFromJSON(original)
      expect(model.addressNoteRetentionDays).toBe(200)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.addressNoteRetentionDays).toBe(200)

      const missing = InstanceConfigSettingsAdminInputFromJSON({})
      expect(missing.addressNoteRetentionDays).toBeUndefined()
      const serializedMissing = InstanceConfigSettingsAdminInputToJSON(missing)
      expect(serializedMissing.addressNoteRetentionDays).toBeUndefined()
    })

    it('InstanceConfigSettingsDtoFromJSON and ToJSON handle addressNoteRetentionDays (spec 0053, AC-6)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({ addressNoteRetentionDays: 182 })
      expect(dto.addressNoteRetentionDays).toBe(182)

      const serialized = InstanceConfigSettingsDtoToJSON(dto)
      expect(serialized.addressNoteRetentionDays).toBe(182)

      const missing = InstanceConfigSettingsDtoFromJSON({})
      expect(missing.addressNoteRetentionDays).toBeNull()
    })

    it('preserves stackingEnabled, twoOrderPolicy, and twoOrderDelayLimitMinutes in InstanceConfigSettingsAdminInputToJSON (spec 0048, row 80, AC-1)', () => {
      // Load-bearing test guard: without these fields in ToJSON, the SDK silently drops them
      // when saving instance settings.
      const input = {
        stackingEnabled: true,
        twoOrderPolicy: 'SHORTAGE_ONLY',
        twoOrderDelayLimitMinutes: 10,
      }
      const json = InstanceConfigSettingsAdminInputToJSON(input)
      expect(json).toBeDefined()
      expect(json.stackingEnabled).toBe(true)
      expect(json.twoOrderPolicy).toBe('SHORTAGE_ONLY')
      expect(json.twoOrderDelayLimitMinutes).toBe(10)

      // 0 minutes is valid (only pairs that delay nobody) and must not be dropped
      const inputZero = {
        stackingEnabled: false,
        twoOrderPolicy: 'WHENEVER_FITS',
        twoOrderDelayLimitMinutes: 0,
      }
      const jsonZero = InstanceConfigSettingsAdminInputToJSON(inputZero)
      expect(jsonZero.stackingEnabled).toBe(false)
      expect(jsonZero.twoOrderPolicy).toBe('WHENEVER_FITS')
      expect(jsonZero.twoOrderDelayLimitMinutes).toBe(0)
    })

    it('round-trips stacking settings through InstanceConfigSettingsAdminInput FromJSON and ToJSON', () => {
      const original = {
        stackingEnabled: true,
        twoOrderPolicy: 'WHENEVER_FITS',
        twoOrderDelayLimitMinutes: 15,
      }
      const model = InstanceConfigSettingsAdminInputFromJSON(original)
      expect(model.stackingEnabled).toBe(true)
      expect(model.twoOrderPolicy).toBe('WHENEVER_FITS')
      expect(model.twoOrderDelayLimitMinutes).toBe(15)

      const serialized = InstanceConfigSettingsAdminInputToJSON(model)
      expect(serialized.stackingEnabled).toBe(true)
      expect(serialized.twoOrderPolicy).toBe('WHENEVER_FITS')
      expect(serialized.twoOrderDelayLimitMinutes).toBe(15)

      const missing = InstanceConfigSettingsAdminInputFromJSON({})
      expect(missing.stackingEnabled).toBeUndefined()
      expect(missing.twoOrderPolicy).toBeUndefined()
      expect(missing.twoOrderDelayLimitMinutes).toBeUndefined()

      const serializedMissing = InstanceConfigSettingsAdminInputToJSON(missing)
      expect(serializedMissing.stackingEnabled).toBeUndefined()
      expect(serializedMissing.twoOrderPolicy).toBeUndefined()
      expect(serializedMissing.twoOrderDelayLimitMinutes).toBeUndefined()
    })

    it('InstanceConfigSettingsDtoFromJSON and ToJSON handle stacking settings (spec 0048, row 80, AC-1)', () => {
      const dto = InstanceConfigSettingsDtoFromJSON({
        stackingEnabled: true,
        twoOrderPolicy: 'SHORTAGE_ONLY',
        twoOrderDelayLimitMinutes: 10,
      })
      expect(dto.stackingEnabled).toBe(true)
      expect(dto.twoOrderPolicy).toBe('SHORTAGE_ONLY')
      expect(dto.twoOrderDelayLimitMinutes).toBe(10)

      const serialized = InstanceConfigSettingsDtoToJSON(dto)
      expect(serialized.stackingEnabled).toBe(true)
      expect(serialized.twoOrderPolicy).toBe('SHORTAGE_ONLY')
      expect(serialized.twoOrderDelayLimitMinutes).toBe(10)

      const missing = InstanceConfigSettingsDtoFromJSON({})
      expect(missing.stackingEnabled).toBeNull()
      expect(missing.twoOrderPolicy).toBeNull()
      expect(missing.twoOrderDelayLimitMinutes).toBeNull()
    })

    it('preserves boundary and out-of-range twoOrderDelayLimitMinutes values in serialization and round-trip (spec 0048, row 80, AC-1)', () => {
      for (const val of [0, 30, -5, 35, 12.5]) {
        const input = {
          stackingEnabled: true,
          twoOrderPolicy: 'SHORTAGE_ONLY',
          twoOrderDelayLimitMinutes: val,
        }
        const json = InstanceConfigSettingsAdminInputToJSON(input)
        expect(json.twoOrderDelayLimitMinutes).toBe(val)

        const from = InstanceConfigSettingsAdminInputFromJSON({ twoOrderDelayLimitMinutes: val })
        expect(from.twoOrderDelayLimitMinutes).toBe(val)

        const dto = InstanceConfigSettingsDtoFromJSON({ twoOrderDelayLimitMinutes: val })
        expect(dto.twoOrderDelayLimitMinutes).toBe(val)
        expect(InstanceConfigSettingsDtoToJSON(dto).twoOrderDelayLimitMinutes).toBe(val)
      }
    })

    it('preserves addOnOffersEnabled and addOnMoment in InstanceConfigSettingsAdminInputToJSON and Dto (spec 0048, row 81, AC-1)', () => {
      // Load-bearing test guard: without these fields in ToJSON, saving instance settings silently drops them.
      for (const moment of ['BEFORE_PICKUP', 'BEFORE_DROPOFF', 'SAME_RESTAURANT']) {
        const input = {
          addOnOffersEnabled: true,
          addOnMoment: moment,
        }
        const json = InstanceConfigSettingsAdminInputToJSON(input)
        expect(json.addOnOffersEnabled).toBe(true)
        expect(json.addOnMoment).toBe(moment)

        const from = InstanceConfigSettingsAdminInputFromJSON({ addOnOffersEnabled: true, addOnMoment: moment })
        expect(from.addOnOffersEnabled).toBe(true)
        expect(from.addOnMoment).toBe(moment)

        const dto = InstanceConfigSettingsDtoFromJSON({ addOnOffersEnabled: true, addOnMoment: moment })
        expect(dto.addOnOffersEnabled).toBe(true)
        expect(dto.addOnMoment).toBe(moment)
        expect(InstanceConfigSettingsDtoToJSON(dto).addOnOffersEnabled).toBe(true)
        expect(InstanceConfigSettingsDtoToJSON(dto).addOnMoment).toBe(moment)
      }

      // Disabled switch (false) is preserved, not dropped
      const inputFalse = {
        addOnOffersEnabled: false,
        addOnMoment: 'BEFORE_PICKUP',
      }
      const jsonFalse = InstanceConfigSettingsAdminInputToJSON(inputFalse)
      expect(jsonFalse.addOnOffersEnabled).toBe(false)
      expect(jsonFalse.addOnMoment).toBe('BEFORE_PICKUP')

      // Missing fields
      const missingInput = InstanceConfigSettingsAdminInputFromJSON({})
      expect(missingInput.addOnOffersEnabled).toBeUndefined()
      expect(missingInput.addOnMoment).toBeUndefined()
      const jsonMissing = InstanceConfigSettingsAdminInputToJSON(missingInput)
      expect(jsonMissing.addOnOffersEnabled).toBeUndefined()
      expect(jsonMissing.addOnMoment).toBeUndefined()

      const missingDto = InstanceConfigSettingsDtoFromJSON({})
      expect(missingDto.addOnOffersEnabled).toBeNull()
      expect(missingDto.addOnMoment).toBeNull()
    })

    // Spec 0112 (AC-1): without weatherSupplementPercent in both models, a save drops it or a read loses it.
    it('preserves weatherSupplementPercent (0, 20, 50, missing) in both AdminInput and Dto (spec 0112, AC-1)', () => {
      for (const value of [0, 20, 50]) {
        const inputJson = InstanceConfigSettingsAdminInputToJSON({ weatherSupplementPercent: value })
        expect(inputJson.weatherSupplementPercent).toBe(value)

        const inputModel = InstanceConfigSettingsAdminInputFromJSON({ weatherSupplementPercent: value })
        expect(inputModel.weatherSupplementPercent).toBe(value)
        expect(InstanceConfigSettingsAdminInputToJSON(inputModel).weatherSupplementPercent).toBe(value)

        const dto = InstanceConfigSettingsDtoFromJSON({ weatherSupplementPercent: value })
        expect(dto.weatherSupplementPercent).toBe(value)
        expect(InstanceConfigSettingsDtoToJSON(dto).weatherSupplementPercent).toBe(value)
      }

      const missingInput = InstanceConfigSettingsAdminInputFromJSON({})
      expect(missingInput.weatherSupplementPercent).toBeUndefined()
      expect(InstanceConfigSettingsAdminInputToJSON(missingInput).weatherSupplementPercent).toBeUndefined()

      const missingDto = InstanceConfigSettingsDtoFromJSON({})
      expect(missingDto.weatherSupplementPercent).toBeNull()
      expect(InstanceConfigSettingsDtoToJSON(missingDto).weatherSupplementPercent).toBeNull()
    })
  })
})
