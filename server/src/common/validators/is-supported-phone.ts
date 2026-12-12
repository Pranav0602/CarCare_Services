import { registerDecorator, ValidationArguments, ValidationOptions } from 'class-validator';
import { normalizePhone, isValidPhone, SUPPORTED_COUNTRY_CODE } from '../utils/phone';

/**
 * class-validator decorator: value must be a phone number in the supported
 * Indian `+91XXXXXXXXXX` format (after normalization).
 */
export function IsSupportedPhone(validationOptions?: ValidationOptions) {
  return function (object: object, propertyName: string) {
    registerDecorator({
      name: 'isSupportedPhone',
      target: object.constructor,
      propertyName,
      options: validationOptions,
      validator: {
        validate(value: unknown, _args: ValidationArguments): boolean {
          if (typeof value !== 'string') return false;
          return isValidPhone(value);
        },
        defaultMessage(args: ValidationArguments): string {
          const example = '+919876543210';
          const normalized = typeof args.value === 'string' ? normalizePhone(args.value) : '';
          return `${args.property} must be a supported phone number in ${SUPPORTED_COUNTRY_CODE}XXXXXXXXXX format (e.g. ${example}); received '${args.value}'${normalized ? ` -> '${normalized}'` : ''}`;
        },
      },
    });
  };
}
