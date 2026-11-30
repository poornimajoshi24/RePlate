// An error we throw on purpose, carrying the HTTP status the client should get.
export class AppError extends Error {
  constructor(message, statusCode) {
    super(message);
    this.statusCode = statusCode;
  }
}
