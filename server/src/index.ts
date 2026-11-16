import { createApp } from './app.ts'
import { loadConfig } from './config.ts'

const config = loadConfig()

createApp().listen(config.port, () => {
  console.log(`Husky Huddle API listening on http://localhost:${config.port}`)
})
