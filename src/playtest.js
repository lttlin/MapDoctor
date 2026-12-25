import { move, nextHint } from './solver.js'

export const PLAY_HISTORY_LIMIT = 256

// A run owns only the player's state. The analyzed board is read-only and
// neither the editor history nor the solver's replay path participates.
export class Playtest {
  #board
  #requiredChests
  #moves = new Array(PLAY_HISTORY_LIMIT)
  #available = 0
  hint = null

  constructor({ board, allChests, chestCount }) {
    this.#board = board
    this.#requiredChests = allChests ? chestCount : 0
    this.cell = board.start
    this.keys = 0
    this.chests = new Set()
    this.steps = 0
  }

  get won() { return this.cell === this.#board.exit }
  get canStepBack() { return this.#available > 0 }
  get remainingChests() { return Math.max(0, this.#requiredChests - this.chests.size) }

  setHint(enabled) {
    this.hint = enabled ? nextHint(this.#board, this, this.remainingChests > 0) : null
  }

  walk(dx, dy) {
    const next = move(this.#board, this, dx, dy)
    if (!next || (next.cell === this.#board.exit && this.remainingChests)) return false

    // Only a first pickup changes the set. Re-entering an open chest and
    // stepping back from it must leave the original pickup intact.
    const picked = this.#board.tiles[next.cell] === 'T' && !this.chests.has(next.cell)
    this.#moves[this.steps % PLAY_HISTORY_LIMIT] = { cell: this.cell, keys: this.keys, picked }
    this.#available = Math.min(this.#available + 1, PLAY_HISTORY_LIMIT)
    if (picked) this.chests.add(next.cell)
    this.cell = next.cell
    this.keys = next.keys
    this.steps++
    if (this.hint) this.setHint(true)
    return true
  }

  stepBack() {
    if (!this.canStepBack) return false
    this.#available--
    this.steps--
    const previous = this.#moves[this.steps % PLAY_HISTORY_LIMIT]
    if (previous.picked) this.chests.delete(this.cell)
    this.cell = previous.cell
    this.keys = previous.keys
    if (this.hint) this.setHint(true)
    return true
  }
}
