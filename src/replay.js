import { planVia } from './solver.js'

// Keep a separate cursor per route. A new analysis gets a new timeline.
export class RouteReplay {
  #original
  #originalStep = 0
  #detourStep = 0
  waypoint = null
  via = false

  constructor(result) {
    this.#original = result
  }

  get route() { return this.via ? this.waypoint : this.#original }
  get step() { return this.via ? this.#detourStep : this.#originalStep }

  seek(value) {
    const step = Math.max(0, Math.min(value, this.route.path.length - 1))
    if (this.via) this.#detourStep = step
    else this.#originalStep = step
  }

  select(cell) {
    this.waypoint = planVia(this.#original, cell)
    this.#detourStep = 0
    this.via = !!this.waypoint
  }

  showVia(enabled) {
    this.via = enabled && !!this.waypoint
  }
}
