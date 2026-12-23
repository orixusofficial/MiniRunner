import { initializePlatform, reportLoading } from './playgama'

async function start() {
  await initializePlatform()
  reportLoading(20)
  await import('./mount')
}
void start()
