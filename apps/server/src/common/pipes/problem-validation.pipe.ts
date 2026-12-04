import { Injectable, StandardSchemaValidationPipe } from '@nestjs/common';
import { validationException } from '../validation-error.js';

/** Ошибки входных данных — 422 с путями полей по REST-контракту. */
@Injectable()
export class ProblemValidationPipe extends StandardSchemaValidationPipe {
  constructor() {
    super({
      // Стандартный pipe склеивает путь с сообщением; сохраняем их раздельно.
      exceptionFactory: (issues) => validationException(issues),
    });
  }
}
