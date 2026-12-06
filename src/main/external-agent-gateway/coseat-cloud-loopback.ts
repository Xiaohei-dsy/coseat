import { createServer } from 'node:http'

export type LoopbackCallbackInput = {
  apiBaseUrl: string
  state: string
  codeChallenge: string
  timeoutMs: number
  openExternal: (url: string) => Promise<void>
}

export function waitForCoseatLoopbackCallback(
  input: LoopbackCallbackInput
): Promise<{ code: string; redirectUri: string }> {
  return new Promise((resolveCode, rejectCode) => {
    let settled = false
    let boundRedirectUri = ''
    const finish = (error?: Error, result?: { code: string; redirectUri: string }): void => {
      if (settled) {
        return
      }
      settled = true
      clearTimeout(timer)
      server.close()
      if (error) {
        rejectCode(error)
      } else if (result) {
        resolveCode(result)
      }
    }

    const server = createServer((req, res) => {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (reqUrl.pathname !== '/callback') {
        res.writeHead(404).end('Not found')
        return
      }
      const receivedState = reqUrl.searchParams.get('state')
      const receivedCode = reqUrl.searchParams.get('code')
      if (!receivedCode || receivedState !== input.state) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Invalid state.')
        return
      }
      res
        .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        .end(
          '<!doctype html><meta charset="utf-8"><body style="font-family:-apple-system,sans-serif;text-align:center;padding:64px"><h2>登录成功</h2><p>可以关闭此页面并返回 Coseat。</p></body>'
        )
      finish(undefined, { code: receivedCode, redirectUri: boundRedirectUri })
    })

    const timer = setTimeout(() => {
      finish(new Error('Sign-in timed out. Please try again.'))
    }, input.timeoutMs)
    timer.unref?.()

    server.listen(0, '127.0.0.1', () => {
      const addr = server.address()
      if (!addr || typeof addr === 'string') {
        finish(new Error('Could not bind local loopback callback port.'))
        return
      }
      boundRedirectUri = `http://127.0.0.1:${addr.port}/callback`
      const loginUrl = new URL(`${input.apiBaseUrl}/auth/desktop`)
      loginUrl.searchParams.set('state', input.state)
      loginUrl.searchParams.set('code_challenge', input.codeChallenge)
      loginUrl.searchParams.set('redirect_uri', boundRedirectUri)
      void input.openExternal(loginUrl.toString()).catch((err) => {
        finish(err instanceof Error ? err : new Error(String(err)))
      })
    })
  })
}
