/** A refusal the person should read. Anything else is a server fault and is masked. */
export class BookError extends Error {
  constructor(message, code = '22023') {
    super(message);
    this.name = 'BookError';
    this.code = code;
  }
}

export const refuse = (message, code) => { throw new BookError(message, code); };
