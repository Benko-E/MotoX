/** Whether a key press is typing a number into one of the menu's boxes, so the game leaves it alone. (A slider or checkbox just clicked still has the focus, but the keys ride.) */
export function isTyping(event: KeyboardEvent): boolean {
  return event.target instanceof HTMLInputElement && event.target.type === 'number'
}
