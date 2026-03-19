import path from 'path'
import fs from 'fs-extra'
import { fileURLToPath } from 'url'
import supertest from 'supertest'
import { createApp } from '../lib/server.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

let testCounter = 0

export function createTestApp (options = {}) {
  const testDir = path.join(__dirname, `tmp-${process.pid}-${++testCounter}`)
  fs.mkdirpSync(testDir)

  const serverUri = options.serverUri || 'https://localhost:8443'
  const app = createApp({
    root: testDir,
    serverUri,
    skipAuth: options.skipAuth !== undefined ? options.skipAuth : true,
    ...options
  })

  const request = supertest(app)

  return { app, request, testDir, serverUri }
}

export function cleanTestDir (testDir) {
  try {
    fs.removeSync(testDir)
  } catch { /* ignore */ }
}

export function createFile (testDir, relativePath, content = '', options = {}) {
  const filePath = path.join(testDir, relativePath)
  fs.mkdirpSync(path.dirname(filePath))
  fs.writeFileSync(filePath, content)
  return filePath
}

export function createDir (testDir, relativePath) {
  const dirPath = path.join(testDir, relativePath)
  fs.mkdirpSync(dirPath)
  return dirPath
}
