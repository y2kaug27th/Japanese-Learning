/** 給螢幕閱讀器的提示，寫進畫面上固定的 role="status" 區塊 */
export function announce(text: string) {
  const el = document.getElementById('live')
  if (!el) return
  el.textContent = ''
  setTimeout(() => { el.textContent = text }, 50)
}
