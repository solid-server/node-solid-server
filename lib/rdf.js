import $rdf from 'rdflib'
import { RDF_MIME_TYPES, isRdfMime } from './utils.js'

const LDP = $rdf.Namespace('http://www.w3.org/ns/ldp#')
const RDF = $rdf.Namespace('http://www.w3.org/1999/02/22-rdf-syntax-ns#')
const STAT = $rdf.Namespace('http://www.w3.org/ns/posix/stat#')
const DCT = $rdf.Namespace('http://purl.org/dc/terms/')

export { $rdf, LDP, RDF }

export function parse (body, baseUri, contentType) {
  const graph = $rdf.graph()
  $rdf.parse(body, graph, baseUri, contentType)
  return graph
}

export function serialize (graph, baseUri, contentType) {
  return new Promise((resolve, reject) => {
    $rdf.serialize(null, graph, baseUri, contentType, (err, result) => {
      if (err) reject(err)
      else resolve(result)
    })
  })
}

export async function translate (body, baseUri, fromType, toType) {
  const graph = parse(body, baseUri, fromType)
  return serialize(graph, baseUri, toType)
}

export function negotiateType (acceptHeader) {
  if (!acceptHeader) return 'text/turtle'

  const accepts = acceptHeader
    .split(',')
    .map(part => {
      const [type, ...params] = part.trim().split(';')
      const qParam = params.find(p => p.trim().startsWith('q='))
      const q = qParam ? parseFloat(qParam.split('=')[1]) : 1.0
      return { type: type.trim(), q }
    })
    .sort((a, b) => b.q - a.q)

  for (const { type } of accepts) {
    if (type === '*/*') return 'text/turtle'
    if (RDF_MIME_TYPES.includes(type)) return type
    if (type === 'text/html') return 'text/html'
  }

  return null
}

export async function containerListing (containerUri, entries, stat) {
  const graph = $rdf.graph()
  const container = $rdf.sym(containerUri)

  graph.add(container, RDF('type'), LDP('BasicContainer'))
  graph.add(container, RDF('type'), LDP('Container'))
  graph.add(container, RDF('type'), LDP('Resource'))

  if (stat) {
    graph.add(container, STAT('mtime'), $rdf.lit(
      stat.mtimeMs / 1000, undefined, $rdf.sym('http://www.w3.org/2001/XMLSchema#decimal')
    ))
    graph.add(container, STAT('size'), $rdf.lit(
      stat.size, undefined, $rdf.sym('http://www.w3.org/2001/XMLSchema#integer')
    ))
    graph.add(container, DCT('modified'), $rdf.lit(
      stat.mtime.toISOString(), undefined, $rdf.sym('http://www.w3.org/2001/XMLSchema#dateTime')
    ))
  }

  for (const entry of entries) {
    const entryUri = containerUri + encodeURIComponent(entry.name) + (entry.isDir ? '/' : '')
    const entryNode = $rdf.sym(entryUri)

    graph.add(container, LDP('contains'), entryNode)

    if (entry.isDir) {
      graph.add(entryNode, RDF('type'), LDP('BasicContainer'))
      graph.add(entryNode, RDF('type'), LDP('Container'))
      graph.add(entryNode, RDF('type'), LDP('Resource'))
    } else {
      graph.add(entryNode, RDF('type'), LDP('Resource'))
    }

    if (entry.stat) {
      graph.add(entryNode, STAT('mtime'), $rdf.lit(
        entry.stat.mtimeMs / 1000, undefined, $rdf.sym('http://www.w3.org/2001/XMLSchema#decimal')
      ))
      graph.add(entryNode, STAT('size'), $rdf.lit(
        entry.stat.size, undefined, $rdf.sym('http://www.w3.org/2001/XMLSchema#integer')
      ))
    }
  }

  return serialize(graph, containerUri, 'text/turtle')
}

export function isRdf (contentType) {
  return isRdfMime(contentType)
}
