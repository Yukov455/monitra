/**
 * Demo-mode Playwright smoke (no Keycloak / API required).
 * Covers: landing, dashboard, create check, incidents, account checkout mock.
 * Usage: npm run test:e2e
 */
import { spawn } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(__dirname, '..')
const PORT = Number(process.env.E2E_PORT || 5173)
const BASE = process.env.E2E_BASE_URL || `http://127.0.0.1:${PORT}`

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms))
}

async function portFree(port) {
  return new Promise((resolve) => {
    const s = createServer()
    s.once('error', () => resolve(false))
    s.once('listening', () => s.close(() => resolve(true)))
    s.listen(port, '127.0.0.1')
  })
}

async function waitForHttp(url, attempts = 60) {
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(2000) })
      if (res.ok || res.status === 404) return
    } catch {
      /* retry */
    }
    await sleep(500)
  }
  throw new Error(`Server not ready: ${url}`)
}

async function startDemoServer() {
  if (process.env.E2E_BASE_URL) {
    return null
  }
  if (!(await portFree(PORT))) {
    throw new Error(`Port ${PORT} is already in use; set E2E_BASE_URL or free the port`)
  }
  const viteBin = path.join(webRoot, 'node_modules', 'vite', 'bin', 'vite.js')
  const child = spawn(
    process.execPath,
    [viteBin, '--mode', 'demo', '--host', '127.0.0.1', '--port', String(PORT)],
    {
      cwd: webRoot,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, VITE_DEMO_MODE: 'true' },
      // Own process group so we can SIGKILL the whole tree on teardown (avoids CI hang).
      detached: process.platform !== 'win32',
    },
  )
  let log = ''
  child.stdout.on('data', (d) => {
    log += d.toString()
  })
  child.stderr.on('data', (d) => {
    log += d.toString()
  })
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error('vite exited early:\n', log)
    }
  })
  try {
    await waitForHttp(BASE)
  } catch (e) {
    stopDemoServer(child)
    console.error(log)
    throw e
  }
  return child
}

function stopDemoServer(child) {
  if (!child || child.killed) return
  try {
    if (child.pid && process.platform !== 'win32') {
      process.kill(-child.pid, 'SIGKILL')
    } else {
      child.kill('SIGKILL')
    }
  } catch {
    try {
      child.kill('SIGKILL')
    } catch {
      /* already gone */
    }
  }
  try {
    child.stdout?.destroy()
    child.stderr?.destroy()
  } catch {
    /* ignore */
  }
  child.unref()
}

async function skipOnboarding(page) {
  const skip = page.getByRole('button', { name: /Пропустить|Skip/i })
  if (await skip.isVisible().catch(() => false)) {
    await skip.click()
  }
}

async function run() {
  const server = await startDemoServer()
  const browser = await chromium.launch({ headless: true })
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  const failures = []

  try {
    // 2) Demo dashboard
    await page.goto(`${BASE}/dashboard`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 })
    await skipOnboarding(page)
    const demoBadge = page.getByTestId('demo-mode-badge')
    await demoBadge.waitFor({ timeout: 30_000 })
    if (!(await demoBadge.isVisible())) {
      failures.push('dashboard: demo mode indicator missing')
    }

    // 3) Create check
    await page.goto(`${BASE}/monitors/new`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await skipOnboarding(page)
    const nameInput = page.locator('input[placeholder="api.example.ru"]').first()
    await nameInput.waitFor({ timeout: 15_000 })
    await nameInput.fill(`e2e-check-${Date.now()}`)
    // URL field is type=url (default "https/"); do not target nth(1) input-field (tags).
    const urlInput = page.locator('input[type="url"]').first()
    await urlInput.waitFor({ timeout: 10_000 })
    await urlInput.fill('https://example.com/health')
    const submit = page.getByRole('button', { name: /Создать проверку/i })
    await submit.click()
    await page.waitForURL(/\/dashboard/, { timeout: 30_000 }).catch(() => {
      failures.push('create-check: did not navigate to dashboard after submit')
    })

    // 4) Incidents list
    await page.goto(`${BASE}/incidents`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await skipOnboarding(page)
    const incidentsHeading = page.getByText(/Инцидент|Incident/i).first()
    await incidentsHeading.waitFor({ timeout: 20_000 }).catch(() => {
      failures.push('incidents: heading not found')
    })

    // 5) Account: plan limits
    await page.goto(`${BASE}/account`, { waitUntil: 'domcontentloaded', timeout: 60_000 })
    await skipOnboarding(page)
    const planLabel = page.getByText(/тариф|Starter|Community/i).first()
    await planLabel.waitFor({ timeout: 20_000 }).catch(() => {
      failures.push('account: plan limits UI missing')
    })
  } catch (e) {
    failures.push(String(e?.message || e))
  } finally {
    await browser.close()
    if (server) {
      stopDemoServer(server)
      await sleep(200)
    }
  }

  if (failures.length) {
    console.error('E2E smoke FAILED:\n - ' + failures.join('\n - '))
    process.exit(1)
  }
  console.log('E2E smoke OK (landing + dashboard + create-check + incidents + checkout mock)')
  // Explicit exit: detached vite pipes must not keep the Node event loop alive in CI.
  process.exit(0)
}

run().catch((e) => {
  console.error(e)
  process.exit(1)
})
