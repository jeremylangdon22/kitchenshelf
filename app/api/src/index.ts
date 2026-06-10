import 'dotenv/config'
import { buildApp } from './app'

const server = buildApp()

server.listen({ port: 3002, host: '0.0.0.0' }, (err) => {
  if (err) {
    server.log.error(err)
    process.exit(1)
  }
})
