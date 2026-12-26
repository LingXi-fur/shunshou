import handler from 'vinext/server/fetch-handler'
import { app } from './http'

// Development preview uses the framework's live routes and hot reloading.
export default app((request, env, ctx) => handler.fetch(request, env, ctx))
