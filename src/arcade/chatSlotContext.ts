import { createContext } from 'react'

/** Asks the play screen to show (+1) or stop showing (-1) the room chat. See `ShowChat`. */
export const ChatSlotContext = createContext<(delta: 1 | -1) => void>(() => {})
