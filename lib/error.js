export class HttpError extends Error {
  constructor (status, message) {
    super(message || defaultMessage(status))
    this.status = status
  }
}

function defaultMessage (status) {
  const messages = {
    400: 'Bad Request',
    401: 'Unauthorized',
    403: 'Forbidden',
    404: 'Not Found',
    405: 'Method Not Allowed',
    406: 'Not Acceptable',
    409: 'Conflict',
    412: 'Precondition Failed',
    415: 'Unsupported Media Type',
    500: 'Internal Server Error'
  }
  return messages[status] || 'Error'
}
