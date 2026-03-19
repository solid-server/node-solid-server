import fs from 'fs/promises'
import { createReadStream, existsSync } from 'fs'
import path from 'path'
import { v4 as uuid } from 'uuid'
import { HttpError } from './error.js'
import { isAuxiliary, debugLDP as debug } from './utils.js'
import * as rdf from './rdf.js'

export class LDP {
  constructor ({ rootPath, rootUrl, mapper }) {
    this.rootPath = rootPath
    this.rootUrl = rootUrl
    this.mapper = mapper
  }

  resolve (pathname) {
    return this.mapper.urlToFilePath(this.rootUrl + pathname)
  }

  resourceUrl (pathname) {
    return this.rootUrl + pathname
  }

  async exists (pathname) {
    const filePath = this.resolve(pathname)
    try {
      await fs.access(filePath)
      return true
    } catch {
      return false
    }
  }

  async stat (pathname) {
    return fs.stat(this.resolve(pathname))
  }

  async isContainer (pathname) {
    try {
      const stat = await fs.stat(this.resolve(pathname))
      return stat.isDirectory()
    } catch {
      return false
    }
  }

  async get (pathname) {
    const filePath = this.resolve(pathname)
    const stat = await fs.stat(filePath).catch(() => {
      throw new HttpError(404)
    })

    if (stat.isDirectory()) {
      return this.getContainer(pathname, filePath, stat)
    }

    return {
      stream: createReadStream(filePath),
      contentType: this.mapper.getContentType(filePath),
      stat,
      isContainer: false
    }
  }

  async getContainer (pathname, filePath, stat) {
    if (!pathname.endsWith('/')) {
      pathname += '/'
    }

    const dirEntries = await fs.readdir(filePath, { withFileTypes: true })
    const entries = dirEntries
      .filter(e => !e.name.startsWith('.'))
      .map(e => ({
        name: e.name,
        isDir: e.isDirectory()
      }))

    for (const entry of entries) {
      try {
        entry.stat = await fs.stat(path.join(filePath, entry.name))
      } catch { /* ignore */ }
    }

    const containerUri = this.resourceUrl(pathname)
    const turtle = await rdf.containerListing(containerUri, entries, stat)

    return {
      body: turtle,
      contentType: 'text/turtle',
      stat,
      isContainer: true
    }
  }

  async put (pathname, body, contentType) {
    const filePath = this.resolve(pathname)

    if (!contentType) {
      throw new HttpError(400, 'Content-Type is required')
    }

    if (isAuxiliary(pathname) && contentType !== 'text/turtle') {
      if (pathname.endsWith('.acl')) {
        throw new HttpError(415, 'ACL resources must be text/turtle')
      }
    }

    if (pathname.endsWith('.acl')) {
      try {
        rdf.parse(body, this.resourceUrl(pathname), 'text/turtle')
      } catch (e) {
        throw new HttpError(400, 'Invalid Turtle in ACL: ' + e.message)
      }
    }

    const existed = existsSync(filePath)

    await fs.mkdir(path.dirname(filePath), { recursive: true })
    await fs.writeFile(filePath, body)

    return { status: existed ? 204 : 201 }
  }

  async post (pathname, body, contentType, slug, linkType) {
    const filePath = this.resolve(pathname)

    const stat = await fs.stat(filePath).catch(() => {
      throw new HttpError(404)
    })
    if (!stat.isDirectory()) {
      throw new HttpError(405, 'POST only allowed on containers')
    }

    const isContainer = linkType && linkType.includes('BasicContainer')
    let name = slug || uuid()

    if (isAuxiliary(name)) {
      throw new HttpError(403, 'Cannot POST auxiliary resources')
    }

    if (!isContainer && contentType && !slug) {
      const ext = this.mapper.extensionForType(contentType)
      if (ext && !name.endsWith(ext)) {
        name += ext
      }
    } else if (!isContainer && contentType && slug) {
      const ext = this.mapper.extensionForType(contentType)
      const slugExt = path.extname(slug)
      if (ext && !slugExt) {
        name += ext
      }
    }

    let targetPath = path.join(filePath, name)

    if (existsSync(targetPath)) {
      const base = path.basename(name, path.extname(name))
      const ext = path.extname(name)
      name = base + '-' + uuid().slice(0, 8) + ext
      targetPath = path.join(filePath, name)
    }

    if (isContainer) {
      await fs.mkdir(targetPath, { recursive: true })
    } else {
      await fs.writeFile(targetPath, body || '')
    }

    const resourcePathname = pathname.endsWith('/') ? pathname + name : pathname + '/' + name
    const location = this.resourceUrl(resourcePathname + (isContainer ? '/' : ''))

    return { status: 201, location }
  }

  async delete (pathname) {
    if (pathname === '/' || pathname === '') {
      throw new HttpError(405, 'Cannot delete root')
    }
    if (pathname === '/.acl') {
      throw new HttpError(405, 'Cannot delete root ACL')
    }

    const filePath = this.resolve(pathname)
    const stat = await fs.stat(filePath).catch(() => {
      throw new HttpError(404)
    })

    if (stat.isDirectory()) {
      const entries = await fs.readdir(filePath)
      const meaningful = entries.filter(e => e !== '.acl' && e !== '.meta' && e !== '.meta.acl')
      if (meaningful.length > 0) {
        throw new HttpError(409, 'Container is not empty')
      }
      for (const e of entries) {
        await fs.unlink(path.join(filePath, e)).catch(() => {})
      }
      await fs.rmdir(filePath)
    } else {
      await fs.unlink(filePath)
      const aclPath = filePath + '.acl'
      const metaPath = filePath + '.meta'
      await fs.unlink(aclPath).catch(() => {})
      await fs.unlink(metaPath).catch(() => {})
    }

    return { status: 200 }
  }
}
