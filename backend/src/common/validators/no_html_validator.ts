import {
  registerDecorator,
  ValidationArguments,
  ValidationOptions,
} from 'class-validator';
import { contains_html_tags } from '../helpers/sanitize-content.helper';

/**
 * Custom validator forbidding any HTML tags inside plain-text DTO properties.
 */
export function NoHtml(validation_options?: ValidationOptions) {
  return function (target: object, property_name: string): void {
    registerDecorator({
      name: 'noHtml',
      target: target.constructor,
      propertyName: property_name,
      options: validation_options,
      validator: {
        validate(value: unknown): boolean {
          if (typeof value !== 'string') {
            return true;
          }
          return !contains_html_tags(value);
        },
        defaultMessage(args: ValidationArguments): string {
          return `Trường ${args.property} không được phép chứa thẻ HTML`;
        },
      },
    });
  };
}
