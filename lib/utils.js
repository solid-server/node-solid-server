import debugLib from 'debug'

export const debug = debugLib('solid:server')
export const debugAuth = debugLib('solid:auth')
export const debugACL = debugLib('solid:acl')
export const debugLDP = debugLib('solid:ldp')

export const RDF_MIME_TYPES = [
  'text/turtle',
  'application/ld+json',
  'application/n-triples',
  'application/n-quads',
  'text/n3',
  'application/rdf+xml'
]

export function isRdfMime (contentType) {
  if (!contentType) return false
  const mime = contentType.split(';')[0].trim().toLowerCase()
  return RDF_MIME_TYPES.includes(mime)
}

export function isAuxiliary (path) {
  return path.endsWith('.acl') || path.endsWith('.meta')
}

export function getAclPath (path) {
  return path.endsWith('/') ? path + '.acl' : path + '.acl'
}

export function getMetaPath (path) {
  return path.endsWith('/') ? path + '.meta' : path + '.meta'
}
