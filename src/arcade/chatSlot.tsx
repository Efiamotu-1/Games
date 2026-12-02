import { useContext, useEffect } from 'react'
import { ChatSlotContext } from './chatSlotContext'

/**
 * Lets a screen inside a game ask for the room chat to be shown. The chat is hidden while a game is being played,
 * so it doesn't cover the action, but results and leaderboard screens are where players want to talk. The play
 * screen provides the function and shows one chat while any `<ShowChat />` is on screen.
 */
export function ShowChat() {
  const change = useContext(ChatSlotContext)
  useEffect(() => {
    change(1)
    return () => change(-1)
  }, [change])
  return null
}
