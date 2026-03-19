import { expect } from 'chai'
import { createTestApp, cleanTestDir, createFile, createDir } from './helpers.js'

describe('LDP Operations', () => {
  let request, testDir

  beforeEach(() => {
    ({ request, testDir } = createTestApp())
  })

  afterEach(() => cleanTestDir(testDir))

  describe('GET', () => {
    it('returns 404 for non-existent resource', async () => {
      await request.get('/nonexistent.txt').expect(404)
    })

    it('returns a file', async () => {
      createFile(testDir, 'hello.txt', 'Hello World')
      const res = await request.get('/hello.txt').expect(200)
      expect(res.text).to.equal('Hello World')
    })

    it('returns Turtle for a .ttl file', async () => {
      createFile(testDir, 'data.ttl', '<#me> a <http://xmlns.com/foaf/0.1/Person>.')
      const res = await request.get('/data.ttl').expect(200)
      expect(res.headers['content-type']).to.match(/text\/turtle/)
    })

    it('returns container listing as Turtle', async () => {
      createDir(testDir, 'container')
      createFile(testDir, 'container/file.txt', 'content')
      const res = await request.get('/container/').expect(200)
      expect(res.headers['content-type']).to.match(/text\/turtle/)
      expect(res.text).to.include('contains')
    })

    it('redirects container without trailing slash', async () => {
      createDir(testDir, 'mydir')
      await request.get('/mydir').expect(301)
    })

    it('returns root container listing', async () => {
      const res = await request.get('/').expect(200)
      expect(res.headers['content-type']).to.match(/text\/turtle/)
    })
  })

  describe('PUT', () => {
    it('creates a new resource (201)', async () => {
      await request.put('/new.txt')
        .set('Content-Type', 'text/plain')
        .send('new content')
        .expect(201)
    })

    it('updates an existing resource (204)', async () => {
      createFile(testDir, 'existing.txt', 'old')
      await request.put('/existing.txt')
        .set('Content-Type', 'text/plain')
        .send('updated')
        .expect(204)
    })

    it('returns 400 without Content-Type', async () => {
      await request.put('/no-ct.txt')
        .unset('Content-Type')
        .send(Buffer.from('data'))
        .expect(400)
    })

    it('creates intermediate directories', async () => {
      await request.put('/a/b/c/deep.txt')
        .set('Content-Type', 'text/plain')
        .send('deep')
        .expect(201)
    })

    it('respects If-None-Match: *', async () => {
      createFile(testDir, 'exists.txt', 'data')
      await request.put('/exists.txt')
        .set('Content-Type', 'text/plain')
        .set('If-None-Match', '*')
        .send('new')
        .expect(412)
    })

    it('validates .acl as Turtle', async () => {
      await request.put('/test.acl')
        .set('Content-Type', 'text/turtle')
        .send('not valid turtle {{{')
        .expect(400)
    })
  })

  describe('POST', () => {
    it('creates a resource in a container', async () => {
      createDir(testDir, 'container')
      const res = await request.post('/container/')
        .set('Content-Type', 'text/plain')
        .set('Slug', 'new-file')
        .send('content')
        .expect(201)
      expect(res.headers.location).to.exist
    })

    it('returns 405 on non-container', async () => {
      createFile(testDir, 'file.txt', 'data')
      await request.post('/file.txt')
        .set('Content-Type', 'text/plain')
        .send('data')
        .expect(405)
    })

    it('creates a container with Link header', async () => {
      createDir(testDir, 'parent')
      const res = await request.post('/parent/')
        .set('Content-Type', 'text/turtle')
        .set('Slug', 'child')
        .set('Link', '<http://www.w3.org/ns/ldp#BasicContainer>; rel="type"')
        .expect(201)
      expect(res.headers.location).to.include('child/')
    })

    it('rejects auxiliary resource names', async () => {
      createDir(testDir, 'container')
      await request.post('/container/')
        .set('Content-Type', 'text/turtle')
        .set('Slug', '.acl')
        .send('')
        .expect(403)
    })
  })

  describe('DELETE', () => {
    it('deletes a resource', async () => {
      createFile(testDir, 'todelete.txt', 'bye')
      await request.delete('/todelete.txt').expect(200)
    })

    it('returns 404 for non-existent resource', async () => {
      await request.delete('/nope.txt').expect(404)
    })

    it('returns 405 on root', async () => {
      await request.delete('/').expect(405)
    })

    it('returns 409 on non-empty container', async () => {
      createDir(testDir, 'full')
      createFile(testDir, 'full/file.txt', 'data')
      await request.delete('/full/').expect(409)
    })

    it('deletes empty container', async () => {
      createDir(testDir, 'empty')
      await request.delete('/empty/').expect(200)
    })

    it('cleans up .acl and .meta on delete', async () => {
      createFile(testDir, 'resource.txt', 'data')
      createFile(testDir, 'resource.txt.acl', '<#owner> a <http://www.w3.org/ns/auth/acl#Authorization>.')
      createFile(testDir, 'resource.txt.meta', '<> a <http://www.w3.org/ns/ldp#Resource>.')
      await request.delete('/resource.txt').expect(200)
      await request.get('/resource.txt.acl').expect(404)
      await request.get('/resource.txt.meta').expect(404)
    })
  })

  describe('HEAD', () => {
    it('returns headers without body', async () => {
      createFile(testDir, 'headtest.txt', 'data')
      const res = await request.head('/headtest.txt').expect(200)
      expect(res.text).to.be.undefined
      expect(res.headers['content-type']).to.exist
    })
  })

  describe('OPTIONS', () => {
    it('returns 204 with CORS headers', async () => {
      const res = await request.options('/').expect(204)
      expect(res.headers.allow).to.include('GET')
    })
  })
})
